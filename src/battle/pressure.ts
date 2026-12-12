import { Color, Group, InstancedMesh, MathUtils } from 'three'
import { seededRandom } from '../diorama/construction.js'
import { makeChips, makeDust } from './pressure-debris'
import { makeFlash, makeGround, strokeBatch } from './pressure-strokes'

export const pressureSpeed = 11
const sides = [-1, 1]
const ivory = new Color(1, 0.944, 0.762)
const soot = new Color(0.004, 0.003, 0.008)

// Strands on the shoulder of the wave. The white spine is caught in a
// broader amber veil, with staggered secondary strokes peeling away.
const sweeps = [
  // first height, last height, lag, half-width, light, edge hardness
  [0, 1.04, 0.024, 0.145, 0.29, 0],
  [0, 1, 0.0, 0.024, 3.8, 0.47],
  [0.37, 0.91, -0.071, 0.009, 1.35, 0.35],
  [0.04, 0.43, 0.143, 0.016, 2.1, 0.36],
  [0.59, 1.11, 0.196, 0.011, 1.52, 0.44],
  [0.19, 0.76, 0.287, 0.047, 0.39, 0],
  [0.29, 0.81, 0.391, 0.008, 1.18, 0.43],
]

/** Mount at pavement height, with the camera on local +Z. This group goes
 * in the HDR scene before the grade. Time is absolute since contact, in
 * seconds. Hold the final sample to leave fragments on the street. */
export function makePressure(tint: number = 0xffaa27, seed = 421) {
  const body = new Group()
  body.name = 'Pressure · ground and air'
  body.visible = false
  body.userData.dynamic = true
  const gold = new Color(tint)
  const cream = gold.clone().lerp(ivory, 0.55)
  const random = seededRandom(seed)
  const ground = makeGround(gold, pressureSpeed)
  const flash = makeFlash(gold)
  const dust = makeDust(gold, random, pressureSpeed)
  const stone = makeChips(gold, random, pressureSpeed)
  const ink = strokeBatch('Two frames · contact ink', 224, false)
  const air = strokeBatch('Air · advancing arcs', 1320, true)
  const layers = [ground.mesh, flash.mesh, ink.mesh, air.mesh, dust.mesh, stone.chips, stone.shadows]
  for (const layer of layers) layer.userData.noBatch = true
  body.add(...layers)

  const rays = Array.from({ length: 19 }, (_, i) => {
    const a = ((i + 0.28 + 0.43 * random()) * Math.PI) / 19
    return {
      dx: Math.cos(a) * (0.65 + 0.83 * random()),
      dy: Math.sin(a) * (0.31 + 0.69 * random()),
      curl: 0.15 * (random() - 0.5),
      w: 0.029 + 0.075 * random(),
      length: 0.42 + 0.93 * random(),
    }
  })
  const sparks = Array.from({ length: 92 }, (_, i) => {
    const side = sides[i % 2],
      x = side * (i < 48 ? random() * 0.19 : 0.46 + random() * 5.13)
    const z = (random() - 0.5) * 0.81
    return {
      x,
      z,
      birth: Math.hypot(x, z / 0.415) / pressureSpeed + 0.025 * random(),
      vx: side * (1.4 + random() * 8.25),
      vy: 1 + 4.16 * random(),
      width: 0.005 + 0.013 * random(),
      trail: 0.008 + 0.028 * random(),
      life: 0.19 + 0.51 * random(),
      flicker: Math.PI * random(),
      color: i % 4 === 0 ? ivory : i % 3 === 0 ? cream : gold,
    }
  })

  function contact(age: number, gain: number) {
    // Two held drawings at 60 fps. Only the light continues to stretch
    // after the ink cuts away, keeping the gesture local to the emitter.
    const frame = Math.floor(60 * age)
    ink.begin()
    for (const ray of rays) {
      const { dx, dy, w, length, curl } = ray
      if (frame < 2) {
        ink.lift()
        const scale = (0.83 + 0.31 * frame) * (0.55 + 0.45 * gain)
        for (let i = 0; i <= 7; i++) {
          const u = i / 7
          const width = w * (1 - 0.35 * frame) * (1 - u) ** 1.05 * Math.min(1, u * 5)
          const d = (0.15 + u * length) * scale
          ink.point(
            dx * d + curl * u * u,
            0.05 + dy * d,
            0.015,
            -dy * width,
            dx * width,
            soot,
            1,
            0.98 * gain,
            0.94,
          )
        }
      }
      if (age < 0.155) {
        const reach = 0.26 + age * 7.7
        const opacity = gain * (1 - MathUtils.smoothstep(age, 0.019, 0.155))
        const d = reach * length
        air.fleck(
          dx * d,
          0.067 + dy * d,
          0.048,
          0.84 * dx * d,
          0.84 * dy * d,
          0.38 * w,
          cream,
          6,
          opacity,
        )
      }
    }
    ink.end()
  }

  function wake(age: number, gain: number) {
    if (age >= 0.9) return
    const front = pressureSpeed * age
    const lift = 1 - Math.exp(-8 * age)
    const height = lift * (1.28 + gain * 0.88)
    const alpha = gain * (1 - MathUtils.smoothstep(age, 0.53, 0.9))
    const reveal = MathUtils.smoothstep(age, 0.004, 0.072) * alpha
    for (const dir of sides) {
      for (const [j, [lo, hi, lag, r, light, hardness]] of sweeps.entries()) {
        air.lift()
        const lean = 0.93 + 0.09 * Math.sin(age * 7 + dir + j)
        for (let k = 0; k <= 34; k++) {
          const u = k / 34,
            h = lo + (hi - lo) * u
          // The crest travels at the same speed as the floor ring. Lift
          // and curl affect the trailing edge, never the arrival time.
          const crest = h - 0.39
          const hook = Math.max(0, crest)
          const curl = 0.77 * crest ** 2 + 1.5 * hook ** 4
          const slope = 1.54 * crest + 6 * hook ** 3
          const x = front - lift * lag * (1 + 0.64 * h) - height * curl * lean
          const y = 0.035 + height * h
          const tip = Math.sin(u * Math.PI) ** 0.78
          const width = r * tip * (1.44 - u) * (0.89 + 0.11 * Math.cos(21 * h + dir + age * 16))
          const color = j === 1 ? cream : gold
          air.point(
            dir * x,
            y,
            -0.132 + 0.15 * h - 0.025 * j,
            width,
            dir * width * slope * lean,
            color,
            light,
            reveal * tip,
            hardness,
          )
        }
      }
      // Short, wind-stretched marks where the rising edge leaves the road.
      for (let i = 0; i < 10; i++) {
        const f = 0.5 + 0.5 * Math.sin(i * 67 + 11 * age),
          d = 0.22 + 0.78 * f
        air.fleck(
          dir * (front - 0.055 - i * 0.071),
          0.062 + 0.022 * i + 0.072 * f,
          (i - 5) * 0.086,
          dir * d * lift,
          -0.041 * (i % 3) * lift,
          0.008 + 0.01 * f,
          i % 3 ? gold : cream,
          2.43,
          reveal * d,
        )
      }
    }
    for (const s of sparks) {
      const dt = age - s.birth
      if (dt < 0 || dt >= s.life) continue
      const vy = s.vy * (0.68 + 0.32 * gain)
      const y = 0.052 + dt * (vy - 4.905 * dt)
      if (y < 0.02) continue
      const vx = s.vx * (1 - 0.62 * dt)
      const x = s.x + s.vx * dt * (1 - 0.31 * dt)
      const twinkle = Math.sin(23 * dt + s.flicker) ** 8
      const opacity =
        alpha * MathUtils.smoothstep(dt, 0, 0.026) * (1 - MathUtils.smoothstep(dt / s.life, 0.34, 1))
      air.fleck(
        x,
        y,
        s.z,
        vx * s.trail,
        (vy - 9.81 * dt) * s.trail,
        s.width * (0.78 + 0.49 * twinkle),
        s.color,
        1.68 + 3.89 * twinkle,
        opacity,
      )
    }
  }

  let lastAge = -1,
    lastGain = -1
  function sample(ageSeconds: number, strength = 1) {
    if (!Number.isFinite(ageSeconds) || !Number.isFinite(strength))
      throw RangeError('Pressure needs finite age and strength')
    const gain = MathUtils.clamp(strength, 0, 1)
    body.visible = ageSeconds >= 0 && gain > 0
    if (!body.visible) return
    const age = Math.min(ageSeconds, 1.55)
    if (age === lastAge && gain === lastGain) return
    lastAge = age
    lastGain = gain
    ground.sample(age, gain)
    flash.sample(age, gain)
    dust.sample(age, gain)
    stone.sample(age, gain)
    air.begin()
    contact(age, gain)
    wake(age, gain)
    air.end()
  }
  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    body.removeFromParent()
    for (const mesh of layers) {
      mesh.geometry.dispose()
      mesh.material.dispose()
      if (mesh instanceof InstancedMesh) mesh.dispose()
    }
    body.clear()
  }
  return { body, sample, dispose }
}
