import { Color, Sphere, Vector3 } from 'three'
import { clamp } from '../battle/cast-motion'
import { seededRandom } from '../diorama/construction.js'
import { clothRate, type Take } from '../silk/solve'
import { fabricSamples, ribbonColumns, ribbonRows } from '../silk/sampling'
import { returnAt } from './bounds'
import { waterBeads } from './footfalls'
import { road, smooth, type Stage } from './stage'
import { streetPosition } from './street-motion'

const { cos, sin, hypot, min, max } = Math
const start = 15
const leaveStreet = 46.854
const gravity = 17.22
const lifetime = 0.317
const ticks = Math.ceil(lifetime * clothRate)
const maximum = 20
const silver = new Color(0x9bdcff)
const pink = new Color(0xff9fa8)

// The last quarter of the scarf can roll from one side to the other
// as it skids. The first point on the water may be a seam or a torn tip.
// Only the two edges and the cut hem can comb a wake out of a puddle.
const edge: number[] = []
for (let row = Math.ceil(0.75 * ribbonRows); row <= ribbonRows; row++)
  for (let col = 0; col <= ribbonColumns; col++)
    if (row === ribbonRows || col === 0 || col === ribbonColumns)
      edge.push(row * (ribbonColumns + 1) + col)

function makeEdge(take: Take) {
  const samples = fabricSamples(take.patterns[1], edge.length)
  edge.forEach((v, i) =>
    samples.bind(
      i,
      Math.floor(v / (ribbonColumns + 1)) / ribbonRows,
      (v % (ribbonColumns + 1)) / ribbonColumns,
    ),
  )
  return (t: number) => {
    const { x, y, z, turn, roll } = streetPosition(t)
    const points = new Float32Array(3 * edge.length)
    // The street take has no power pinch, extra tails or stair constraints.
    samples.write(take.read(t - start)[1], points, roll, 0)
    const c = cos(roll),
      s = sin(roll),
      u = cos(turn),
      v = sin(turn)
    return (out: Vector3, i: number) => {
      const a = points[i * 3],
        b = points[i * 3 + 1],
        d = points[i * 3 + 2],
        across = a * c - b * s
      return out.set(x + across * u + d * v, y + a * s + b * c, z - across * v + d * u)
    }
  }
}

const samplers = new WeakMap<Take, ReturnType<typeof makeEdge>>()
type Splash = { point: Vector3; velocity: Vector3; speed: number; vertex: number }

// Derive the incoming velocity at the same material point two exposures
// earlier. Choose the most energetic wet thread once per solver tick so
// that broad folds and narrow tips release comparable amounts of water.
export function hemContact(take: Take, t: number) {
  if (t < returnAt || t > leaveStreet) return
  let sample = samplers.get(take)
  if (!sample) {
    sample = makeEdge(take)
    samplers.set(take, sample)
  }
  const now = sample(t),
    point = new Vector3(),
    velocity = new Vector3()
  let prior: typeof now | undefined
  let hit: Splash | undefined
  let energy = 0
  for (let i = 0; i < edge.length; i++) {
    now(point, i)
    // The solver envelope sits 19 mm above the wet asphalt. The
    // continuous cloth between its knots can dip down to 13 mm.
    if (point.z > 13.6 || point.y > road + 0.01901 || point.y < road + 0.01299) continue
    prior ??= sample(t - 4 / clothRate)
    prior(velocity, i)
    velocity.subVectors(point, velocity).multiplyScalar(clothRate / 4)
    const speed = hypot(velocity.x, velocity.z),
      e = velocity.lengthSq()
    if (speed < 1.48 || e < 4 || e <= energy) continue
    energy = e
    hit = { point: point.clone(), velocity: velocity.clone(), speed, vertex: edge[i] }
  }
  return hit
}

function spray(take: Take, tick: number) {
  const t = tick / clothRate
  const touch = hemContact(take, t)
  if (!touch) return
  const { point, velocity, speed } = touch
  const r = seededRandom(tick * 257)
  const dx = velocity.x / speed,
    dz = velocity.z / speed
  const plunge = clamp(-velocity.y * 0.69)
  const weight = clamp((speed - 1.48) / 3.2)
  // The downstroke lifts a handful of large beads. While the silk slides
  // it combs a much finer trail through the film, mostly sideways.
  const count = Math.round(2 + 3 * weight + (maximum - 5) * plunge)
  const particles = Array.from({ length: count }, (_, i) => {
    const along = speed * (0.25 + 0.52 * r())
    const across = (i % 2 ? -1 : 1) * (0.512 + 1.112 * r()) * (0.712 + 0.42 * plunge)
    const vx = along * dx - across * dz
    const vz = along * dz + across * dx
    const vy = (0.601 + 1.298 * r()) * (0.651 + 0.157 * weight + 0.338 * plunge)
    const width = (0.0039 + 0.0061 * r() ** 2) * (0.878 + 0.23 * plunge)
    const tint = silver.clone().lerp(pink, r() ** 3 * 0.705)
    return { vx, vy, vz, width, tint }
  })
  return { point, dx, dz, speed, weight, t, particles }
}

type Spray = ReturnType<typeof spray>

// Cache immutable launches on the cloth clock. A seek in the middle of
// a skid reconstructs the same falling beads as a forward playback.
export function hemWater(d: Stage, take: Take) {
  const wet = waterBeads((maximum + 2) * (ticks + 1), 'Rain · crimson hem')
  const mesh = wet.mesh
  const bounds = new Sphere(new Vector3(), 2.5)
  mesh.boundingSphere = bounds
  d.temp.add(mesh)
  d.ends(() => {
    mesh.removeFromParent()
    mesh.dispose()
    mesh.geometry.dispose()
    mesh.material.dispose()
  })
  const events = new Map<number, Spray>()
  const axis = new Vector3()
  function show(e: NonNullable<Spray>, age: number) {
    const { point, dx, dz, speed, weight } = e
    bounds.center.copy(point)
    const onset = smooth(age, 0, 0.009)
    const fade = onset * (1 - smooth(age, 0.192, lifetime))
    for (const { vx, vy, vz, width, tint } of e.particles) {
      const hit = (2 * vy) / gravity
      const rebound = max(0, age - hit)
      const skip = 0.238 * hit
      if (rebound >= skip) continue
      const travel = min(age, hit) + 0.44 * rebound
      const drag = rebound > 0 ? 0.44 : 1
      const lift = rebound > 0 ? vy * 0.238 : vy
      const u = rebound > 0 ? rebound : age
      const h = u * (lift - 0.5 * gravity * u)
      const r = width * fade * (1 - smooth(rebound, 0.43 * skip, skip))
      if (r < 0.0003) continue
      const x = point.x + travel * vx,
        z = point.z + travel * vz
      axis.set(vx * drag, lift - gravity * u, vz * drag)
      const stretch = 1.084 + (1 - smooth(age, 0.021, 0.118)) * min(2.281, 0.836 * axis.length())
      wet.add(x, road + r + h, z, axis, r, r * stretch, tint)
    }

    // Two shallow side wavelets catch the light in the wake. Each starts
    // at a real touch on the hem's path and narrows as the ripple runs out.
    const radius = (0.0048 + 0.0026 * weight) * onset * (1 - smooth(age, 0.04, 0.132))
    if (radius < 0.0003) return
    for (const side of [-1, 1]) {
      const along = age * speed * 0.179,
        across = side * age * (0.862 + 0.51 * weight)
      const x = point.x + dx * along - dz * across,
        z = point.z + dz * along + dx * across
      axis.set(dx + dz * side * 0.551, 0, dz - dx * side * 0.551)
      wet.add(x, road + 0.004, z, axis, radius, radius * (4 + 8 * smooth(age, 0, 0.079)), silver)
    }
  }
  return (sec: number) => {
    const first = max(Math.ceil((sec - lifetime) * clothRate), Math.ceil(returnAt * clothRate))
    const last = Math.floor(min(sec, leaveStreet) * clothRate)
    for (let tick = first; tick <= last; tick++) {
      if (!events.has(tick)) events.set(tick, spray(take, tick))
      const e = events.get(tick)
      if (e) show(e, sec - e.t)
    }
    wet.flush()
  }
}
