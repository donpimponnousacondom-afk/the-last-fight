import type { Performer } from '../battle/company'
import { dressRelief, holdOn } from '../battle/rescue'
import { blueExitAt, carryBlue } from '../silk/direction'
import { drawCaptain, drawLead } from './echo-drawings'
import { makeArcade } from '../battle/arcade-gear'
import { inkTrail } from './ink-trail'
import { Vector3 } from 'three'
import { proportions, runPhase } from '../battle/cast-motion'
import type { Key } from '../silk/patterns'
import { drawing, gate, frameWith, hitStop, lens, motion, spline, recoil } from './motion'
import { accent } from './impact'
import { crossingEndClock, orbitAt, stopZ } from './orbit'
import { road, smooth, span, peak, arc, type Stage } from './stage'

// The last runner enters as the camera lands after the domain. Two clashes
// happen in front of the lens. Time only sticks once the hands have met.
const lane = 13.119,
  leadX = -1.578,
  captainX = -4.195
export const checkAt = 1.15,
  echoContact = 2
const frozen = (s: number) => hitStop(hitStop(s, checkAt, 0.047, 0.179), echoContact, 0.082, 0.189)
const path = spline([
  [0, 0, stopZ],
  [0.135, 0, stopZ],
  [0.356, -0.092, 10.521],
  [0.654, -0.31, 11.947],
  [0.82, -0.616, 12.919],
  [0.88, -0.693, lane],
  [1.01, -0.753, lane],
  [1.15, -0.828, lane],
  [1.251, -0.814, lane],
  [1.34, -0.786, lane],
  [1.531, -0.804, lane],
  [1.675, -0.829, lane],
  [1.801, -0.962, lane],
  [1.906, -1.152, lane],
  [2, -1.467, lane],
  [2.171, -1.534, lane],
  [2.784, leadX, lane],
])
const counter = spline([
  [-0.52, -12.52],
  [0.443, -6.41],
  [0.753, -3.847],
  [0.919, -2.945],
  [1.063, -2.523],
  [1.15, -2.41],
  [1.253, -2.58],
  [1.339, -2.602],
  [1.464, -2.486],
  [1.593, -2.34],
  [1.688, -2.321],
  [1.853, -2.493],
  [2, -2.515],
  [2.115, -3.154],
  [2.304, -3.766],
  [2.553, -4.051],
  [2.874, captainX],
])

export function echoLead(s: number) {
  const t = frozen(s)
  const [px, pz] = path(t)
  const turn = -Math.PI * (0.224 * smooth(t, 0.061, 0.282) + 0.776 * smooth(t, 0.226, 0.863))
  const travel = smooth(t, 0.257, 0.496)
  const toeX = -0.197 * (1 - Math.cos(turn)) - 0.176 * Math.sin(turn)
  const toeZ = stopZ + 0.176 * (1 - Math.cos(turn)) - 0.197 * Math.sin(turn)
  const x = toeX + (px - toeX) * travel,
    z = toeZ + (pz - toeZ) * travel
  const step = 0.304 * arc(span(t, 0.259, 0.863)) ** 1.32
  const action =
    t < 0.257
      ? motion('land', 1)
      : t < 0.866
        ? motion('leap', span(t, 0.257, 0.866))
        : t < 1.78
          ? motion('brace', 0.423)
          : t <= 2.4
            ? motion('snap', 0.185 + 0.266 * smooth(t, 1.799, 2))
            : motion('land', 0.332 + 0.668 * smooth(t, 2.4, 4.987))
  const key: Key = {
    ...action,
    drawing: drawLead(drawing(action), t, x),
    seed: 1.074,
    clock: crossingEndClock + Math.max(0, t),
    // The scarf lags behind the turning shoulders. A short crosswind
    // separates the two tips when the camera sees the collar end-on.
    root: [-x, step, -0.794 * gate(t, 0.272, 0.561, 0.598, 1.079)],
    wind: 1.17 - 0.04 * smooth(t, 0, 0.5) + 0.32 * peak(t, 0.87, 0.46) - 0.37 * smooth(t, 2.75, 4.14),
    lift:
      0.09 * gate(t, 0.159, 0.467, 0.537, 0.833) +
      0.423 * peak(t, 0.61, 0.327) +
      0.273 * peak(t, 1.6, 0.184) -
      0.282 * peak(t, 2.652, 0.27),
    gusts: [
      { centre: [-0.791, 1.008, -0.417], start: 0.204, strength: 0.675 },
      { centre: [-0.842, 1.696, 0.447], start: 0.282, strength: 0.439 },
      { centre: [1.49, 1.183, 0.06], start: checkAt, strength: 0.39 },
      { centre: [2.487, 1.026, 0.028], start: 2, strength: 0.994 },
    ],
  }
  return { x, z, step, turn, key }
}

export function echoBlue(s: number) {
  const t = frozen(s)
  const exit = blueExitAt(t + 1)
  const f = exit.dropped
  const [x] = counter(t)
  const z = lane - 0.04 - 0.337 * (1 - smooth(t, 0.17, 0.932))
  const spring = 0.301 * arc(span(t, 1.36, 1.857)) ** 1.28
  const skip =
    0.381 * arc(span(t, 2.023, 2.531)) +
    0.124 * arc(span(t, 2.531, 2.814)) +
    0.032 * arc(span(t, 2.814, 2.96))
  const hop = spring + skip
  const fall =
    0.313 * smooth(t, 2.011, 2.297) + 0.373 * smooth(t, 2.229, 2.565) + 0.314 * smooth(t, 2.548, 2.967)
  const action: Key =
    t >= 2
      ? { ...carryBlue(t + 1), phase: fall }
      : t < 1
        ? motion('run', 0.981 + runPhase(x + 2.344, 'blue'))
        : t < 1.306
          ? motion('brace', 0.45)
          : motion('leap', span(t, 1.306, 1.922))
  // The impact reaches the shoulder before the heavy hem drops. Keep
  // pressure continuous when handing the sheet to the rescue track.
  const settle = smooth(t, 2.054, 2.302)
  const wind = 1.22 + 0.323 * peak(t, 0.631, 0.421)
  const lift = 0.32 * peak(t, 1.167, 0.378) + 0.142 * peak(t, 1.682, 0.173)
  const key: Key = {
    ...action,
    drawing: drawCaptain(drawing(action, 'blue'), t, x),
    damage:
      0.627 +
      0.101 * smooth(t, checkAt, checkAt + 0.126) +
      0.272 * smooth(t, echoContact, echoContact + 0.22),
    clock: t + 1,
    seed: 0.64,
    wind: wind + settle * ((action.wind ?? 1) - wind),
    lift: lift + settle * ((action.lift ?? 0) - lift),
    root: [x - captainX + f.x, f.y + hop, z - lane + 0.04 + f.z],
    gusts: [
      { centre: [2.625, 1.183, 0.083], start: checkAt, strength: 0.541 },
      { centre: [1.708, 1.026, 0.028], start: 2, strength: 1.047 },
    ],
  }
  return { x: x + f.x, y: road + hop + f.y, z, roll: f.roll, key, exit }
}

const end = orbitAt(15.5)
const camera = lens([
  [
    0,
    Math.sin(end.angle) * end.distance,
    end.height,
    stopZ + Math.cos(end.angle) * end.distance,
    end.aimX,
    end.aimY,
    stopZ,
    end.fov,
    end.roll,
    28,
  ],
  [0.34, -1.98, 1.378, 18.469, -1.17, 1.116, 11.114, 34.87, 1.53, 39],
  [0.78, -3.152, 1.071, 20.312, -1.733, 1.052, 12.652, 32.73, 2.95, 39],
  [1.094, -2.39, 1.162, 18.704, -1.554, 1.026, 13.119, 29.3, -1.966, 46],
  [1.483, -0.653, 1.13, 18.477, -1.349, 1.017, 13.11, 29.81, -3.279, 53],
  [1.967, -1.464, 1.195, 17.509, -2.173, 1.037, 13.104, 31.42, 1.313, 53],
  [2.149, -2.145, 1.463, 18.633, -2.41, 0.99, 13.179, 32, 1.383, 43],
  [2.538, -4.069, 1.513, 20.35, -3.412, 1.031, 13.119, 31.72, -2.347, 39],
  [3.375, -4.54, 0.764, 20.589, -3.9, 0.794, 13.078, 31.441, -0.713, 46],
  [4.73, -3.884, 1.871, 22.882, -4.556, 0.898, 13.08, 31.03, 1.452, 39],
  [5.318, -5.576, 1.563, 22.427, -4.887, 1.029, 13.08, 31.662, -2.663, 43],
  [6, -2.7, 0.94, 18.55, leadX, 1.016, lane, 29.5, 2, 51],
])
export const echoCamera = (s: number) =>
  recoil(camera(s), s, [
    [checkAt, 0.442],
    [echoContact, 0.867, -1],
    [2.531, 0.434, -1],
  ])

// Fix the two contacts to the stage, including the ink marks. Steering
// to the moving chest after release dragged the fist along with the fall.
// A backward seek can reconstruct both marks without playing the approach.
function fixedContacts() {
  const a = echoLead(checkAt),
    b = echoBlue(checkAt)
  const scale = proportions.blue.scale
  const shoulder = drawing(a.key)
    .arms[0].start.clone()
    .applyAxisAngle(new Vector3(0, 1, 0), a.turn)
    .add(new Vector3(a.x, road + a.step, a.z))
  const other = drawing(b.key, 'blue')
    .arms[1].start.clone()
    .multiplyScalar(scale)
    .add(new Vector3(b.x, b.y, b.z))
  const clash = shoulder.lerp(other, 1 / (1 + scale))
  clash.y += 0.087
  clash.z += 0.039
  const c = echoBlue(echoContact)
  const p = drawing(c.key, 'blue')
  const hit = p.hip
    .clone()
    .lerp(p.shoulder, 0.5)
    .multiplyScalar(scale)
    .add(new Vector3(c.x + 0.058, c.y, c.z + 0.039))
  return { clash, hit }
}

export const echoMarks = fixedContacts()
export function closeEcho(lead: Performer, opponent: Performer, t: number) {
  const block = gate(t, checkAt - 0.084, checkAt, checkAt + 0.008, checkAt + 0.078)
  const contact = gate(t, echoContact - 0.051, echoContact, echoContact + 0.011, echoContact + 0.139)
  const { clash, hit } = echoMarks
  if (block > 0) {
    lead.grip(0, clash, block)
    opponent.grip(1, clash, block)
  }
  if (contact > 0) lead.grip(1, hit, contact)
  return echoMarks
}

const presentation = spline([
  [0, 0.786],
  [0.71, 0.911],
  [0.84, 0.629],
  [1.029, 1.31],
  [checkAt, 1.689],
])
function echoDrop(t: number) {
  const age = Math.max(0, t - checkAt)
  const position = echoMarks.clash
    .clone()
    .add(new Vector3(-4.964 * age, age * (7.717 - 7.892 * age), 1.826 * age))
  return { position, angle: presentation(t)[0] - 9.413 * age, bank: 0.653 * Math.sin(5.71 * age), age }
}

// The lost blue cel keeps exactly the rotation and origin of the final held
// frame. It arcs across the dark shop windows and over the table's edge.
function looseCel(d: Stage, captain: Performer) {
  const item = makeArcade('blue-hour')
  const prop = item.body
  const wrist = captain.sockets.right
  const space = captain.body.parent!
  d.ends(item.dispose)
  prop.scale.setScalar(0.91)
  return (t: number) => {
    const { position, angle, bank, age } = echoDrop(t)
    const held = age === 0
    const parent = held ? wrist : space
    if (prop.parent !== parent) parent.add(prop)
    prop.visible = t >= 0 && age < 1.261
    if (!prop.visible) return
    if (held) {
      wrist.rotation.set(0, 0, angle)
      prop.position.set(0, 0, 0)
      prop.rotation.set(0, 0, 0)
    } else {
      prop.position.copy(position)
      prop.rotation.set(0, bank, angle, 'YXZ')
    }
    item.mount(held)
    item.animate(t, 0.328 + 0.661 * peak(t, checkAt, 0.132))
  }
}

function lines(d: Stage) {
  // Build the blue swipe from the actual heel and knee once. The leading
  // edge crosses the hero only after he has dropped below it. A reverse
  // seek samples the same curve as normal playback.
  const start = 1.42,
    duration = 0.357
  const nodes = Array.from({ length: 92 }, (_, i) => {
    const b = echoBlue(start + (duration * i) / 91)
    const leg = drawing(b.key, 'blue').legs[0]
    const world = (v: Vector3) =>
      v
        .clone()
        .multiplyScalar(proportions.blue.scale)
        .add(new Vector3(b.x, b.y, b.z))
    const toe = world(leg.toe)
    return [world(leg.knee).lerp(toe, 0.396), toe]
  })
  const wind = inkTrail(d, 0x27ceff, 0.125)
  const trace = (u: number): [Vector3, Vector3] => {
    const f = u * 91
    const n = Math.min(90, Math.floor(f))
    const sample = (k: number) => nodes[n][k].clone().lerp(nodes[n + 1][k], f - n)
    return [sample(0), sample(1)]
  }
  const impact = d.spark([-4.247, road + 0.071, 13.139], 0.744, 0xd4e8ff, 16)
  const skip = d.spark([-4.852, road + 0.05, 13.176], 0.379, 0xffcf5d, 9)
  const step = d.spark([-1.347, road + 0.041, 13.191], 0.472, 0x92e9ff, 9)
  return (s: number) => {
    wind(s - start, duration, trace, 0.748)
    step(s - 0.898, 0.152)
    impact(s - 2.531, 0.24)
    skip(s - 2.814, 0.153)
  }
}

export function lastEcho(d: Stage, hero: Performer) {
  const captain = d.cast('blue'),
    ally = d.cast('blue', { front: true })
  captain.body.name = 'Blue · last runner'
  ally.body.name = 'Blue · relief'
  dressRelief(ally)
  const blue = d.tailor(captain, (s) => echoBlue(s).key, false, 6)
  const drop = looseCel(d, captain)
  const print = lines(d)
  const glint = d.spark(echoMarks.clash.toArray(), 0.916, 0x71dcff, 15)
  const pulse = accent(d, echoMarks.hit.toArray(), 1.317, -1, 0xffcf5d)
  const crack = d.spark(echoMarks.hit.toArray(), 1.268, 0xffd653, 26)
  return (s: number) => {
    const t = frozen(s)
    const b = echoBlue(s)
    const visible = s >= 0
    const { carrier: a, grip, twist, raise } = b.exit
    blue(s, b.x, b.y, b.z, {
      visible: visible && s < 5.898,
      floor: road,
      roll: b.roll,
      wear: 0.106 + 0.759 * smooth(t, 2, 2.529),
      flash: 0.338 * peak(s, 2.073, 0.046),
    })
    // Reverse the runner's stride only while the crouch fully owns the
    // legs. Both runs advance with the actual distance along the street.
    const stride = runPhase(b.exit.grip === 0 ? a.x + 9.991 : b.exit.travel, 'blue')
    d.act(ally, captainX + a.x, road + a.y, lane - 0.04 + a.z, a.action, stride, {
      visible: s >= 2 && s < 5.719,
      floor: road,
      turn: twist,
      face: a.face,
      roll: a.roll,
      blend: a.blend,
      wear: 0.177 + 0.17 * raise,
    })
    holdOn(ally, captain, grip)
    closeEcho(hero, captain, t)
    drop(t)
    print(s)
    if (visible) {
      glint(s - checkAt, 0.208)
      crack(s - echoContact, 0.189)
      pulse(s - echoContact - 0.039, 0.83)
      frameWith(d, echoCamera(s))
    } else {
      glint(-1)
      crack(-1)
      pulse(-1)
    }
  }
}
