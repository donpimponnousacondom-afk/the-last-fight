import { arrivalDrawing, arrivalEnd, continueWalk } from './arrival-walk'
import { runPhase, samplePose } from '../battle/cast-motion'
import { arrive, breakaway, carry, counter, platformKick } from './rail-forms'
export { platformKick } from './rail-forms'
import type { Key } from '../silk/patterns'
import { peak, platform, road, smooth, span } from './stage'
import { bridge, drawing, gate, hitStop, motion, spline } from './motion'

// The stair opening in foundations.js runs at right angles to the station.
// Each near edge is N * .249 from Lafayette. Leave 22.4 cm of solid tread
// ahead of the pelvis on the bound, with 2.5 cm behind it.
export const firstStep = 27.35,
  lastStep = 29.35
export const stairX = 22.81,
  footZ = 39 * 0.249 + 0.224,
  tread = 0.249,
  riser = 0.1725
export const stepTime = (i: number) => firstStep + i * 0.2
export const platformContacts = [20.51, 22.786, 23.787, 25.02] as const
const { PI } = Math
// The hero is turned back by a barricade at the exit. From this point he
// runs in the outside lane, in front of the green columns at z=9.15.
const platformPath = spline([
  [15, arrivalEnd.x, arrivalEnd.z, arrivalEnd.yaw],
  [15.38, 16.569, 8.314, -0.347],
  [15.882, 17.114, 8.774, -1.06],
  [16.781, 17.427, 10.132, -0.68],
  [17.24, 17.44, 10.428, -0.09],
  [18.74, 17.44, 10.428, 0],
  [20.51, 17.44, 10.428, 0],
  [20.764, 17.07, 10.47, -1.27],
  [21.035, 15.683, 10.479, -PI],
  [22.312, 4.582, 10.506, -PI],
  [22.786, 3.319, 10.487, -PI],
  [22.97, 3.154, 10.493, -2.604],
  [23.153, 3.034, 10.536, -0.834],
  [23.281, 2.966, 10.56, 0],
  [23.787, 3.073, 10.56, 0],
  [23.947, 3.209, 10.564, 0],
  [platformKick, 3.287, 10.577, 0],
  [24.155, 3.171, 10.583, 0],
  [24.426, 2.546, 10.604, 0],
  [25.02, 3.353, 10.613, 0],
  [25.24, 3.366, 10.613, 0],
  [25.638, 4.382, 10.594, 0],
  [25.879, 6.833, 10.573, 0],
  [26.127, 10.021, 10.544, 0],
  [26.442, 14.451, 10.535, 0],
  [26.899, 20.297, 10.524, 0],
  [27.094, 21.925, 10.436, 0.277],
  [27.242, 22.653, 10.421, 1.076],
  [27.308, 22.8, 10.144, 1.5],
  [firstStep, stairX, footZ, PI / 2],
  [stepTime(1), stairX, footZ - 0.996, PI / 2],
])
const beats = [...platformContacts, platformKick].sort((a, b) => a - b)
export const stationBeat = (s: number) =>
  beats.reduce<number>(
    (t, c) =>
      hitStop(
        t,
        c,
        c === 25.02 ? 0.069 : c === platformKick ? 0.035 : 0.054,
        c === platformKick ? 0.129 : 0.183,
      ),
    s,
  )
function stationKey(t: number, x: number, z: number, turn: number): Key {
  if (t < 21.029) {
    const relax = motion('idle', 0.17 + (t - 17.5) * 0.167, 'brace', 0.388, smooth(t, 19.492, 20.49))
    const key =
      t < 20.51 ? relax : motion('brace', 0.388, 'run', runPhase(17.44 - x), smooth(t, 20.561, 20.987))
    return arrive(t, x, z, turn, () => arrivalDrawing(t, x, z, turn), key)
  }
  const go = t < 23 ? motion('run', runPhase(17.44 - x)) : breakaway(x, z, stairX, footZ)
  if (t <= 22.226 || t >= 25.635) return go
  const key =
    t < 22.384 || t >= 25.424
      ? go
      : t < 23.212
        ? motion('snap', span(t, 22.407, 23.243))
        : t < 24.31
          ? motion('brace', span(t, 23.18, 24.38))
          : motion('snap', span(t, 24.491, 25.607))
  return counter(t, x, z, turn, key)
}

// No reversal of scale between the platform, the ten visible alternating
// landings and the crosswalk. The rotation follows the street corner.
export function ascent(t: number) {
  const step = Math.max(0, Math.min(10, (t - firstStep) * 5))
  const y = 0.14 - 6.9 + 0.69 * step,
    z = footZ - 0.996 * step
  const p = samplePose('hero', 'run', 0, 0, undefined, step)
  return { x: stairX, y, z, turn: PI / 2, step, p }
}

const uphill = spline([
  [lastStep - 0.2, stairX, 0.14, footZ - 9.96 + 0.996, PI / 2],
  [lastStep, stairX, 0.14, footZ - 9.96, PI / 2],
  [29.469, 22.737, 0.14, -0.587, 1.895],
  [29.63, 22.208, 0.14, -1.188, 2.719],
  [29.788, 21.285, road, -1.147, 3.568],
  [29.994, 20.089, road, 0.35, 4.329],
  [30.391, 18.918, road, 5.102, 4.453],
  [30.801, 17.694, road, 10.25, 4.298],
  [31.001, 16.039, road, 12.522, 3.746],
  [31.181, 13.933, road, 13.223, 3.215],
  [31.801, 6.259, road, 13.217, PI],
  [31.972, 5.797, road, 13.217, PI],
  [32.12, 5.364, road, 13.217, PI],
  [32.39, 0.515, road, 13.217, PI],
  [32.499, 0.38, road, 13.217, PI],
  [32.797, -6.096, road, 13.217, PI],
  [32.842, -6.412, road, 13.217, PI],
])
// Take the corner wide enough to clear the near lamp. Preserve the
// travelled length and both end tangents, so the first street contact
// keeps its original support foot on exactly the same shutter sample.
const lookAround = spline([
  [lastStep, 0],
  [29.467, 0.242],
  [29.583, 0.269],
  [29.637, 0.289],
  [29.752, -0.119],
  [29.879, 0.235],
  [30, 0],
])
function turnCorner(t: number) {
  const p = uphill(t)
  const bank = gate(t, lastStep, 29.761, 29.789, 30)
  p[0] -= 0.747 * bank
  p[2] += 0.148553332 * bank
  p[3] += lookAround(t)[0]
  return p
}
export const yellowContacts = [31.972, 32.39, 32.842] as const
export const streetBeat = (s: number) =>
  yellowContacts.reduce<number>((t, c) => hitStop(t, c, 0.046, 0.138), s)
const arcLengths = [0]
function pathDistance(t: number) {
  const n = Math.max(0, (t - lastStep) * 240)
  for (let i = arcLengths.length; i <= Math.ceil(n); i++) {
    const a = turnCorner(lastStep + (i - 1) / 240),
      b = turnCorner(lastStep + i / 240)
    arcLengths.push(arcLengths[i - 1] + Math.hypot(a[0] - b[0], a[2] - b[2]))
  }
  const p = Math.floor(n)
  return arcLengths[p] + (arcLengths[Math.ceil(n)] - arcLengths[p]) * (n - p)
}
export function approach(t: number) {
  const [x, y, z, turn] = turnCorner(t)
  return { x, y, z, turn, pace: runPhase(pathDistance(Math.min(t, 32.842))) }
}
export function exitRoute(seconds: number) {
  const t = seconds < firstStep ? stationBeat(seconds) : streetBeat(seconds)
  const b = ascent(t)
  const climb = smooth(t, firstStep - 0.134, firstStep) * (1 - smooth(t, lastStep, lastStep + 0.148))
  let key: Key,
    x = b.x,
    y = b.y,
    z = b.z,
    turn = b.turn
  if (t < firstStep) {
    ;[x, z, turn] = platformPath(t)
    if (t < 15.38) [x, z, turn] = continueWalk(t, x, z, turn)
    y = platform - 0.003 * climb
    key = stationKey(t, x, z, turn)
  } else if (t > lastStep) {
    const route = approach(t)
    ;({ x, y, z, turn } = route)
    key = motion('run', route.pace)
  } else key = { action: 'run', phase: b.step * 0.5, drawing: b.p }
  if (climb > 0 && climb < 1) key.drawing = bridge(drawing(key), b.p, climb)
  if (t > 25.411 && t < 29.976) {
    const phase = t < firstStep ? key.phase : t > lastStep ? 5 + key.phase : b.step * 0.5
    key = carry(key, t, phase, gate(t, 25.411, 25.619, 29.638, 29.976), climb)
  }
  const wake = gate(t, 20.377, 21.042, 22.256, 22.963) + gate(t, 25.164, 25.817, 31.617, 32.473)
  const air = 1.198 + 0.424 * wake - 0.475 * gate(t, 15, 15.42, 19.732, 20.644)
  key = {
    ...key,
    clock: t,
    seed: 0.39,
    wind: air,
    lift:
      -0.274 * climb +
      0.353 * peak(t, 22.871, 0.193) +
      0.279 * peak(t, 25.068, 0.197) -
      0.462 * peak(t, 29.236, 0.238),
    gusts: beats.map((at) => ({
      centre: [0.863, 1.1, 0.105],
      start: at - 15,
      strength: at === 25.02 ? 0.988 : at === platformKick ? 0.711 : 0.581,
    })),
  }
  return { x, y, z, turn, step: b.step, key, climb, t }
}
