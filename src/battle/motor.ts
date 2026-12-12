import { Quaternion, Vector3, type Object3D } from 'three'
import { clamp, ease } from './cast-motion'

// Times are seconds on the same timeline as the contact percussion.
export const firstCab = 2000 / 60
export const firstKick = 2200 / 60 + 0.592
export const implosion = 41.814
export const outward = 65.25
export const driveRate = 240
// The last rim tumbles again when the bus folds. Leave the solver
// running until it has spun down, then hold the quiet street.
export const restAt = 9
export const stopAt = restAt + 6
export const taxiX = (i: number) => -13.7 + 4.9 * i
export const taxiZ = 11.94
export const tireY = 0.026
export const footprint = (i: number) => firstCab + 0.05 + (2.741 * (i + 1)) / 5
export const ricochet = (i: number) => firstKick + (4 - i) * 0.263
export const loose = [
  { cab: 4, wheel: 1, delay: 0.133, velocity: [-1.42, 3.54, 1.71], spin: [2, -3, 14] },
  { cab: 2, wheel: 3, delay: 0.13, velocity: [2.77, 3.74, 2.13], spin: [4, -4, -27], reboundX: 2 },
  { cab: 0, wheel: 0, delay: 0.156, velocity: [-2.28, 5.06, -2.61], spin: [-2.41, 3, 17.1] },
] as const
export const unseat = (i: number) => ricochet(loose[i].cab) + loose[i].delay
export function bodyDamage(i: number, t: number) {
  const elapsed = t - footprint(i)
  if (elapsed < 0) return 0
  if (i === 4) return clamp(elapsed / 0.202)
  return 0.25 * clamp(elapsed / 0.161) + 0.75 * clamp((t - ricochet(i) - 0.012) / 0.214)
}
export const bankTime = (at: number) =>
  at < outward
    ? Math.max(0, Math.min(restAt, at - firstKick))
    : restAt + Math.min(stopAt - restAt, at - outward)
export const eventTime = (s: number) => (s <= restAt ? s + firstKick : outward + s - restAt)
export const size = 5 + loose.length
export const stride = 11
export const rows = stopAt * driveRate + 1
export const channels = stride * size
export type Collision = { time: number; cab: number; force: number; point: [number, number, number] }
export function readMotor(buffer: ArrayBuffer) {
  const bank = new Float32Array(buffer)
  if (bank.length !== channels * rows || bank.some((x) => !Number.isFinite(x)))
    throw Error('Missing or invalid vehicle motion bake.')
  const q = new Quaternion(),
    next = new Quaternion(),
    to = new Vector3()
  const events: Collision[] = []
  for (let j = 1; j < rows; j++)
    for (let id = 0; id < 5; id++) {
      const k = j * channels + id * stride
      const force = bank[k + 7]
      if (force < 0.317) continue
      const time = eventTime(j / driveRate)
      const prev = events.findLast((v) => v.cab === id)
      if (prev && time - prev.time < 0.142) {
        if (force > prev.force) prev.force = force
        continue
      }
      events.push({ time, cab: id, force, point: [bank[k + 8], bank[k + 9], bank[k + 10]] })
    }
  // The offline solver owns the clock. Interpolate two neighboring snapshots
  // for shutter sub-samples. Slerp preserves the natural rotation at any fps.
  function place(id: number, time: number, object: Object3D) {
    if (id < 0 || id >= size || !Number.isInteger(id) || !Number.isFinite(time))
      throw Error('Invalid vehicle sample.')
    const f = bankTime(time) * driveRate
    const i = Math.floor(f)
    const a = i * channels + id * stride,
      b = Math.min(i + 1, rows - 1) * channels + id * stride
    object.position.fromArray(bank, a).lerp(to.fromArray(bank, b), f - i)
    q.fromArray(bank, a + 3)
    next.fromArray(bank, b + 3)
    object.quaternion.slerpQuaternions(q, next, f - i).normalize()
    object.visible = id < 5 || time >= unseat(id - 5)
  }
  return { place, events }
}
export type Motor = ReturnType<typeof readMotor>

// Damped heave and pitch of the car on its springs during each footfall.
// The wheel hubs stay on the road while the body weight moves over them.
export function spring(index: number, time: number) {
  const t = Math.max(0, time - footprint(index))
  const big = index === 4,
    w = big ? 21 : 30.4
  const travel = (big ? 0.181 : 0.104) * Math.exp(-(big ? 5.25 : 7.01) * t) * Math.sin(w * t)
  const stop = (big ? 0.064 : 0.006) * ease(0, 0.071, t) * (1 - ease(firstKick, firstKick + 0.109, time))
  return {
    heave: -travel - stop,
    pitch: (index % 2 ? -1 : 1) * 0.063 * travel,
    roll: 0.217 * travel + 0.128 * stop,
  }
}

// The M6 rolls toward the kerb before the burst shoves it down the side
// street. Its far wheels take the step first. Keep the stop in one place
// for the scene, collision checks and the stationary glass on the road.
export const skidZ = (amount: number) => -1.362 * ease(0, 0.899, amount)
export function busAt(time: number) {
  const pressure = clamp((time - implosion - 0.046) / 1.7)
  const approach = 1 - ease(firstCab, firstKick - 0.1, time)
  const slip = ease(46.347, 47.421, time)
  const shove = ease(46.347, 48.807, time)
  const fling = ease(outward + 0.62, outward + 2.768, time)
  const leap = Math.sin(fling * Math.PI)
  const kerb = ease(0.066, 0.631, slip)
  const position: [number, number, number] = [
    -4.5 * approach - 15.378 * shove - 3.818 * fling,
    0.035 + 0.061 * kerb + 1.184 * leap,
    9.038 + skidZ(pressure) - 0.608 * approach - 1.381 * slip + 0.211 * fling,
  ]
  return {
    position,
    turn: 0.072 * shove + 0.273 * fling,
    roll: 0.12 * leap,
    pitch: 0.062 * kerb,
    pressure,
    approach,
  }
}
