import { approach, streetBeat } from './ascent'
import { clamp, ease } from '../battle/cast-motion'
import { footprint, firstCab, firstKick, taxiX, taxiZ } from '../battle/motor'

export const curb = 0.031
export const throwAt = 32.842
export const cabStart = -18.6
export const returnToStreet = 40
export const touchBus = 38.503
export const toeOff = 38.612
export const returnAt = 39.848
const bell = (v: number) => 4 * v * (1 - v)
const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a))

// The corner belongs to the stair spline. Three separate pushes along
// the curb precede the high bank back onto the first taxi.
export function yellowArc(seconds: number) {
  const t = streetBeat(seconds)
  const path = approach(Math.min(t, throwAt))
  const air = span(t, throwAt, firstCab)
  const slide = air * air * (2.2 - 1.2 * air)
  const lift = Math.min(1, air / 0.155)
  const x = path.x + (cabStart - path.x) * slide
  const y = path.y + 2.607 * bell(air * lift * (2 - lift))
  const z = path.z + (taxiZ + 0.43 - path.z) * ease(0, 1, air)
  const turn = path.turn + Math.PI * ease(0.08, 0.955, air)
  return { x, y, z, air, turn, flight: bell(air), pace: path.pace }
}

// Surface is sampled on the moving, deformed body. The final arc lands
// once on the raised rear ventilator of the M6, then on the near curb.
export function reboundArc(t: number, roof: number) {
  const leap = span(t, firstKick, touchBus)
  const landing = span(t, toeOff, returnAt)
  const inward = ease(0, 1, leap),
    outward = ease(0, 1, landing)
  const rise = bell(leap),
    fall = bell(landing)
  const launch = ease(firstKick, firstKick + 0.052, t)
  const x = 5.9 - 10.12 * inward + 10.05 * outward
  const z = 12.37 - 2.924 * inward + 3.745 * outward
  const load = roof + 0.019
  const contact = 3.176 - 0.046 * Math.sin(Math.PI * span(t, touchBus, toeOff))
  const y =
    load +
    (1.211 - load) * launch +
    (contact - 1.211) * leap +
    2.823 * rise +
    (curb - contact) * landing +
    2.247 * fall
  return { x, y, z, rise, fall, leap, landing, air: rise + fall }
}

export function runningStep(t: number) {
  return 5 * span(t, firstCab + 0.05, footprint(4))
}

// Each runner clears a bonnet, touches down on steel and launches again.
// The same path spans the two lenses on either side of the fifth footfall.
export function roofRun(x: number) {
  const mount = span(x, cabStart, taxiX(0))
  const route = (x - taxiX(0)) / 4.9
  const phase = mount < 1 ? mount : route - Math.floor(route)
  const ascent = mount < 1 ? 1.029 : 0.627
  const y = curb + 1.491 * mount + ascent * bell(phase)
  return { y, phase }
}

export function roofPlace(j: number) {
  const pair = Math.floor((j - 1) / 2)
  const front = j % 2 === 1
  const side = front ? 0.641 : -0.641
  return { pair, front, side, finish: 36.358 + pair * 0.306 + (front ? 0 : 0.083) }
}
export function pursuit(t: number, j: number) {
  if (j > 0 && j < 8) {
    // The railway of cabs is five equally spaced springs. Send two
    // runners to either side of each centreline. The hero's fifth
    // contact must never pause a chaser in the air behind him.
    const { pair, front, side, finish } = roofPlace(j)
    const left = Math.max(0, finish - t)
    const v = 8.859 - 0.193 * pair
    const toGo = v * (left < 0.116 ? (left * left) / 0.232 : left - 0.058)
    const target = taxiX(3 - pair)
    const path = target - toGo
    const x = path + side * ease(cabStart, cabStart + 4.9, path)
    const z = taxiZ + (front ? -0.387 : 0.215) + 0.095 * (pair % 2)
    const { y, phase } = roofRun(path)
    return { x, y, z, phase, vault: path > cabStart && t < finish }
  }
  const distance = 3.147 + j * 1.42
  const run = runningStep(t)
  const flatten = bell(span(t, firstCab, 2200 / 60))
  const coil = ease(footprint(4), firstKick, t)
  const x = cabStart + 4.9 * run - distance - 1.11 * flatten + coil * (1.134 + 0.083 * (j % 3))
  const z = taxiZ - 0.274 - 0.149 * (j % 3)
  const { y, phase } = roofRun(x)
  const vault = x > cabStart && phase > 0.04 && phase < 0.96
  const step = (t - firstCab) * 2.345 + 0.119 * j
  return { x, y, z, phase: vault ? phase : step - Math.floor(step), vault }
}
