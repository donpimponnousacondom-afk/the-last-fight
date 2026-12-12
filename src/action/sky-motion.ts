import { airDrawing, reply } from './rival-air'
import { Vector3 } from 'three'
import { relics } from '../battle/relics'
import { clamp, samplePose, tau } from '../battle/cast-motion'
import type { Key, Pulse } from '../silk/patterns'
import type { Vec3 } from '../studio/tracks'
import { homeCamera, homeLead, homePose, rivalPosition, rivalTrack } from './home'
import { cameraKey, gate, joint, lens, motion, spline, type Lens } from './motion'
import { rivalCamera, rivalPose, type RivalPose } from './rival-motion'
import type { Rival } from './rival-duel'
import { peak, smooth, span, tween } from './stage'

const { PI, cos, sin, exp } = Math
export const burstAt = 92.815,
  firstPulse = 95.75,
  lastPulse = 99.5,
  catchAt = 104.454
const subject = { hero: rivalPose(88, 'hero'), red: rivalPose(88, 'red') }
const next = rivalPosition(0)
const penultimate = homePose(0, 'hero').position
const opponent = homePose(0, 'red').position
const exit = homeCamera(0)
const outset = rivalCamera(88)

// Only the lens moves for these four seconds. Climbing on the side views
// separates the two figures vertically as their projections cross.
export function orbitAngle(s: number) {
  const u = span(s, 88, 92)
  // The lens clears the hero's head before Pip raises a paw. Ease the
  // final turn across the glass while keeping both endpoints at rest.
  return tau * (u * u * (3 - 2 * u) + 0.038 * gate(u, 0.281, 0.744, 0.78, 1))
}
const rail = lens([
  cameraKey(92, outset),
  [92.31, -0.961, 10.43, 36.16, -1.268, 9.862, 26.67, 37.28, -2.681, 45],
  [92.659, -1.898, 9.617, 32.39, -1.997, 9.237, 25.89, 34.45, -1.716, 52],
  [burstAt, -1.672, 9.387, 32.06, -1.682, 9.517, 25.179, 35.917, -2.037, 48],
  [93.16, -0.821, 9.013, 33.673, -0.826, 10.733, 22.871, 39.114, 0.816, 39],
  [93.746, -0.316, 8.219, 34.218, -0.16, 11.413, 20.56, 38.491, 1.433, 42],
  [94.417, 0.623, 8.721, 33.221, 0.524, 11.642, 18.792, 36.224, 2.617, 41],
  [95.243, 0.405, 9.87, 29.789, 0.162, 11.067, 17.844, 34.164, 1.493, 42],
  [95.794, -0.612, 10.454, 28.611, 0.03, 10.64, 17.432, 33.274, -0.991, 41],
  [96.618, -0.417, 10.003, 30.819, 0.166, 10.298, 16.9, 34.326, 3.21, 37],
  [97.52, 0.192, 9.384, 34.042, 0.157, 10.021, 16.329, 35.911, 4.913, 32],
  [98.6, 1.33, 10.237, 35.776, -0.042, 10.137, 16.474, 35.067, -3.3, 34],
  [99.238, 1.517, 10.84, 33.554, -0.622, 10.271, 16.683, 33.923, -5.181, 36],
  [99.753, 1.179, 13.466, 35.54, -2.923, 10.851, 15.38, 36.412, -7.743, 31],
  [100.58, 4.923, 19.41, 38.865, -5.784, 10.461, 12.305, 38.294, -12.631, 28],
  [101.316, 10.93, 22.854, 40.571, -2.169, 10.544, 11.51, 40.831, -13.919, 24],
  [101.94, 5.673, 24.21, 41.593, 1.013, 10.677, 11.04, 40.27, -3.123, 23],
  [102.582, -6.57, 20.931, 40.747, 2.093, 10.84, 12.816, 38.227, 9.808, 27],
  [103.257, -3.697, 17.638, 38.893, 1.369, 11.991, 14.272, 36.437, 4.976, 29],
  [103.82, -0.488, 15.482, 34.821, 1.134, 12.794, 16.184, 37.817, 1.337, 41],
  [catchAt, 2.198, 13.247, 31.89, 0.588, 11.812, 17.033, 35.43, -2.412, 49],
  [105.015, 4.247, 12.137, 29.307, 0.946, 11.685, 16.207, 33.957, -2.871, 51],
  [105.484, 5.39, 10.327, 26.446, 2.328, 10.622, 14.212, 32.83, -0.627, 47],
  [105.928, 7.745, 7.426, 21.746, 5.415, 7.631, 10.472, 32.73, 2.442, 40],
  [106.247, 9.183, 4.395, 16.68, 7.212, 4.866, 7.05, 31.971, 1.579, 43],
  [106.548, 10.088, 1.816, 11.641, 8.373, 2.319, 3.893, 30.512, -0.88, 48],
  [106.821, 10.473, 0.906, 8.959, 8.765, 1.284, 2.563, 29.541, -2.181, 52],
  cameraKey(107, exit),
])

// A pulse exists for only one 192 BPM count. Both the ink size and its
// velocity reach zero before the next socket or drawing is selected.
export function skyBeat(s: number) {
  const beat = clamp((s - firstPulse) / (lastPulse - firstPulse)) * 12
  const i = Math.min(11, Math.floor(beat))
  const q = beat - i
  const item = relics[i]
  const side = item.socket === 'left' ? -1 : 1
  const phase = smooth(q, 0.056, 0.914)
  const amount = gate(q, 0, 0.224, 0.727, 1)
  const accent = sin(PI * q) ** 2
  const rake = [-0.38, -0.27, 0.14, 0.08, -0.28, -0.088, 0.17, -0.316, 0.064, -0.096, 0.03, 0][i]
  const pitch = rake + (0.544 + 0.112 * (i % 3)) * (1 - 2 * phase)
  return {
    i,
    q,
    beat,
    item,
    side,
    amount,
    accent,
    angle: side > 0 ? pitch : PI - pitch,
    bend: side * 0.795 * sin(tau * (q - 0.174)),
    follow: side * 0.882 * sin(tau * (q - 0.313)),
  }
}

export function skyCamera(s: number): Lens {
  if (s <= 88 || s === 92) return rivalCamera(88)
  if (s < 92) {
    const a = orbitAngle(s),
      lift = sin(a) ** 2
    // Keep a little altitude through the reverse. Otherwise an extreme
    // side view puts the front crown on top of the rear figure's feet.
    const reverse = ((1 - cos(a)) / 2) ** 2
    const radius = 11.94 - 1.526 * lift - 1.383 * sin(PI * span(s, 88, 92)) ** 2
    const crane = 10.43 * lift + 3.578 * (1 - lift) * reverse
    return {
      position: [radius * sin(a), 10.731 + crane, 27.231 + radius * cos(a)],
      target: [0, 10.12 + 0.022 * lift, 27.231],
      fov: 41 + 3.54 * lift,
      roll: -3.423 * cos(a) + 2.447 * sin(a),
      blur: 42,
    }
  }
  const shot = rail(s)
  const pulse = skyBeat(s)
  // Ease in the impulse as well as damping it. Nothing changes abruptly
  // on the first frame of the burst or when the next pulse takes over.
  const recoil = (age: number, amplitude: number) => {
    const a = amplitude * gate(age, 0, 0.032, 0.31, 0.52) * exp(-7.8 * Math.max(0, age))
    shot.target[0] += a * 0.087 * cos(age * 51)
    shot.target[1] += a * 0.136 * sin(age * 52)
    shot.roll += 1.46 * a * cos(47 * age)
    shot.position[2] -= 0.243 * a
  }
  recoil(s - burstAt, 1.23)
  recoil(s - 100.839, 0.815)
  recoil(s - catchAt, 0.71)
  const uncurl = gate(s, 94.437, 95.547, 95.997, 97.08)
  shot.position[2] += 0.963 * uncurl - 0.532 * pulse.accent
  shot.target[1] += 0.257 * uncurl
  shot.fov += 1.46 * uncurl
  // Open the bank before the last echoes peel away. Lift the sightline
  // with the sash, then follow both of them down to the catch.
  shot.fov += 6.36 * gate(s, 97.58, 99.54, 100.08, 101.3)
  shot.target[1] +=
    1.39 * gate(s, 97.58, 99.54, 102.83, 104.28) + 1.76 * gate(s, 100.84, 102.27, 102.62, 104.08)
  shot.roll += 0.46 * pulse.accent * (pulse.i % 2 ? -1 : 1)
  return shot
}

const route = (role: Rival) => {
  const p = subject[role]
  return [92, ...p.position, p.scale, p.roll, p.turn, p.key.power ?? 0, p.wear] as const
}
// xyz, scale, roll, yaw, energy, wear. The end of one motion supplies
// the tangent for the next. No path is restarted by a storyboard marker.
const flight = {
  hero: spline([
    route('hero'),
    [92.458, -2.238, 7.983, 26.503, 1.266, 0.147, 0.061, 0.041, 0.641],
    [92.738, -1.784, 8.093, 25.661, 1.311, 0.046, 0.023, 0.192, 0.611],
    [93.238, -0.463, 8.587, 22.371, 1.701, -0.036, 0, 0.91, 0.49],
    [93.952, -0.071, 9.181, 19.684, 1.829, 0, 0, 1, 0.451],
    [94.842, 0.082, 8.743, 18.061, 1.849, 0.011, 0, 0.988, 0.42],
    [95.539, 0.014, 8.009, 17.446, 1.857, 0, 0, 0.975, 0.381],
    [96.62, -0.016, 7.541, 17.161, 1.876, -0.034, 0, 0.95, 0.341],
    [97.71, 0.045, 7.194, 16.977, 1.891, 0.019, 0, 0.934, 0.309],
    [98.81, -0.269, 7.397, 17.036, 1.855, 0.032, 0, 0.926, 0.288],
    [99.455, -1.205, 7.723, 17.278, 1.742, 0.158, 0.068, 0.903, 0.265],
    [100.007, -6.009, 9.336, 17.126, 1.663, 0.47, 0.235, 0.845, 0.261],
    [100.511, -9.491, 11.523, 16.936, 1.63, 0.213, 0.178, 0.805, 0.26],
    [101.326, -5.43, 13.514, 17.141, 1.616, -0.542, -0.08, 0.746, 0.26],
    [102.214, 3.22, 12.091, 17.48, 1.591, -0.21, -0.228, 0.693, 0.257],
    [102.566, 2.501, 11.099, 17.886, 1.587, -0.078, -0.152, 0.651, 0.256],
    [103.301, -2.671, 9.23, 18.282, 1.547, -0.268, 0.038, 0.602, 0.255],
    [103.716, -3.51, 8.425, 18.412, 1.505, -0.378, 0.103, 0.478, 0.254],
    [104.41, -2.878, 8.759, 17.786, 1.487, -0.492, 0.072, 0.401, 0.251],
    [104.68, -2.541, 8.245, 17.096, 1.423, -0.251, 0.11, 0.361, 0.25],
    [105.077, -1.337, 8.563, 16.277, 1.377, -0.378, 0.148, 0.315, 0.247],
    [105.482, 0.799, 7.961, 14.813, 1.298, -0.302, 0.226, 0.261, 0.243],
    [105.896, 4.084, 5.262, 11.784, 1.202, -0.224, 0.29, 0.198, 0.238],
    [106.22, 7.399, 2.831, 8.109, 1.091, -0.127, 0.211, 0.09, 0.234],
    [106.479, 9.021, 0.981, 4.914, 1.023, -0.067, 0.106, 0.019, 0.232],
    [106.718, ...penultimate, 1, 0, 0, 0, 0.231],
    [107, ...penultimate, 1, 0, 0, 0, 0.231],
  ]),
  red: spline([
    route('red'),
    [92.726, 3.698, 8.141, 25.096, 1.255, -0.16, 0.037, 1, 0.55],
    [93.254, 5.587, 9.466, 19.785, 1.305, -0.819, 0.024, 0.82, 0.505],
    [94.39, 5.274, 9.51, 15.791, 1.369, -0.993, -0.156, 0.681, 0.476],
    [95.657, 5.398, 7.64, 11.878, 1.364, -0.416, -0.211, 0.648, 0.448],
    [97.582, 7.204, 8.654, 12.119, 1.298, -0.509, -0.101, 0.62, 0.432],
    [99.484, 5.601, 7.637, 12.067, 1.263, -0.437, -0.044, 0.607, 0.417],
    [100.072, 5.953, 9.557, 12.376, 1.318, -0.625, 0.058, 0.613, 0.409],
    [100.608, 5.988, 12.334, 12.03, 1.343, -1.259, 0.137, 0.61, 0.397],
    [101.377, 1.812, 11.697, 12.297, 1.331, -4.88, 0.201, 0.588, 0.369],
    [102.216, 10.511, 7.514, 13.199, 1.288, -6.732, 0.197, 0.563, 0.342],
    [103.24, 11.184, 10.684, 14.292, 1.24, -4.12, 0.093, 0.5, 0.317],
    [103.765, 12.183, 11.564, 14.399, 1.184, -1.837, 0.061, 0.443, 0.301],
    [104.456, 11.557, 12.332, 14.194, 1.145, 0.192, -0.138, 0.395, 0.292],
    [105.171, 12.729, 11.746, 12.486, 1.124, 0.535, -0.268, 0.366, 0.284],
    [106.077, 14.721, 9.137, 6.431, 1.067, 0.303, -0.117, 0.344, 0.252],
    [107, ...opponent, 1, next.roll, 0, 0.337, 0.241],
  ]),
}

function heroDrawing(s: number, power: number): Key {
  const gather = 0.607 * smooth(s, 92.175, 93.65) + 0.035 * smooth(s, 93.83, 95.536)
  if (s < 93.546) {
    const key = motion('leap', 0.469, 'ascend', gather, smooth(s, 92.013, 92.676))
    const pull = gate(s, 92.09, 92.547, 92.861, 93.536)
    if (pull > 0) {
      const p = samplePose('hero', key.action, key.phase, power, key.blend)
      // Raise the elbows into a tight draw. Release both wrists under
      // the scarf in a low V just as its four folded tails unfurl.
      const open = smooth(s, 92.647, 92.836)
      const load = gate(s, 92.236, 92.552, 92.641, 92.806)
      for (const i of [0, 1]) {
        const arm = p.arms[i],
          side = i ? 1 : -1
        const spread = 0.328 - 0.122 * load + 0.117 * open
        const reach = arm.start
          .clone()
          .add(
            new Vector3(
              side * spread,
              -0.198 + 0.108 * load - (0.209 + 0.032 * side) * open,
              0.136 + 0.108 * load,
            ),
          )
        const guide = arm.start
          .clone()
          .add(new Vector3(side * (0.415 + 0.048 * load), -0.181 + 0.177 * load, side * 0.342))
        arm.wrist.lerp(reach, pull)
        arm.elbow = joint(arm.start, arm.wrist, arm.elbow.lerp(guide, pull), 0.331)
      }
      key.drawing = p
    }
    return key
  }
  const beat = skyBeat(s)
  if (s < 99.5) {
    const phase = gather + 0.028 * sin(PI * beat.beat)
    return motion('ascend', phase)
  }
  if (s < 106.612) {
    const step = 0.296 + 0.294 * smooth(s, 99.5, 103.611) + 0.114 * smooth(s, 105.109, 106.29)
    if (s < 100.43) return motion('ascend', 0.642, 'leap', step, smooth(s, 99.5, 100.381))
    return motion('leap', step, 'land', 0.195, smooth(s, 106.251, 106.601))
  }
  const home = homeLead(s - 107)
  return motion('land', 0.195, home.action, home.phase, smooth(s, 106.628, 107))
}
// The feet keep their launch order as the torso unfolds toward camera.
// Lift one knee across the active count and let the other toe hang under
// its own weight. Solve each knee again to preserve the original lengths.
function suspension(key: Key, s: number, power: number) {
  const w = gate(s, 92.796, 93.154, 99.526, 99.937)
  if (w === 0) return
  const p = key.drawing ?? samplePose('hero', key.action, key.phase, power, key.blend)
  const breath = sin(2.072 * (s - burstAt))
  const { accent, beat } = skyBeat(s)
  const { index, load, send, drag } = reply(beat)
  for (const [i, leg] of p.legs.entries()) {
    const raised = i === 0
    const toe = leg.toe.clone().sub(leg.ankle)
    const offset = raised
      ? new Vector3(0.186 + 0.041 * breath, -0.672 + 0.047 * breath + 0.049 * accent, 0.098)
      : new Vector3(-0.263 + 0.026 * breath, -0.807 - 0.014 * breath, -0.054)
    // The leg opposite the leading shoulder trails each call, then
    // both feet follow the force of the answering pulse.
    if (raised) {
      offset.x += 0.093 * load - 0.081 * drag
      offset.y += [0.182, 0.031, 0.153, 0.106][index] * send + 0.069 * load
    } else {
      offset.x -= 0.095 * send
      offset.y += [0.059, 0.253, 0.107, 0.166][index] * send + 0.081 * drag
    }
    const pole = raised ? new Vector3(0.738, 0.031, 0.517) : new Vector3(-0.163, 0.012, 0.592)
    leg.ankle.lerp(offset.add(leg.socket), w)
    leg.knee = joint(leg.socket, leg.ankle, leg.knee.lerp(pole.add(leg.socket), w), 0.45)
    const tip = raised ? new Vector3(0.073, -0.097, 0.029) : new Vector3(-0.032, -0.118, 0.022)
    leg.toe.copy(leg.ankle).add(toe.lerp(tip, w))
  }
  key.drawing = p
}
function rivalDrawing(s: number): Key {
  if (s < 99.5) {
    const phase =
      0.454 * smooth(s, 92.853, 93.84) +
      0.105 * smooth(s, 93.86, 96.246) +
      0.05 * smooth(s, 96.246, 99.5)
    return motion('leap', 0.578, 'rebound', phase, smooth(s, 92.793, 93.473))
  }
  if (s < 104.184) {
    const lift = 0.48 + 0.126 * smooth(s, 100.26, 103.735)
    return motion('rebound', 0.609, 'leap', lift, smooth(s, 99.653, 100.571))
  }
  const home = rivalTrack(s - 107)
  return motion('leap', 0.606, home.action, home.phase, smooth(s, 104.693, 106.419))
}

const gusts: Record<Rival, Pulse[]> = { hero: [], red: [] }
function plane(s: number, role: Rival) {
  const [x, y, z, scale, roll, turn, power, wear] = flight[role](s)
  const pivot = role === 'red' ? gate(s, 99.518, 100.213, 103.68, 104.501) * 1.13 * scale : 0
  const beat = skyBeat(s)
  const sign = role === 'hero' ? 1 : -1
  const position: Vec3 = [
    x + pivot * sin(roll) + 0.106 * beat.accent * beat.side * sign,
    y + pivot * (1 - cos(roll)) + 0.061 * beat.accent,
    z,
  ]
  const start = subject[role]
  const root = start.key.root!
  // Carry translation into the cloth solve in the unmirrored frame. Blend
  // gradually onto the final table's rest coordinates during the descent.
  const settle = smooth(s, 103.26, 106.976)
  const local: Vec3 = [
    tween(
      root[0] + sign * (position[0] - start.position[0]) * 0.566,
      role === 'hero' ? 0 : 13.041 - next.fx,
      settle,
    ),
    tween(root[1] + (position[1] - start.position[1]) * 0.611, role === 'hero' ? 0 : next.fy, settle),
    tween(root[2] + (z - start.position[2]) * 0.589, 0, settle),
  ]
  return { position, scale, roll, turn, power, wear, root: local }
}
for (const role of ['hero', 'red'] as const) {
  for (const [s, strength] of [
    [burstAt, 1.017],
    [96.02, 0.37],
    [97.211, 0.324],
    [98.71, 0.461],
    [100.839, 0.673],
    [catchAt, 0.566],
    [106.718, 0.41],
  ]) {
    const { root } = plane(s, role)
    gusts[role].push({
      start: s - 76,
      centre: [root[0] + 0.31, root[1] + 0.391, root[2] - 0.215],
      strength,
    })
  }
}

export function skyPose(s: number, role: Rival): RivalPose {
  if (s <= 88) return rivalPose(s, role)
  if (s >= 107) return homePose(0, role)
  const hero = role === 'hero'
  const start = subject[role]
  const { root, power, wear, position, scale, turn, roll } = plane(s, role)
  const pose = hero ? heroDrawing(s, power) : rivalDrawing(s)
  if (hero) suspension(pose, s, power)
  airDrawing(pose, role, s, power, skyBeat(s))
  const air = gate(s, 92, 92.914, 104.14, 106.96)
  const settle = smooth(s, 103.36, 106.996)
  const clock = (start.key.clock ?? 0) + s - 88
  const seed = start.key.seed ?? 0
  const wind = tween(start.key.wind ?? 1, hero ? 0.833 : 1.087, settle) + air * (hero ? 0.138 : 0.279)
  const lift =
    0.24 * peak(s, burstAt, 0.32) +
    0.276 * peak(s, 100.53, 0.633) +
    0.381 * peak(s, 106.38, 0.483) -
    0.17 * peak(s, 106.74, 0.092)
  const key: Key = {
    ...pose,
    clock,
    seed,
    root,
    power,
    roll: start.face * roll,
    wind,
    lift,
    gusts: gusts[role],
  }
  return {
    position,
    face: start.face,
    turn,
    roll,
    scale,
    wear,
    flash: (hero ? 0.36 : 0.17) * peak(s, burstAt + 0.039, 0.062) + 0.074 * skyBeat(s).accent,
    key,
  }
}

const panePath = spline([
  [92, 0, 8.022, 11.971, 1.48, 0.819, 0],
  [94.45, -2.783, 8.171, 11.782, 1.48, 0.881, 0.019],
  [96.18, -5.362, 8.722, 11.164, 1.458, 0.932, 0.048],
  [99.494, -6.711, 10.336, 10.87, 1.447, 0.977, -0.093],
  [101.783, -2.455, 13.016, 13.19, 1.456, 0.989, -0.064],
  [103.494, 0.912, 15.224, 16.875, 1.472, 1, 0.093],
  [104.423, 1.29, 11.235, 16.891, 1.469, 1, 0.021],
  [104.738, 1.621, 11.636, 16.723, 1.459, 1, -0.042],
  [105.052, 2.437, 11.134, 15.592, 1.418, 0.963, 0.027],
  [105.485, 3.386, 9.97, 13.627, 1.344, 0.878, 0.073],
  [105.916, 4.71, 7.628, 9.932, 1.223, 0.754, 0.033],
  [106.235, 6.714, 4.418, 6.748, 1.114, 0.617, -0.047],
  [106.514, 7.866, 1.097, 3.039, 1.049, 0.371, -0.018],
  [106.808, 8.032, 0.027, 1.378, 1, 0, 0],
])
export function skyPane(s: number) {
  const [x, trackY, z, scale, free, roll] = panePath(s)
  // The pane accelerates right up to the catch. Its weight stretches the
  // two ribbons before the shorter rebound returns to the descent track.
  let y = trackY
  if (s >= 103.494 && s < catchAt) y = 15.224 - 3.989 * span(s, 103.494, catchAt) ** 2
  else if (s >= catchAt && s < 104.738) {
    const dt = s - catchAt
    const spring = smooth(s, catchAt, 104.738)
    y = 11.235 + 0.401 * spring - (7.978 / (catchAt - 103.494)) * dt * exp(-15.27 * dt) * (1 - spring)
  }
  const clock = s - 88 - 19 * smooth(s, 92, 105.62)
  const tap =
    peak(s, 91.376, 0.093) + peak(s, 91.611, 0.062) + peak(s, 107.297, 0.097) + peak(s, 104.892, 0.087)
  // Float past the outer edge of the runners before their circle closes.
  // The rising pane then rides over the solar field on both passes.
  const bank = gate(s, 95.26, 96.885, 97.05, 98.74)
  const lift = gate(s, 96.935, 99.61, 101.53, 103.71)
  const position: Vec3 = [
    x - 3.17 * bank - 2.25 * lift,
    y + 3.08 * bank + 7.385 * lift,
    z - 1.1 * bank - 1.495 * lift,
  ]
  return { position, clock, scale, free, roll, tap }
}
