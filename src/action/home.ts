import { Vector3, type Object3D } from 'three'
import { makeRelic } from '../battle/relics'
import { proportions, samplePose, type RigPose } from '../battle/cast-motion'
import type { Track, Key } from '../silk/patterns'
import type { Vec3 } from '../studio/tracks'
import { accent, fracture, splitSurface } from './impact'
import { crownWear, inkFan } from './rival-ink'
import { aroundShoulder, followMark, inkArm, windTrace } from './rival-cel'
import { carryArm } from './rival-duel'
import { bridge, frameWith, gate, hitStop, joint, lens, spline } from './motion'
import { amber, ruby, arc, peak, smooth, span, tween, wave, type Stage, type Play } from './stage'
const { cos, sin, PI, min, max } = Math

// All three cues run on the same eleven-second clock. The camera, flying
// crown and grit are free to continue on the score during a drawing hold.
export const lastHits = [
  1.11, 1.874, 2.694, 3.54, 4.637, 5.808, 6.487, 7.208, 7.932, 8.34, 9.017,
] as const
export const lastTap = 9.417
export const homePaw = (t: number) => peak(t, 0.297, 0.097) + gate(t, 9.211, lastTap, 9.769, 9.977)
const z = 2.631,
  floor = 0.018
type Player = 'hero' | 'red'
function freeze(t: number) {
  for (const [i, duration] of [
    [2, 0.055],
    [4, 0.043],
    [5, 0.059],
    [7, 0.103],
  ])
    t = hitStop(t, lastHits[i], duration, 0.257)
  return t
}

// Write the ankle prints onto the wood. Each stride finishes before the
// opposite heel leaves. Only the recoil into a deliberate two-foot skid
// moves both at once. The foot marks drive the actor, never the reverse.
type Step = [start: number, end: number, x: number, h: number]
const prints: Record<Player, Step[][]> = {
  hero: [
    [
      [0.599, 0.883, 10.121, 0.119],
      [1.271, 1.457, 10.088, 0.071],
      [2.198, 2.426, 10.515, 0.16],
      [3.052, 3.229, 11.041, 0.149],
      [3.474, 3.718, 11.616, 0.173],
      [5.218, 5.438, 11.027, 0.192],
      [5.622, 5.765, 11.361, 0.113],
      [6.031, 6.226, 11.865, 0.137],
      [6.457, 6.712, 12.453, 0.221],
      [8.696, 8.987, 12.083, 0.082],
    ],
    [
      [1.087, 1.247, 9.246, 0.124],
      [2.427, 2.604, 9.697, 0.116],
      [3.244, 3.471, 10.314, 0.091],
      [3.729, 3.97, 10.827, 0.162],
      [5.446, 5.617, 10.556, 0.155],
      [6.238, 6.445, 11.087, 0.122],
      [6.719, 6.978, 11.639, 0.157],
      [8.35, 8.686, 11.788, 0.098],
    ],
  ],
  red: [
    [
      [1.292, 1.49, 11.418, 0.192],
      [1.665, 1.829, 10.617, 0.115],
      [2.462, 2.626, 10.912, 0.094],
      [2.694, 3.54, 13.053, 0.091],
      [3.79, 4.004, 12.627, 0.109],
      [4.217, 4.391, 12.013, 0.177],
      [5.02, 5.227, 11.704, 0.155],
      [5.808, 6.487, 13.512, 0.086],
      [6.687, 6.881, 12.812, 0.107],
    ],
    [
      [1.496, 1.664, 12.128, 0.128],
      [1.843, 2.042, 11.528, 0.116],
      [2.261, 2.453, 11.736, 0.104],
      [2.694, 3.54, 13.989, 0.144],
      [4.011, 4.204, 13.473, 0.177],
      [4.396, 4.561, 12.865, 0.11],
      [5.231, 5.456, 12.596, 0.084],
      [5.808, 6.487, 14.437, 0.121],
      [6.888, 7.056, 13.664, 0.117],
    ],
  ],
}
function skidFraction(t: number) {
  return 1 - (1 - span(t, 4.637, 5.144)) ** 1.78
}
function footprint(t: number, role: Player, i: number) {
  const hero = role === 'hero',
    sign = i ? 1 : -1
  let x = hero ? 9.619 - sign * 0.322 : 12.464 + sign * 0.435
  // The hero scores parallel trails that run out together; toe pressure
  // shifts before the catch. Subsequent prints are in table coordinates.
  const skid = hero ? 1.237 * skidFraction(t) : 0
  let y = 0
  for (const [start, end, to, h] of prints[role][i]) {
    if (t < start) break
    const u = smooth(t, start, end)
    if (t < end) {
      x = tween(x, to + (start > 5 ? skid : 0), u)
      y = h * sin(PI * u)
      break
    }
    x = to + (start > 5 ? skid : 0)
  }
  return { x: x - skid, y }
}

// Spine shift, hip height, lean and the two wrist offsets in the actor's
// facing frame. The silhouettes use very different lines of action. The
// runner folds nearly flat under the high feint, while on the last charge
// the two are almost vertical until the lead drops a shoulder.
const gestures = {
  hero: spline([
    [0, -0.013, 0.806, 0.171, -0.32, -0.452, 0.426, -0.18],
    [0.354, 0.012, 0.858, 0.08, -0.423, -0.38, 0.312, -0.407],
    [0.712, -0.035, 0.681, 0.466, -0.447, -0.314, 0.396, 0.028],
    [1.046, 0.048, 0.753, 0.347, -0.284, -0.498, 0.435, 0.169],
    [1.21, -0.117, 0.491, 0.684, -0.431, -0.249, 0.439, 0.092],
    [1.548, -0.046, 0.727, 0.214, -0.348, -0.469, 0.446, 0.14],
    [1.823, 0.048, 0.308, 1.234, -0.529, -0.165, 0.157, -0.295],
    [2.022, 0.059, 0.307, 1.196, -0.43, -0.315, 0.151, -0.338],
    [2.312, -0.085, 0.47, 0.647, 0.412, -0.08, -0.444, -0.252],
    [2.527, -0.112, 0.552, 0.244, 0.381, 0.069, 0.079, -0.325],
    [2.694, 0.151, 0.705, 0.397, -0.491, -0.339, 0.134, -0.297],
    [2.728, 0.151, 0.705, 0.397, -0.491, -0.339, 0.134, -0.297],
    [2.917, 0.098, 0.697, 0.64, -0.413, -0.306, 0.589, 0.044],
    [3.217, -0.013, 0.724, 0.512, 0.386, -0.119, -0.463, -0.256],
    [3.49, 0.018, 0.699, 0.573, -0.503, -0.116, 0.449, 0.037],
    [3.733, 0.047, 0.622, 0.508, 0.248, -0.102, -0.512, -0.157],
    [4.127, 0.073, 0.737, 0.446, -0.387, -0.363, 0.478, 0.094],
    [4.41, -0.04, 0.784, 0.074, 0.344, 0.169, -0.478, -0.307],
    [4.637, -0.022, 0.741, 0.278, -0.459, -0.268, 0.406, 0.119],
    [4.669, -0.022, 0.741, 0.278, -0.459, -0.268, 0.406, 0.119],
    [4.861, -0.133, 0.561, 0.656, -0.445, -0.272, 0.543, 0.066],
    [5.135, -0.065, 0.391, 0.923, -0.532, 0.142, 0.25, -0.518],
    [5.396, -0.071, 0.644, 0.407, -0.454, -0.337, 0.476, 0.066],
    [5.64, -0.072, 0.449, 0.587, 0.067, -0.358, 0.376, 0.137],
    [5.808, 0.112, 0.523, 0.646, 0.119, -0.312, -0.401, -0.382],
    [5.842, 0.112, 0.523, 0.646, 0.119, -0.312, -0.401, -0.382],
    [6.031, 0.057, 0.728, 0.538, 0.512, 0.043, -0.393, -0.343],
    [6.232, -0.014, 0.632, 0.663, -0.502, -0.196, 0.345, -0.062],
    [6.445, 0.061, 0.71, 0.519, 0.396, 0.151, -0.433, -0.259],
    [6.699, 0.046, 0.654, 0.538, -0.395, -0.317, 0.46, 0.106],
    [6.937, -0.128, 0.582, 0.326, 0.455, 0.081, -0.468, -0.263],
    [7.073, -0.127, 0.448, 0.791, 0.112, -0.357, 0.253, -0.159],
    [7.208, -0.007, 0.598, 0.687, -0.595, -0.026, 0.089, -0.318],
    [7.29, -0.007, 0.598, 0.687, -0.595, -0.026, 0.089, -0.318],
    [7.698, 0.103, 0.611, 0.82, -0.563, -0.201, 0.617, 0.032],
    [8.263, 0.08, 0.644, 0.534, -0.469, -0.267, 0.522, 0.012],
    // A final half-step takes the weight back. Pip gets a small look
    // over the shoulder, with both heels planted through the title.
    [8.871, -0.048, 0.816, 0.158, -0.281, -0.513, 0.283, -0.501],
    [8.997, -0.015, 0.803, 0.06, -0.218, -0.591, 0.216, -0.55],
    [9.166, -0.018, 0.918, -0.043, -0.18, -0.624, 0.162, -0.604],
    [9.358, -0.031, 0.907, -0.136, -0.216, -0.609, 0.151, -0.61],
    [9.641, -0.014, 0.921, -0.131, -0.231, -0.592, 0.291, -0.554],
    [9.901, -0.014, 0.914, -0.094, -0.245, -0.576, 0.273, -0.581],
  ]),
  red: spline([
    [0, 0, 0.842, 0.07, -0.41, -0.316, 0.477, 0.132],
    [0.741, -0.033, 0.698, 0.49, -0.471, 0.064, 0.376, -0.181],
    [0.992, 0.029, 0.788, 0.409, -0.477, 0.173, 0.398, -0.216],
    [1.11, 0.049, 0.677, 0.452, -0.482, -0.1, 0.36, -0.412],
    [1.221, 0.047, 0.368, 0.937, -0.526, -0.225, 0.24, -0.56],
    [1.479, -0.007, 0.641, 0.558, 0.412, 0.063, -0.368, -0.313],
    [1.676, 0.012, 0.674, 0.686, 0.334, -0.135, -0.424, -0.331],
    [1.874, 0.119, 0.779, 0.463, -0.526, -0.25, 0.618, 0.024],
    [2.071, 0.041, 0.813, 0.411, -0.449, -0.092, 0.512, 0.015],
    [2.31, -0.057, 0.784, 0.172, 0.315, -0.291, 0.389, 0.017],
    [2.694, 0.017, 0.644, 0.304, 0.098, -0.411, -0.428, -0.273],
    [2.733, 0.017, 0.644, 0.304, 0.098, -0.411, -0.428, -0.273],
    [2.923, -0.033, 0.689, 0.148, -0.473, -0.097, 0.418, -0.241],
    [3.128, -0.016, 0.594, 0.578, -0.413, 0.119, 0.218, -0.413],
    [3.363, 0.023, 0.651, 0.406, -0.477, 0.171, 0.437, -0.104],
    [3.54, -0.031, 0.655, 0.346, -0.517, -0.201, 0.328, -0.414],
    [3.664, -0.026, 0.428, 0.882, -0.441, -0.073, 0.359, -0.432],
    [3.982, 0.036, 0.71, 0.501, 0.451, 0.075, -0.484, -0.208],
    [4.203, -0.03, 0.633, 0.617, -0.485, -0.267, 0.341, 0.015],
    [4.431, -0.074, 0.574, 0.413, 0.075, -0.317, 0.356, -0.139],
    [4.637, 0.055, 0.656, 0.446, 0.088, -0.327, -0.491, -0.163],
    [4.672, 0.055, 0.656, 0.446, 0.088, -0.327, -0.491, -0.163],
    [4.969, 0.024, 0.623, 0.724, 0.534, 0.029, -0.409, -0.259],
    [5.267, -0.006, 0.762, 0.256, -0.318, -0.495, 0.443, 0.117],
    [5.602, 0.046, 0.589, 0.563, 0.317, 0.076, -0.464, -0.227],
    [5.808, -0.017, 0.665, 0.289, -0.38, -0.195, 0.104, -0.475],
    [5.843, -0.017, 0.665, 0.289, -0.38, -0.195, 0.104, -0.475],
    [6.057, -0.088, 0.73, 0.027, -0.453, 0.137, 0.512, 0.134],
    [6.312, -0.034, 0.751, 0.271, -0.403, 0.29, 0.492, -0.258],
    [6.487, 0.051, 0.716, 0.416, -0.512, 0.184, 0.284, -0.431],
    [6.612, 0.068, 0.409, 0.859, -0.493, -0.143, 0.357, -0.357],
    [6.826, -0.033, 0.676, 0.631, 0.397, -0.135, -0.44, -0.211],
    [7.053, 0.086, 0.766, 0.332, -0.398, -0.395, 0.142, -0.309],
    [7.208, 0.031, 0.691, 0.25, -0.417, -0.331, 0.071, -0.469],
    [7.263, 0.031, 0.691, 0.25, -0.417, -0.331, 0.071, -0.469],
    [7.519, -0.051, 0.713, 0.079, -0.537, 0.162, 0.477, 0.158],
    [7.81, 0.006, 0.537, 0.638, -0.406, -0.206, 0.564, -0.091],
    [7.932, 0.04, 0.579, 0.759, -0.45, 0.145, 0.549, -0.221],
    [8.104, -0.041, 0.641, 0.271, -0.331, -0.264, 0.304, -0.302],
    [8.34, 0.011, 0.546, 0.544, -0.392, -0.331, 0.448, -0.287],
    [8.736, -0.015, 0.747, 0.236, -0.523, 0.174, 0.47, 0.136],
    [9.3, 0.005, 0.526, 0.719, -0.357, -0.305, 0.231, -0.43],
  ]),
}

// Inverse kinematics is done in the same frame used by the scarf solver.
// A compression on the hip leaves room for both fixed-length legs to bend.
function drawingAt(t: number, role: Player) {
  const hero = role === 'hero',
    sign = hero ? 1 : -1,
    scale = proportions[role].scale
  const feet = [footprint(t, role, 0), footprint(t, role, 1)]
  const x = (feet[0].x + feet[1].x) * 0.5
  const a = gestures[role](t)
  const p = samplePose(role, 'brace', 0.48)
  const first = hero ? 0 : arc(span(t, 2.694, 3.54))
  const second = hero ? 0 : arc(span(t, 5.808, 6.487))
  const rollOut = hero ? 0 : arc(span(t, 7.208, 7.932))
  const skip = hero ? 0 : arc(span(t, 7.932, 8.34))
  const off = hero ? 0 : smooth(t, 8.34, 8.709)
  p.lean = a[2]
  p.gaze =
    0.287 * p.lean +
    (hero ? 0.012 : 0.077) +
    (hero
      ? -0.183 * gate(t, 4.515, 4.631, 4.699, 4.841) + 0.163 * gate(t, 4.749, 4.902, 4.928, 5.284)
      : -0.177 * gate(t, 2.401, 2.684, 2.756, 2.978) -
        0.196 * gate(t, 5.483, 5.794, 5.901, 6.186) -
        0.238 * gate(t, 6.976, 7.154, 7.241, 7.427)) +
    (hero ? -0.603 * smooth(t, 9.017, 9.309) - 0.331 * gate(t, 0.427, 0.72, 0.879, 1.091) : 0)
  p.hip.set(a[0], a[1], 0)
  p.wind = 0.249 + 0.632 * (first + second + rollOut + skip + off)
  p.updraft = 0.41 * first + 0.317 * second
  for (const [i, l] of p.legs.entries()) {
    const side = i ? 1 : -1,
      f = feet[i]
    const rise =
      f.y / scale +
      first * (i ? 0.137 : 0.305) +
      second * (i ? 0.039 : 0.373) +
      rollOut * (i ? 0.432 : 0.029) +
      skip * (i ? 0.171 : 0.381) +
      off * (i ? 0.038 : 0.249)
    const ankle = l.ankle.set(
      (sign * (f.x - x)) / scale -
        side * (0.25 * first + 0.114 * second - 0.089 * rollOut + 0.153 * skip + 0.11 * off),
      0.064 + rise,
      side * sign * 0.157,
    )
    const pitch = -min(1.02, rise * 2.761)
    l.toe.set(
      ankle.x + 0.125 * cos(pitch),
      max(0.055, ankle.y - 0.009 + 0.125 * sin(pitch)),
      side * sign * 0.176,
    )
    // The inside foot turns towards the window on its last swing.
    if (i === 1 && hero) {
      const swivel = smooth(t, 8.35, 8.686) * 2.65
      l.toe.x = ankle.x + 0.125 * cos(pitch) * cos(swivel)
      l.toe.z += 0.125 * cos(pitch) * sin(swivel)
    }
    if (i === 1 && hero) {
      // The trailing heel rises around a pinned toe. The weight finishes
      // over the other foot, a few drawings later than the hand.
      const turn =
        0.608 * gate(t, 2.61, 2.744, 2.866, 3.051) +
        0.771 * gate(t, 5.776, 5.887, 5.946, 6.014) +
        0.821 * gate(t, 6.995, 7.248, 7.506, 7.953)
      ankle.y += 0.125 * sin(turn)
      ankle.x += 0.125 * (1 - cos(turn))
    }
    const span2 = (ankle.x - p.hip.x) ** 2 + 0.111 ** 2
    const high = ankle.y + Math.sqrt(max(0.002, 0.888 ** 2 - span2))
    const cushion = max(0, 0.068 - Math.abs(p.hip.y - high))
    p.hip.y = min(p.hip.y, high) - (cushion * cushion) / 0.272
  }
  for (const [i, l] of p.legs.entries()) {
    const side = (i ? 1 : -1) * sign
    l.socket.copy(p.hip).z = side * 0.046
    l.knee = joint(
      l.socket,
      l.ankle,
      l.socket
        .clone()
        .add(new Vector3(1, 0.053 + 0.31 * (l.ankle.y - 0.064), side * (0.292 + 0.337 * (1 - p.hip.y)))),
      0.45,
    )
    // On the deep duck, swivel the lower knee outwards around the
    // femur-to-heel axis without shortening either link or moving a foot.
    if (l.knee.y < 0.103) {
      const midpoint = l.socket.clone().lerp(l.ankle, 0.5)
      const normal = l.ankle.clone().sub(l.socket).normalize()
      const up = new Vector3(0, 1, 0).addScaledVector(normal, -normal.y).normalize()
      const lateral = up.clone().cross(normal)
      const radial = l.knee.clone().sub(midpoint)
      const d = (0.103 - midpoint.y) / up.y
      const w = Math.sqrt(max(0, radial.lengthSq() - d * d)) * Math.sign(radial.dot(lateral))
      l.knee.copy(midpoint).addScaledVector(up, d).addScaledVector(lateral, w)
    }
  }
  const axis = new Vector3(sin(p.lean), cos(p.lean), 0)
  p.shoulder.copy(p.hip).addScaledVector(axis, 0.446)
  p.neck.copy(p.shoulder).addScaledVector(axis, 0.052)
  p.head.copy(p.neck).add(new Vector3(0.038 + 0.267 * sin(p.gaze), 0.256 * cos(p.gaze), 0))
  p.knot.copy(p.neck).add(new Vector3(-0.121, 0.012, 0.057))
  for (const [i, arm] of p.arms.entries()) {
    const side = i ? 1 : -1
    arm.start.copy(p.shoulder).add(new Vector3(side * 0.024, side * 0.011, side * 0.086))
    const reach = new Vector3(a[3 + 2 * i], a[4 + 2 * i], side * 0.109)
    if (!hero && i === 1) reach.z += 0.226 * gate(t, 1.84, 2, 2.194, 2.367)
    aroundShoulder(reach)
    if (hero && i === 0) {
      // Carry the free arm through Red’s rebound. The last pass leads the
      // duck, leaving a clear wrist above the knee during the final gather.
      const transfer = (begin: number, end: number, at: number) => {
        const a = gestures.hero(begin),
          b = gestures.hero(end)
        carryArm(reach, a[3], a[4], b[3], b[4], at)
      }
      if (t >= 6.031 && t < 6.232) transfer(6.031, 6.232, smooth(t, 6.031, 6.232))
      if (t >= 6.232 && t < 6.445) transfer(6.232, 6.445, smooth(t, 6.232, 6.445))
      if (t >= 6.937 && t < 7.208) transfer(6.937, 7.208, smooth(t, 6.937, 7.208) ** 1.51)
    }
    inkArm(p, i, reach)
  }
  const blend = hero ? smooth(t, 0.019, 0.338) : smooth(t, 0.019, 0.849)
  const drawing =
    blend < 1
      ? bridge(
          hero
            ? samplePose(role, 'brace', span(t, -0.31, 1.46))
            : samplePose(role, 'leap', span(t, -0.318, 1.006), 0.337),
          p,
          blend,
        )
      : p
  return { x, drawing }
}
// Low points of the animated silhouette in the rotating actor frame.
// The copper lip ends at x=17. Beyond it no invisible floor follows Red.
function support(p: RigPose, angle: number) {
  const { scale, girth } = proportions.red
  const c = cos(angle),
    s = sin(angle)
  let low = Infinity,
    point = p.hip
  function tryNode(v: Vector3, r: number) {
    const here = scale * (v.y * c - v.x * s - r)
    if (here < low) {
      low = here
      point = v
    }
  }
  tryNode(p.hip, 0.094 * girth)
  tryNode(p.shoulder, 0.102 * girth)
  tryNode(p.head, 0.224)
  for (const l of p.legs) {
    tryNode(l.ankle, 0.064)
    tryNode(l.toe, 0.055)
    tryNode(l.knee, 0.071 * girth)
  }
  for (const a of p.arms) {
    tryNode(a.wrist, 0.058 * girth)
    tryNode(a.elbow, 0.061 * girth)
  }
  return { low, point }
}
function base(t: number, role: Player) {
  const { x, drawing } = drawingAt(t, role)
  const hero = role === 'hero'
  let fx = x,
    fy = 0,
    roll = 0
  const first = span(t, 2.694, 3.54),
    second = span(t, 5.808, 6.487)
  const a = span(t, 7.208, 7.932),
    b = span(t, 7.932, 8.34),
    c = max(0, t - 8.34)
  let clearance = 0
  if (!hero && t < 1.11) {
    const u = span(t, 0.079, 1.11)
    fx = tween(15.77, x, smooth(t, 0.08, 1.11))
    fy = 8.1 * (1 - u * u)
    roll = 0.443 * (1 - smooth(t, 0.039, 1.01))
  }
  if (!hero && t >= 2.694) {
    // Wind once around the centre of mass on the first rebound. The
    // second is a much flatter, feet-first skid. The final flight banks
    // into the near hand and off the rear sole, then clears the wood.
    const flip = (u: number) => 0.411 * u + 0.589 * smooth(u, 0.026, 0.964)
    roll =
      -2 * PI * flip(first) -
      0.613 * arc(second) -
      1.5 * PI * flip(a) -
      0.5 * PI * b -
      2.18 * c -
      2.66 * c * c
    clearance =
      1.289 * arc(first) +
      0.624 * arc(second) +
      1.377 * arc(a) +
      0.487 * arc(b) +
      c * (7.373 - 5.597 * c)
    // Give the rolling feet room on takeoff. Forward speed is highest
    // at departure, long before the rotating heels pass shoulder height.
    fx += 4.33 * first * (1 - first) ** 2 + 2.37 * second * (1 - second) ** 2
    if (t >= 7.208) fx += 2.069 * a + 1.91 * a * (1 - a) ** 3 + 0.285 * arc(a) + 1.071 * b + 8.779 * c
    const centre = drawing.hip
      .clone()
      .lerp(drawing.shoulder, 0.362)
      .multiplyScalar(proportions.red.scale)
    const ca = cos(roll),
      sa = sin(roll)
    fx += centre.x * (ca - 1) + centre.y * sa
    fy = clearance + centre.y * (1 - ca) + centre.x * sa
    if (c < 0.16) {
      // Rebase just the turn over the palm on its moving support. Merely
      // clamping the root to the table would drag it for three frames.
      const seat = -support(drawing, roll).low
      fy = max(seat, tween(fy, seat + clearance, gate(t, 7.774, 7.886, 7.965, 8.114)))
    }
  }
  const position: Vec3 = [
    fx,
    floor + fy,
    hero
      ? z
      : z -
        0.286 * (1 - smooth(t, 0.01, 1.049)) +
        0.333 * arc(first) +
        0.18 * arc(second) +
        0.363 * arc(a),
  ]
  return { position, roll, drawing, clearance, face: hero ? 1 : -1, scale: proportions[role].scale }
}
type Frame = ReturnType<typeof base>
function world(frame: Frame, v: Vector3) {
  const { face, scale, roll, position } = frame
  return new Vector3(
    position[0] + scale * (face * v.x * cos(roll) - v.y * sin(roll)),
    position[1] + scale * (face * v.x * sin(roll) + v.y * cos(roll)),
    position[2] + scale * v.z,
  )
}

// Body contacts are tangent to the recipient's actual tapered core. The
// hand endpoint, the edit marker, light, audio and image shock then share
// one world point. The high rush in slot 1 is deliberately a clean miss.
function contact(index: number, role: Player, arm: number, u: number) {
  const opponent = role === 'hero' ? 'red' : 'hero'
  const target = base(lastHits[index], opponent)
  const a = world(target, target.drawing.hip),
    b = world(target, target.drawing.shoulder)
  const normal = new Vector3(b.y - a.y, a.x - b.x, 0).normalize().multiplyScalar(target.face)
  const size = (r: Player) => proportions[r].girth * proportions[r].scale
  const point = a.lerp(b, u).addScaledVector(normal, (0.094 + 0.008 * u) * size(opponent))
  const wrist = point.clone().addScaledVector(normal, 0.058 * size(role))
  return { at: lastHits[index], index, role, arm, u, point, wrist }
}
export const homeTouches = [
  contact(2, 'hero', 1, 0.498),
  contact(4, 'red', 0, 0.779),
  contact(5, 'hero', 0, 0.667),
  contact(7, 'hero', 1, 0.554),
]
const loose: Vec3 = [14.937, floor, 2.733]
export const homePoints: Vec3[] = lastHits.map((t, i) => {
  const hit = homeTouches.find((v) => v.index === i)
  if (hit) return hit.point.toArray()
  if (i === 10) return loose
  const red = base(t, 'red')
  if (i === 1) return world(red, red.drawing.arms[1].wrist).toArray()
  const p = world(red, support(red.drawing, red.roll).point)
  return [p.x, floor, p.z]
})
function playAt(time: number, role: Player) {
  const t = freeze(time)
  const frame = base(t, role)
  const { drawing: p, position, scale, face, roll } = frame
  for (const event of homeTouches) {
    if (event.role !== role) continue
    const age = t - event.at
    const last = event.index === 7
    const arrive = last ? 0.149 : 0.166
    // The wrist that has just arrived follows through to its next key.
    // Blending it back towards the wind-up first made every fast release
    // read as a second, much smaller jab with no partner.
    const release =
      (last ? 7.698 : event.index === 2 ? 2.917 : event.index === 4 ? 4.969 : 6.031) - event.at
    if (age <= -arrive || age >= release) continue
    const goal = event.wrist.clone().sub(new Vector3(...position))
    const point = new Vector3(
      face * (cos(roll) * goal.x + sin(roll) * goal.y),
      cos(roll) * goal.y - sin(roll) * goal.x,
      goal.z,
    ).divideScalar(scale)
    const arm = p.arms[event.arm]
    const offset = arm.wrist.clone().sub(arm.start)
    if (age > 0) {
      const row = gestures[role](event.at + release)
      const j = 3 + 2 * event.arm
      aroundShoulder(offset.set(row[j], row[j + 1], event.arm ? 0.109 : -0.109))
    }
    followMark(
      offset,
      point.sub(arm.start),
      age,
      arrive,
      0.026,
      release,
      last ? 8.53 : role === 'red' ? 6.616 : 7.727,
      event.index === 5 ? 0.419 : event.index === 4 ? -0.211 : 0.165,
    )
    inkArm(p, event.arm, offset)
  }
  return frame
}

export function rivalPosition(time: number) {
  const { position, roll } = base(freeze(time), 'red')
  return { fx: position[0], fy: position[1] - floor, roll }
}
export function launchAt(time: number) {
  const p = base(freeze(time), 'red')
  const centre = world(p, p.drawing.hip.clone().lerp(p.drawing.shoulder, 0.362))
  return {
    x: p.position[0],
    y: p.position[1] - floor,
    angle: p.roll,
    centre: centre.x,
    clearance: p.clearance,
    action: 'fall' as const,
    phase: 0.68 * smooth(freeze(time), 7.208, 8.91),
  }
}

const redAir = [
  { centre: [0.578, 0, 0.22], start: 1.11, strength: 0.777 },
  { centre: [2.303, 1, 0.05], start: 2.694, strength: 1.04 },
  { centre: [1.671, 1, 0.05], start: 5.808, strength: 1.012 },
  { centre: [0.256, 0.91, 0.032], start: 7.208, strength: 1.41 },
] satisfies Key['gusts']
const heroAir = [
  { centre: [2.24, 0, 0.13], start: 1.074, strength: 0.924 },
  { centre: [1.22, 1, 0.04], start: 2.694, strength: 0.651 },
  { centre: [0.43, 0.97, 0.125], start: 4.633, strength: 0.757 },
  { centre: [1.19, 0.993, 0], start: 5.797, strength: 0.783 },
  { centre: [1.061, 1, 0.05], start: 7.208, strength: 1.296 },
] satisfies Key['gusts']

// The first 161 negative ticks are also used by the sky landing solver.
// Keep that exact history and add the tabletop drawings only after arrival.
export function homePose(time: number, role: Player) {
  const t = freeze(time)
  const hero = role === 'hero'
  const { drawing, position, roll, face } = playAt(time, role)
  const [x, y, depth] = position
  const pre = time <= 0
  const amplify = peak(t, 7.208, 0.447)
  const flick =
    gate(t, 2.64, 2.917, 3.54, 3.887) + gate(t, 5.75, 6.063, 6.33, 6.815) + smooth(t, 7.143, 7.482)
  const key: Key = hero
    ? {
        action:
          t < 0.74
            ? 'brace'
            : t < 2.148
              ? 'dodge'
              : t > 4.647 && t < 5.217
                ? 'skid'
                : t > 9
                  ? 'idle'
                  : 'snap',
        phase: t < 0.74 ? span(t, -0.31, 1.46) : span(t, 0.74, 9.816),
        clock: time,
        wind: 0.833 + 0.44 * peak(t, 3.733, 0.48) + 0.716 * amplify - 0.795 * smooth(t, 8.272, 9.079),
        drop: 0.81 * smooth(t, 8.47, 9.168),
        seed: 0.939,
        // Keep the upper streamer riding the return gust as Pip
        // answers. The shorter lower strip folds around the far wrist.
        fork:
          0.563 * gate(t, -0.85, -0.54, 1.48, 1.991) +
          0.346 * gate(t, 0.141, 0.437, 1.24, 1.676) +
          0.22 * gate(t, 1.111, 1.243, 1.451, 1.71),
        // A pocket of rising air runs under both hems as the hero slips
        // down. Let it collapse on the return instead of sweeping Pip.
        lift:
          0.346 * peak(t, 1.31, 0.453) +
          0.561 * peak(t, 4.72, 0.249) +
          0.427 * amplify +
          0.642 * gate(time, 1.5, 1.608, 1.746, 2.036) -
          0.312 * gate(time, 2.45, 2.768, 3.167, 3.493),
        power: amplify * 0.069,
        gusts: heroAir,
      }
    : {
        action: t < 1.006 ? 'leap' : t > 7.208 ? 'fall' : t > 2.694 ? 'rebound' : 'land',
        phase:
          t < 1.006
            ? span(t, -0.318, 1.006)
            : t > 7.208
              ? 0.68 * smooth(t, 7.208, 8.91)
              : span(t, 1.006, 7.208),
        root: [13.041 - x, y - floor, depth - (z - 0.286)],
        roll: -roll,
        reverse: flick,
        clock: time,
        seed: 1.652,
        wind: 1.087 + 0.516 * peak(t, 3.334, 0.523),
        power: 0.337 * (1 - smooth(t, 7.15, 7.33)),
        lift: 0.753 * peak(t, 1.159, 0.27) + 0.532 * peak(t, 5.81, 0.241) + 0.513 * peak(t, 7.24, 0.317),
        drop: 0.039 * smooth(t, 7.7, 8.3),
        gusts: redAir,
      }
  if (!pre) {
    key.drawing = drawing
    if (hero) key.root = [x - 9.619, 0, 0]
  }
  const wear = hero
    ? 0.231 + 0.439 * smooth(t, 4.615, 4.812)
    : 0.241 + 0.296 * smooth(t, 2.687, 2.738) + 0.431 * smooth(t, 5.791, 5.883)
  const flashAt = (i: number) => (time < lastHits[i] ? 0 : peak(time, lastHits[i] + 0.011, 0.018))
  const flash = hero ? 0.31 * flashAt(4) : 0.414 * max(flashAt(2), flashAt(5), flashAt(7))
  return { position, roll, face, turn: 0, scale: 1, wear, flash, key }
}
export const rivalTrack: Track = (time) => homePose(time, 'red').key
export const homeLead: Track = (time) => homePose(time, 'hero').key
const castOff = base(lastHits[7], 'red')
const socket = world(castOff, castOff.drawing.head)
const crownHits = [107 + lastHits[2], 107 + lastHits[5], 107 + lastHits[7]] as const
const headAngle = castOff.roll + 0.41 * castOff.drawing.gaze

const landingAngle = -4.987 * PI
const landingScale = 0.923
let landingTip: { x: number; y: number } | undefined

export function poseCrown(
  crown: ReturnType<typeof makeRelic>,
  head: Object3D,
  time: number,
  roll: number,
  z: number,
  offset = 0,
) {
  const u = span(time, 7.224, lastHits[10])
  const { body } = crown
  if (!u) {
    head.getWorldPosition(body.position)
    body.rotation.z = roll - head.rotation.z
  } else {
    // Momentum leaves the crown behind during the long frozen exposure.
    // Spin about the jewel and tip over onto the centre tongue of ink.
    // The band hangs in the air as the rotating knees pass beneath.
    // It catches up with the outward arc once the figure has cleared.
    const recoil = 0.89 * (1 - (1 - span(time, 7.224, 7.553)) ** 2) * (1 - smooth(time, 7.553, 8.352))
    if (!landingTip) {
      const impact = lastHits[10]
      crown.animate(impact, 0.279, crownWear(107 + impact, crownHits))
      landingTip = crown.lowestTip(landingAngle, landingScale)
    }
    body.position.set(
      tween(socket.x, loose[0] - landingTip.x, u) + offset - recoil,
      tween(socket.y, loose[1] - landingTip.y, u) + 1.616 * arc(u) - (offset ? floor : 0),
      z + 0.102 * u,
    )
    body.rotation.z = tween(headAngle, landingAngle, u)
  }
  body.scale.set(-1, 1, 1).multiplyScalar(tween(1, landingScale, u))
  body.visible = time < lastHits[10]
  crown.animate(time, 0.279, crownWear(107 + time, crownHits))
}

// No cuts between the three cues. First lift with the hero's gaze, then
// swing into profile, stay with the exchanges, open out on the brass lip
// and let the cat come back into frame as the crown touches wood.
const camera = lens([
  [0, 10.573, 0.738, 8.492, 8.873, 1.135, 2.317, 29.444, -2.14, 53],
  [0.355, 10.287, 0.769, 8.512, 8.922, 1.113, 2.372, 29.104, -1.774, 54],
  [0.769, 10.984, 1.469, 10.083, 10.358, 1.544, 2.508, 33.421, 0.617, 46],
  [0.988, 11.284, 1.734, 11.409, 10.991, 1.952, z, 35.134, 1.818, 35],
  [1.207, 11.472, 0.587, 11.228, 11.204, 1.141, z, 32.715, 1.328, 34],
  [1.553, 10.618, 0.734, 10.239, 10.555, 1.193, z, 30.612, -0.742, 44],
  [1.914, 9.716, 0.674, 9.281, 10.333, 1.103, z, 29.967, -2.652, 51],
  [2.474, 10.24, 1.23, 9.267, 10.605, 1.157, z, 29.229, -0.653, 56],
  [2.704, 10.625, 1.109, 9.039, 10.772, 1.146, z, 27.117, 0.931, 53],
  [2.95, 11.227, 0.987, 10.951, 11.094, 1.523, z, 31.983, 2.862, 41],
  [3.206, 11.743, 1.844, 11.634, 11.484, 1.742, z, 32.466, 3.522, 39],
  [3.573, 12.445, 0.543, 10.994, 12.192, 1.196, z, 30.718, 0.647, 33],
  [3.944, 12.117, 0.789, 10.771, 12.323, 1.082, z, 31.083, -0.392, 39],
  [4.402, 11.944, 0.931, 10.397, 11.943, 1.093, z, 28.963, 0, 48],
  [4.637, 11.85, 0.986, 9.99, 11.85, 1.165, z, 27.251, 0, 52],
  [5.126, 11.169, 0.554, 10.761, 11.169, 1.045, z, 30.631, 0, 43],
  [5.498, 11.294, 0.814, 10.236, 11.294, 1.141, z, 29.562, 0, 48],
  [5.817, 11.531, 0.936, 9.58, 11.531, 1.077, z, 27.632, 0, 49],
  [6.104, 11.979, 0.943, 10.62, 11.979, 1.273, z, 30.994, 0, 38],
  [6.518, 12.683, 1.044, 10.826, 12.683, 1.166, z, 30.512, 0, 34],
  [6.933, 12.577, 0.866, 9.65, 12.577, 1.099, z, 28.412, 0, 43],
  [7.221, 12.604, 0.93, 9.113, 12.628, 1.155, z, 27.317, 0.711, 43],
  [7.348, 12.699, 0.812, 9.373, 12.719, 1.28, z, 28.284, 0.965, 40],
  [7.678, 13.119, 1.726, 12.921, 13.178, 1.817, z, 32.119, -1.314, 31],
  [8.013, 13.312, 2.081, 14.125, 13.792, 1.643, z, 32.34, -2.671, 28],
  [8.415, 12.457, 2.27, 15.263, 14.771, 1.583, z, 33.603, -1.258, 32],
  [8.697, 11.861, 2.622, 16.172, 14.668, 1.487, z, 33.937, -0.582, 29],
  [9.017, 11.992, 2.797, 14.928, 12.322, 1.264, 2.351, 30.446, -0.14, 34],
  [9.279, 12.306, 2.752, 13.629, 10.365, 1.14, 2.105, 26.056, 0, 36],
  [9.516, 12.447, 2.723, 13.214, 10.063, 1.069, 1.954, 24.489, 0, 37],
  [9.861, 12.526, 2.701, 13.089, 10.018, 1.071, 1.897, 24.375, 0, 37],
])
export function homeCamera(time: number) {
  const c = camera(time)
  c.target[1] += 0.084 * gate(time, 6.925, 7.233, 7.409, 7.753)
  for (const [i, t] of lastHits.entries()) {
    const dt = time - t
    if (dt < 0 || dt > 0.42) continue
    const impact = [0.98, 0.092, 0.66, 0.54, 0.403, 0.67, 0.316, 1.02, 0.531, 0.668, 0.019][i]
    const q = impact * Math.exp(-dt * 10.4) * gate(dt, 0, 0.031, 0.253, 0.414)
    const sign = i === 4 || i === 0 ? -1 : 1
    c.target[0] += 0.11 * sign * q * cos(55 * dt)
    c.target[1] += 0.103 * q * sin(48 * dt)
    c.position[2] -= 0.173 * q
    c.roll += 1.367 * sign * q * cos(48 * dt)
  }
  return c
}

// Short scratch trails belong to the soles, and leave the table in a
// different direction to the ink fragments from the shattering crown.
function wood(d: Stage) {
  const marks = [0, 1].map((i) => {
    const f = footprint(4.637, 'hero', i),
      x = f.x + 0.069
    const depth = z + (i ? 0.157 : -0.157)
    const line = d.k.stroke(
      [
        [0, 0, 0],
        [-0.562, 0.003, 0.013],
        [-1.198, 0.001, -0.011],
      ],
      0.014,
      amber,
      2.4,
    )
    line.position.set(x, floor + 0.003, depth)
    const dust = fracture(d, x - 0.483, 0.027, depth, i ? 17151 : 9926, -1, 18)
    return (t: number) => {
      const u = skidFraction(t)
      line.visible = u > 0 && t < 5.373
      line.scale.set(u, 1 - smooth(t, 5.081, 5.374), 1)
      dust(t - 4.797, 0.42)
    }
  })
  const castOff = inkFan(d, socket, floor, 7.224, true)
  const land = inkFan(d, new Vector3(...loose), floor, lastHits[10], false)
  return (time: number) => {
    for (const f of marks) f(freeze(time))
    castOff(time)
    land(time)
  }
}
export function homeShots(d: Stage): Play {
  const { b, m, cast, tailor, k } = d
  const hero = cast('hero'),
    red = cast('red')
  const playHero = tailor(hero, homeLead, false, 11),
    playRed = tailor(red, rivalTrack, false, 11)
  const crown = makeRelic('black-crown')
  crown.mount()
  b.leads.add(crown.body)
  d.ends(crown.dispose)
  const safe = 8.032
  // Keep the full scatter, but choose the launches in the directed lens.
  // The first landing's rubble must leave room for the lead's last step.
  // On ejection the returning chips pass behind both faces.
  const scatter: Record<number, number> = {
    0: 160009,
    3: 7360,
    6: 7576,
    7: 254253,
    8: 6086,
    9: 1084,
    10: 1113,
  }
  const strikes = homePoints.map((point, i) => {
    const [x, y, depth] = point
    const size = [1.384, 0.778, 1.161, 0.858, 1.019, 1.236, 0.709, 2.391, 1.101, 1.537, 0.64][i]
    const dir = i < 2 || i === 4 || i === 10 ? -1 : 1
    const at = lastHits[i]
    if (i === 1) {
      // A streak of reflected light on the passing hand. No hit flash
      // or impact shake on the duck. Keep open space above the eyes.
      const path: Vec3[] = Array.from({ length: 15 }, (_, j) => {
        const red = base(at - 0.161 + j * 0.014, 'red')
        const end = world(red, red.drawing.arms[1].wrist)
        end.z -= 0.112
        return end.toArray()
      })
      const ribbon = k.stroke(path, 0.033, ruby, 2.517)
      const n = ribbon.geometry.index!.count / 6
      return (time: number) => {
        const age = time - at
        ribbon.visible = age > -0.161 && age < 0.128
        const begin = Math.floor(n * span(age, -0.063, 0.128))
        const end = Math.floor(n * span(age, -0.161, 0.035))
        ribbon.geometry.setDrawRange(6 * begin, 6 * (end - begin))
      }
    }
    const hit = homeTouches.find((h) => h.index === i)
    const brush =
      hit &&
      windTrace(
        d,
        (before) => {
          const f = playAt(at - before, hit.role)
          return world(f, f.drawing.arms[hit.arm].wrist)
        },
        hit.role === 'hero' ? amber : ruby,
        i === 7 ? 0.13 : 0.088,
      )
    // The last crown fragment is heard on the wood. A second burst of
    // red light here would pull the eye away from Pip.
    const spark = i === 10 ? undefined : accent(d, point, size, dir, i === 0 || i === 4 ? ruby : amber)
    const landing = y < 0.19
    const front =
      (landing && i !== 9 && i !== 10) || i === 7
        ? d.effect(x, 0.013, depth - 0.126, i === 0 ? ruby : amber)
        : undefined
    // The ink leaves the crown. The hard fragments come from the wood
    // under the pressure ring, not out of the actors at chest height.
    const woodZ = i === 7 ? depth - 0.403 : depth - 0.061
    const breakUp =
      (landing && i !== 10) || i === 7
        ? fracture(d, x, floor, woodZ, scatter[i], dir, landing && i !== 10 ? 62 : 42)
        : undefined
    const crack =
      (landing || i === 7) && i !== 10
        ? splitSurface(d, x, 0.012, i === 7 ? woodZ : depth, i === 9 ? 0.835 : 1.511, 431 + i)
        : undefined
    return (t: number) => {
      const age = t - at
      brush?.(age)
      spark?.(age, size)
      front?.(age, i === 7 ? 1.13 : 0.621)
      breakUp?.(age, i === 9 ? 1.24 : 0.777)
      crack?.(age)
    }
  })
  const splinters = wood(d)
  const dust = Array.from({ length: 83 }, (_, j) =>
    k.bead(0, 0, 0, 0.006 + 0.011 * (j % 3) * 0.517, 0xffaa44, 2.1),
  )
  const motes = dust.map((point) => point.scale.x)
  const jet = Array.from({ length: 17 }, (_, j) => {
    const y = 0.141 * cos(j * 2.381),
      offset = (j / 16 - 0.42) * 1.018
    const glow = k.stroke(
      [
        [0, 0, 0],
        [0.938, y, 0.023],
        [2.312, 0.317 + 0.73 * offset, 0.021],
        [3.109, 0.35 + offset, 0.12],
        [3.875, 0.011 + 0.447 * offset, 0.091],
      ],
      0.008 + (0.017 * (j % 4)) / 3,
      j % 4 ? 0xffaf3d : 0xffffff,
      3.98,
    )
    return { glow, y, offset }
  })
  return (_time, _u, seconds) => {
    const time = seconds - d.seconds,
      t = freeze(time)
    m.windowAt(time, 0, [safe, 0.027, 1.378])
    m.pane.pose(time, 0, homePaw(time))
    m.tower.rotation.z = -1.42 + 0.154 * peak(t, 1.197, 0.192) + 0.123 * peak(t, 7.451, 0.217)
    m.cab(1, 9.061, 0.791, -3.69, -0.458, 0.33)
    m.cab(
      2,
      15.411,
      0.211 + 0.691 * arc(span(t, 7.677, 8.669)),
      -5.431,
      0.071 + 2.953 * smooth(t, 7.84, 8.985),
      -1.11,
    )
    const a = homePose(time, 'hero'),
      r = homePose(time, 'red')
    playHero(time, ...a.position, { ...a, floor })
    playRed(time, ...r.position, { ...r, floor: t < 8.34 ? floor : undefined })
    poseCrown(crown, red.sockets.head, time, r.roll, z)
    splinters(time)
    strikes.forEach((f) => f(time))
    jet.forEach(({ glow, y, offset }, j) => {
      const q = span(t, 7.209 + j * 0.015, 8.92 + j * 0.012)
      glow.visible = q > 0 && q < 1
      glow.scale.set(
        (0.123 + 1.343 * smooth(q, 0.001, 0.476)) * (1 - smooth(q, 0.746, 1)),
        0.27 + 0.94 * wave(q),
        1,
      )
      glow.position.set(
        homePoints[7][0] + 0.443 * q + 3.517 * smooth(q, 0.49, 1),
        homePoints[7][1] + 0.471 * y + 0.452 * offset * q,
        z - 0.49 - 0.003 * j,
      )
    })
    for (const [j, g] of dust.entries()) {
      const exhale = smooth(time, 8.62, 9.386)
      const glint = 0.36 + 0.26 * (1 + sin(3.419 * time + j * 2.441))
      g.scale.setScalar(motes[j] * (1 - exhale * (j % 4 === 1 ? 1 - glint : 0.779)))
      g.position.y = 0.024 + ((j * 0.317 + time * (0.113 + 0.014 * (j % 11))) % 3.789)
      g.position.x = 12 + 6.719 * cos(j * 2.399) + 0.273 * sin(1.412 * time + j)
      g.position.z = -0.322 - 1.719 * sin(j * 0.594)
    }
    frameWith(d, homeCamera(time))
  }
}
