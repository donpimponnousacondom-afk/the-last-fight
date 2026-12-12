import { Euler, Matrix4, Vector3 } from 'three'
import { displaySize, type Pattern } from '../silk/patterns'
import { clothRate, type Take } from '../silk/solve'
import { turnStart } from './orbit'
import { burstAt, skyPose } from './sky-motion'
import { seededRandom } from '../diorama/construction.js'
import { glints } from './sky-glints'
import { peak, smooth, type Stage } from './stage'
import type { Performer } from '../battle/company'

const start = 92.15
const end = 96

// At the point of the longest tear (u=1, v=0) the hem is the first
// vertex of the solver's last row. In overdrive surface.ts pinches that
// corner towards the shorter centre of the fork. Reconstruct just this
// one vertex for old exposures, without moving the on-screen performer.
function corner(pattern: Pattern, src: Float32Array, power: number) {
  const pitch = 3 * (pattern.columns + 1)
  const tip = new Vector3().fromArray(src, pattern.rows * pitch)
  const centre = 3 * Math.floor(pattern.columns / 2)
  const knot = new Vector3().fromArray(src, centre)
  const size = displaySize(pattern, power)
  if (power > 0) {
    // At v=.5 the lateral interpolation falls exactly on the centre
    // column. Only the four Catmull-Rom weights along the cloth remain.
    const u = 1 - 0.152 * (1 - (0.5 - 0.364) / 0.26) - 0.026 * 0.5
    const n = Math.floor(u * pattern.rows)
    const t = u * pattern.rows - n,
      f = 1 - t
    const weights = [
      -0.5 * t * f * f,
      1 - t * t * (2.5 - 1.5 * t),
      0.5 * t + 2 * t * t - 1.5 * t * t * t,
      -0.5 * t * t * f,
    ]
    const mid = new Vector3(),
      v = new Vector3()
    for (let j = 0; j < 4; j++)
      mid.addScaledVector(v.fromArray(src, (n - 1 + j) * pitch + centre), weights[j])
    tip.lerp(mid, 0.811 * power)
  }
  tip.lerp(knot, 1 - size)
  return { tip, knot, size }
}

// Use the same solver history as the six physical sheets. A sparse seek
// can ask for any birth exposure, without playing the burst beforehand.
function hemTrack(take: Take) {
  function sample(time: number) {
    const pose = skyPose(time, 'hero')
    const { scale, face, turn, roll } = pose
    const power = pose.key.power ?? 0
    const matrix = new Matrix4()
      .makeRotationFromEuler(new Euler(0, turn, roll, 'YXZ'))
      .scale(new Vector3(face * scale, scale, scale))
      .setPosition(...pose.position)
    const sheets = take.read(time - turnStart)
    return take.patterns.map((pattern, i) => {
      const { tip, knot, size } = corner(pattern, sheets[i], power)
      tip.applyMatrix4(matrix)
      knot.applyMatrix4(matrix)
      const direction = tip.clone().sub(knot).normalize()
      return { tip, knot, direction, size, scale }
    })
  }
  const clock = new Map<number, ReturnType<typeof sample>>()
  return (time: number) => {
    const tick = Math.round(time * clothRate)
    if (Math.abs(time * clothRate - tick) > 1e-8 || time < start - 0.5 || time > end + 0.05)
      return sample(time)
    let cached = clock.get(tick)
    if (!cached) clock.set(tick, (cached = sample(tick / clothRate)))
    return cached
  }
}

type Track = ReturnType<typeof hemTrack>
const mounted = new Set<Track>()

// Lens distortion is composited separately. It must not predict the fan
// from the collar angle or start heating the hidden folded ends.
export function hotHems(time: number): Vector3[] {
  if (!(time >= start && time < end)) return []
  for (const sample of mounted)
    return sample(time)
      .filter((p) => p.size > 0.43)
      .map((p) => p.tip.clone())
  return []
}

// Only the emission clock is quantised. Transport and the ignition point at
// the leading edge follow arbitrary subframes of the 180-degree shutter.
const step = 1 / clothRate
const segments = 26
function heat(time: number, layer: number) {
  const age = time - burstAt
  const bloom = peak(age, 0.131 + 0.033 * (layer % 3), 0.279)
  const glow = 0.22 + 0.74 * bloom + 0.422 * peak(age, 0.807, 0.871)
  return smooth(time, start + 0.025 * layer, 92.741) * (1 - smooth(time, 94.714, 95.64)) * glow
}

type Hem = ReturnType<Track>[number]
function launch(time: number, layer: number, hem: Hem, before: Hem, after: Hem) {
  const { tip, size, direction, scale } = hem
  const energy = heat(time, layer) * smooth(size, 0.41, 0.822)
  // Carry the actual hem velocity. The pressure front adds an outward
  // component only after arriving at this end of the cloth.
  const velocity = after.tip
    .clone()
    .sub(before.tip)
    .multiplyScalar(0.5 * clothRate)
  velocity.clampLength(0, 19)
  const kick = peak(time, burstAt + 0.142 + 0.026 * (layer % 3), 0.267)
  const flux = 0.56 + 0.44 * peak(time, burstAt + 0.596, 1.228)
  const push = direction.clone().multiplyScalar(2.42 + 1.6 * flux + 8.77 * kick)
  push.y += 1.392
  return { tip, direction, energy, velocity, push, scale, flux }
}

function specks() {
  const random = seededRandom(36773)
  const list = []
  // A sparse trickle during the intake, short clusters on release, then
  // isolated pieces drifting down. Every launch has a fixed birth tick.
  for (let n = Math.ceil(start * clothRate); n <= Math.floor(95.6 * clothRate); n++) {
    const born = n / clothRate
    for (let i = 0; i < 6; i++) {
      if (random() > 0.42 * heat(born, i)) continue
      const dust = random() < 0.657
      list.push({
        born,
        i,
        life: 0.273 + random() * 0.481,
        seed: random() * 6.283,
        radius: dust ? 0.018 + 0.017 * random() : 0.038 + 0.026 * random(),
        flare: 0.57 + 0.696 * random(),
        spin: (random() - 0.5) * 0.881,
        skew: random() - 0.46,
        length: dust ? 0.052 + 0.107 * random() : 0.147 + 0.247 * random(),
      })
    }
  }
  return list
}

// Integral of velocity with linear drag. Acceleration is initially carried
// by the released fibre. Grains lose momentum and settle under gravity.
const airTime = (age: number, drag: number) => -Math.expm1(-age * drag) / drag

export function emberWake(d: Stage, take: Take, hero: Performer) {
  const track = hemTrack(take)
  const seeds = specks()
  const batch = glints(6 * (segments + 1) + seeds.length * 2)
  d.temp.add(batch.mesh)
  d.b.lights?.add(batch.lines)
  mounted.add(track)
  d.ends(() => {
    mounted.delete(track)
    batch.dispose()
  })

  const knots = Array.from({ length: segments + 1 }, () => new Vector3())
  const axis = new Vector3(),
    face = new Vector3()
  const tail = new Vector3(),
    particle = new Vector3()
  const launches = new Map<number, ReturnType<typeof launch>[]>()
  function source(time: number) {
    const tick = Math.round(time * clothRate)
    const exact = Math.abs(time * clothRate - tick) < 1e-8
    if (exact) {
      const row = launches.get(tick)
      if (row) return row
      time = tick / clothRate
    }
    const before = track(time - step),
      after = track(time + step)
    const q = track(time).map((hem, i) => launch(time, i, hem, before[i], after[i]))
    if (exact) launches.set(tick, q)
    return q
  }
  return (time: number) => {
    if (!(time >= start && time < end)) {
      batch.clear()
      return
    }
    batch.begin(hero.sockets.head.getWorldPosition(face), hero.body.scale.y)
    const run = Array.from({ length: segments + 1 }, (_, j) => source(time - j * step))
    for (let i = 0; i < 6; i++) {
      if (!run[0][i].energy) continue
      for (let j = 0; j <= segments; j++) {
        const { tip, velocity, push } = run[j][i]
        const t = airTime(j * step, 3.8)
        knots[j]
          .copy(tip)
          .addScaledVector(velocity, 0.329 * t)
          .addScaledVector(push, t)
      }
      for (let j = 0; j <= segments; j++) {
        const { energy, scale, flux } = run[j][i]
        const f = j / segments
        axis.subVectors(knots[Math.min(segments, j + 1)], knots[Math.max(0, j - 1)])
        const width = scale * (0.048 + 0.025 * energy) * (1 - 0.79 * f)
        batch.pair(knots[j], axis, width, f, false, 4.267 * i, flux * (1 - f), energy * (1 - f) ** 0.714)
      }
    }
    for (const { born, i, life, seed, radius, flare, spin, skew, length } of seeds) {
      const age = time - born
      if (age <= 0 || age >= life) continue
      const { tip, energy, velocity, push, scale, direction } = source(born)[i]
      if (energy <= 0.001) continue
      const f = age / life
      const drag = 2.754 + 0.48 * skew
      const t = airTime(age, drag)
      axis
        .copy(push)
        .multiplyScalar(flare)
        .addScaledVector(velocity, 0.324 + 0.21 * skew)
        .addScaledVector(tail.set(-direction.y, direction.x, skew), spin * push.length())
      axis.z += skew * 3.1
      particle.copy(tip).addScaledVector(axis, t)
      particle.y -= (9.81 * (age - t)) / drag
      // Curl the light slivers in the rising wake, then shorten the
      // marks as drag stops them. Long hot heads become red pinpoints.
      const turn = 4.267 * age + seed
      particle.x += 0.516 * t * Math.sin(turn)
      axis.multiplyScalar(1 - drag * t)
      axis.y -= 9.81 * t
      axis.x += 0.516 * ((1 - drag * t) * Math.sin(turn) + 4.267 * t * Math.cos(turn))
      const trail = length * (0.267 + Math.min(1, axis.length() * 0.109)) * (1 - 0.65 * f)
      tail.copy(particle).addScaledVector(axis.normalize(), -trail)
      const width = scale * radius * (1 - 0.453 * f)
      const glow = (1 - smooth(f, 0.359, 1)) * energy * flare * smooth(f, 0, 0.053)
      const gold = 1 - smooth(f, 0.021, 0.687)
      batch.pair(tail, axis, width, 0, true, seed, gold, glow)
      batch.pair(particle, axis, width, 1, true, seed, gold, glow)
    }
    batch.finish()
  }
}
