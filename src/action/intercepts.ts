import type { Vector3 } from 'three'
import { deckFlex } from '../battle/landings'
import { firstCab, implosion } from '../battle/motor'
import { runPhase } from '../battle/cast-motion'
import type { Performer } from '../battle/company'
import type { Key } from '../silk/patterns'
import { streetBeat, yellowContacts } from './ascent'
import { curbAnswer } from './curb-duet'
import { chaserKey, queueKey, unseatRunner } from './pursuers'
import { coffeeDrop, coffeeEntry } from './coffee'
import { rooftopCaptain } from './rooftop'
import { handBack, relayGap, relaySpacing } from './avenue-duet'
import { cabStart, pursuit } from './bounds'
import { crossingPoint, windowBlue } from './window-duet'
import { flightOrigin } from './impact'
import { atHit, gate, lockHands, meet, motion, spline } from './motion'
import { echoCounter, echoParry, expressClash, roofClash } from './street-motion'
import { arc, peak, road, smooth, span, type Stage } from './stage'
const { PI } = Math

export type Player = {
  x: number
  y: number
  z: number
  key: Key
  turn?: number
  roll?: number
  face?: number
  scale?: number
  floor?: number
  wear?: number
  flash?: number
  visible?: boolean
}
export function attend(d: Stage, a: Performer, { x, y, z, key, ...state }: Player) {
  d.act(a, x, y, z, key.action, key.phase, { ...state, blend: key.blend, drawing: key.drawing })
}

// Sample the posed rig without allocating stage effects or moving shadows.
export function poseForContact(
  actor: Performer,
  sec: number,
  { x, y, z, turn, roll, key, scale = 1, face = 1 }: Player,
) {
  actor.body.position.set(x, y, z)
  actor.body.rotation.set(0, turn ?? 0, roll ?? 0, 'YXZ')
  actor.body.scale.set(face * scale, scale, scale)
  actor.pose(sec, key.action, key.phase, key.power, key.blend, key.drawing)
}

const curbMarks = [4.587, -1.119, -7.622]
export const clashTimes = [
  ...yellowContacts,
  roofClash,
  implosion,
  expressClash,
  echoParry,
  echoCounter,
] as const
export function clasp(lead: Performer, other: Performer, index: number, t: number): Vector3 {
  const age = t - clashTimes[index]
  const weight = atHit(age, 0.015, index < 3 ? 0.109 : 0.159)
  if (index === 0 || index === 2) return meet(lead, other, gate(age, -0.039, 0, 0.009, 0.057))
  if (index === 1) return lockHands(lead, other, gate(age, -0.056, 0, 0.009, 0.077), 0, 1)
  if (index === 3) return lockHands(lead, other, weight, 0, 1)
  if (index === 5) return lead.toe(0)
  if (index === 4) {
    // The vacant arm bends out toward the lens through the collision.
    // Leaving the default open hand here put it inside the hero's face.
    const fold = other.armOrigin(1)
    fold.x -= 0.092
    fold.y -= 0.472
    fold.z += 0.337
    other.grip(1, fold, gate(age, -0.229, -0.087, 0.049, 0.169))
    return meet(lead, other, gate(age, -0.046, 0, 0.011, 0.077))
  }
  if (index === 6) return crossingPoint(lead, other, t)
  if (index === 7) return meet(lead, other, gate(age, -0.042, 0.004, 0.011, 0.062))
  return meet(lead, other, weight)
}

function stumble(
  t: number,
  x: number,
  y: number,
  z: number,
  dir: number,
  dist: number,
  h: number,
  twist: number,
  time: number,
  toZ: number,
  scale = 1,
) {
  const u = span(t, 0, time),
    v = span(t, time, time + 0.301)
  const q = (1 - (1 - u) ** 1.541) * 0.876 + 0.124 * (1 - (1 - v) ** 2)
  const altitude = arc(u) * h + 0.283 * arc(v) + y * (1 - smooth(u, 0, 1))
  const roll = twist * 2 * PI * smooth(u, 0.061, 0.975)
  const move = x + dir * dist * q
  const p = smooth(u, 0, 0.922),
    pose = flightOrigin('yellow', 'fall', p, roll, move, altitude, -dir, scale)
  const weight = gate(u, 0, 0.157, 0.729, 1)
  return {
    x: move + (pose.x - move) * weight,
    y: road + altitude + (pose.y - altitude) * weight,
    z: z + (toZ - z) * smooth(u, 0.056, 0.881),
    roll,
    scale,
    face: -dir,
    floor: road,
    key: motion('fall', p),
    wear: 0.768 * smooth(t, 0, 0.283),
    flash: 0.57 * peak(t, 0.038, 0.057),
  }
}

// Never build a wall of eight identical runners. The front three occupy
// different slices of time. A deflection turns the middle runner sideways.
export function curbGuard(sec: number, i: number): Player {
  const t = streetBeat(sec)
  const age = t - yellowContacts[i]
  const z = 13.131 + 0.027 * i
  const mark = curbMarks[i]
  const shift = Math.min(age, 0)
  const x =
    mark + shift * (5.154 + i * 0.647) - 0.716 * peak(age, -0.178, 0.134) * smooth(age, 0, -0.226)
  const q = runPhase(x - mark, 'yellow')
  if (age <= 0)
    return {
      x,
      y: road,
      z,
      key: curbAnswer(age, i, motion('run', q)),
      floor: road,
    }
  const a = stumble(
    age,
    mark,
    0,
    z,
    -1,
    4.474 + 0.346 * i,
    2.351 + i * 0.169,
    i === 1 ? -1 : 1,
    0.791 + 0.114 * i,
    14.791 + 0.61 * i,
  )
  a.key = curbAnswer(age, i, a.key)
  if (i === 2) {
    a.x -= 1.545 * gate(age, 0, 0.093, 0.422, 0.964)
    a.y -= 0.615 * gate(age, 0, 0.11, 0.182, 0.558)
  }
  // Fall into the cutaway only after the hips have cleared the front lip.
  const drop = Math.max(0, age - 0.493)
  a.y -= 8.23 * drop * drop
  return { ...a, visible: age < 1.864, floor: age < 0.312 ? road : undefined }
}

// The first runner is the same figure on the roof, thrown backwards
// onto the near lane, pushing back up and finally carried off after the M6.
export function roofRunner(t: number, i: number, roof: number): Player {
  const p = chase(t, i, roof)
  if (i) p.key = chaserKey(p.key, t, i)
  return p
}
function chase(t: number, i: number, roof: number): Player {
  const start = pursuit(t, i)
  const f = i === 0
  const onRoof = start.x > cabStart
  const intercept = f ? smooth(t, 36.131, roofClash - 0.005) : 0
  // The supporting files arrive on the asphalt after the camera has
  // cleared the corner. No bodies enter through the upper matte.
  const trail = start.x + Math.min(0, t - firstCab - 0.05) * 6.99
  const x = trail + (4.518 - trail) * intercept
  const top = f ? roof + 0.019 : 1.524
  const y = start.y + (top - start.y) * intercept
  const z = start.z + (12.184 - start.z) * intercept
  const scale = f || i === 2 ? 1 : 0.916
  const phase = onRoof
    ? ((start.x - cabStart) / 4.9) % 1
    : runPhase(x + 22.37 + z - 8.57, 'yellow', scale)
  const at = f ? roofClash : unseatRunner(i)
  const age = t - at
  if (age <= 0) {
    // The front runner's long stride reaches the takeoff half a metre
    // earlier. Fold his arm then, before its bend opposes the leap pose
    // and the interpolated elbow can reverse in a single exposure.
    const launch = f
      ? smooth(start.x, cabStart - 1.6, cabStart - 0.5)
      : smooth(start.x, cabStart - 1.42, cabStart)
    const shift = f ? smooth(t, 36.531, roofClash - 0.017) : smooth(age, -0.114, 0)
    const key = onRoof
      ? motion('leap', phase, f ? 'brace' : 'idle', f ? 0.376 : 0, shift)
      : motion('run', phase, 'leap', 0, launch)
    const lane =
      coffeeEntry[i] && t < coffeeEntry[i].join
        ? coffeeDrop(i, t, x, z, key)
        : { x, y, z, key, floor: onRoof ? undefined : road }
    return {
      ...lane,
      key: f ? rooftopCaptain(t, lane.key) : queueKey(t, i, lane.x, lane.key, start.phase, age),
      scale,
      visible: t >= 32.4 && lane.x > -23.45,
    }
  }
  const impactX = f ? 4.518 : pursuit(at, i).x
  const impactZ = f ? 12.184 : pursuit(at, i).z
  const landX = -5.88 - i * 1.468
  const landZ = 13.113 + (i % 2 ? 0.185 : -0.054) - i * 0.029
  const a = stumble(
    age,
    impactX,
    (f ? top : pursuit(at, i).y) - road,
    impactZ,
    -1,
    impactX - landX,
    f ? 1.631 : 1.937 + 0.181 * i + 1.5 * (i % 2),
    i % 2 ? 1 : -1,
    f ? 1.464 : 1.203 + 0.032 * i,
    landZ,
    scale,
  )
  if (f) {
    // The captain spills into the near lane below his airborne partners.
    a.x += 1.533 * gate(age, 0.127, 0.434, 0.695, 1.219)
    a.z += 0.807 * gate(age, 0.053, 0.384, 0.843, 1.412)
    a.key = rooftopCaptain(t, a.key)
  }
  if (i === 1) {
    a.x +=
      1.772 * gate(age, 0.112, 0.482, 0.967, 1.476) +
      0.665 * gate(age, 0.682, 0.949, 1.115, 1.447) +
      0.781 * gate(age, 0, 0.071, 0.169, 0.413)
    a.y += 0.874 * gate(age, 0.033, 0.357, 0.604, 1.051)
  }
  if (i) {
    // At the far end of each arc the falling bodies have different
    // angular speeds. Stagger the lanes until the shoulders settle.
    const lane = i % 2 ? -0.834 : 0.051
    a.z += lane * gate(age, 0.66, 0.934, i === 1 ? 1.646 : 1.381, i === 1 ? 1.967 : 1.65)
    a.key = queueKey(t, i, x, a.key, start.phase, age)
  }
  const riseAt = Math.max(39.37 + i * 0.019, at + (f ? 1.464 : 1.203 + 0.032 * i) + 0.301)
  if (t > riseAt) {
    const stand = span(t, riseAt, 40.119 + i * 0.026)
    const charge = smooth(t, 40.206 + 0.047 * i, 41.995 + 0.023 * i)
    const settle = smooth(t, 41.472 + 0.014 * i, implosion)
    const mark = -0.743 - i * 1.578
    const xx = landX + (mark - landX) * (charge + (1 - charge) * settle)
    const zz = landZ + (13.067 + 0.091 * (i % 3) - landZ) * settle
    const key = motion(
      'rise',
      stand,
      'run',
      runPhase(xx - landX, 'yellow', scale),
      smooth(t, 39.997 + 0.032 * i, 40.449 + 0.032 * i),
    )
    if (t > 41.368)
      Object.assign(key, motion('run', runPhase(xx - landX, 'yellow', scale), 'idle', 0, settle))
    return { x: xx, y: road, z: zz, scale, floor: road, key, wear: 0.347 }
  }
  return a
}

export function streetWing(t: number, i: number): Player {
  const at = implosion + i * 0.106
  const x = -0.743 - i * 1.578,
    z = 13.067 + 0.091 * (i % 3)
  const age = t - at
  const side = i % 2 ? 1 : -1
  const state = stumble(
    t - at,
    x,
    0,
    z,
    -1,
    7.573 + i * 0.579,
    i === 1 ? 3.58 : i % 2 ? 2.151 : 3.433,
    i % 2 ? 1 : -1,
    1.243 + 0.036 * i,
    13.191 - 0.024 * i,
    0.916,
  )
  // The travelling wave outruns the people it lifts. Decouple
  // vertical and lateral impulse so nobody passes through the next row.
  state.z -= (side > 0 ? 1.14 : 0.327) * gate(age, 0.006, 0.173, 0.875, 1.284)
  state.x += 0.487 * gate(age, 0, 0.113, 0.291, 0.663)
  if (i === 3) state.x -= 0.755 * gate(age, 0, 0.127, 0.256, 0.402)
  if (i === 4) {
    const split = gate(age, 0, 0.123, 0.242, 0.497)
    state.x -= 0.349 * split
    state.z += 0.295 * split
  }
  return {
    ...state,
    key: chaserKey(state.key, t, i),
    visible: t < at + 2.013,
  }
}

const relayPath = spline([
  [43.476, -15.886],
  [44.688, -9.991],
  [45.631, -3.142],
  [46.137, -0.697],
  [expressClash, -0.062],
])
export function lastRunner(t: number, i: number): Player {
  const p = relay(t, i)
  p.key = chaserKey(p.key, t, i, true)
  return p
}
function relay(t: number, i: number): Player {
  const time = t - i * relayGap
  const age = time - expressClash
  const end = -0.062 - i * relaySpacing
  const x = relayPath(time)[0] - i * relaySpacing
  const z = 13.134 + 0.071 * i
  if (age <= 0) {
    const move = runPhase(x + 15.886, 'yellow')
    const key = motion('run', move, 'idle', 0, smooth(age, -0.253, 0))
    return { x, y: road, z, floor: road, key, visible: t >= 43.476 }
  }
  const fall = stumble(
    age,
    end,
    0,
    z,
    -1,
    12.421 + i * 0.943,
    2.181 + i * 0.982,
    i % 2 ? 1 : -1,
    1.093 + 0.084 * i,
    13.204,
  )
  handBack(age, end, z, fall, i)
  return { ...fall, visible: age < 2.463 }
}

// A blue cape is visible above the far side of the window before the
// hero pivots. Two different gathers and a shared hand mark precede the
// drop. No body disappears on the hit.
const arrival = spline([
  [50.032, 5.872, 17.716, 6.309, -0.411],
  [50.972, -0.168, 13.656, 5.672, -0.339],
  [51.439, -3.517, 10.718, 5.203, -0.223],
  // Land on the street side of the bent return. Hold depth while the
  // outside heel carries the load, then step in across the second bay.
  [51.694, -4.123, 9.676, 5.104, 0],
  [51.941, -4.631, 9.676, 5.104, 0],
  [echoParry, -5.653, 9.676, 4.931, 0],
  [52.604, -5.225, 9.676, 4.952, 0],
  [echoCounter, -5.768, 9.676, 4.944, 0],
  [53.342, -4.344, 10.761, 5.277, 0.417],
  [53.627, -2.163, 11.878, 6.027, 2.172],
  [54.36, 5.314, 8.514, 7.088, 5.418],
  [55.11, 9.711, 3.682, 8.074, 6.271],
])
export function highBlue(t: number): Player {
  const [x, y, z, roll] = arrival(t)
  const age = t - echoCounter
  const land = motion(
    'leap',
    span(t, 50.31, 51.722),
    'land',
    span(t, 51.694, 52.177),
    smooth(t, 51.529, 51.694),
  )
  const key =
    t < 51.746
      ? land
      : t < 52.49
        ? motion('land', span(t, 51.694, 52.177), 'brace', 0.422, smooth(t, 51.746, 52.211))
        : t < echoCounter
          ? motion('brace', 0.422, 'idle', 0, smooth(t, 52.49, 53.01))
          : motion('idle', 0, 'fall', span(age, 0, 1.67), smooth(age, 0, 0.244))
  return {
    x,
    y: y + deckFlex(t, 3),
    z,
    roll,
    turn: PI,
    key: windowBlue(t, x, key),
    visible: t > 50.032,
    wear: 0.463 * smooth(age, 0, 0.139),
    flash: 0.583 * peak(age, 0.049, 0.043),
  }
}
