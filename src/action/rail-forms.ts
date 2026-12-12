import { Vector3 } from 'three'
import { samplePose, type RigPose, type Role } from '../battle/cast-motion'
import { bridge, drawing, gate, joint, motion, spline } from './motion'
import { smooth, span } from './stage'
import type { Key } from '../silk/patterns'

// The rail exchange uses world marks for a foot in contact, and wrist
// offsets from the moving shoulder. Keep those clocks separate. The hips
// should already be travelling while a foot is still carrying the weight.
type Step = [time: number, x: number, z: number, height?: number, yaw?: number, pitch?: number]
type Pencil = [
  time: number,
  x: number,
  y: number,
  lean: number,
  gaze: number,
  leftX: number,
  leftY: number,
  leftZ: number,
  rightX: number,
  rightY: number,
  rightZ: number,
]
type Foot = (t: number) => number[]
type Movement = (t: number) => number[]
const { sin, cos, PI } = Math
const boot = (...rows: Step[]) =>
  spline(rows.map(([t, x, z, h = 0, yaw = 0, pitch = 0]) => [t, x, z, h, yaw, pitch]))
const pencil = (...rows: Pencil[]) => spline(rows)
const floor = 0.064

export function inkArm(p: RigPose, i: number, dx: number, dy: number, dz: number) {
  const arm = p.arms[i],
    sign = i ? 1 : -1
  arm.start.copy(p.shoulder).add(new Vector3(sign * 0.023, sign * 0.011, sign * 0.088))
  const offset = new Vector3(dx, dy, dz)
  if (offset.lengthSq() > 0.653 ** 2) offset.setLength(0.653)
  arm.wrist.copy(arm.start).add(offset)
  const pole = arm.start.clone().add(new Vector3(dy - 0.104, -dx - 0.149, sign * 0.37))
  arm.elbow = joint(arm.start, arm.wrist, pole, 0.331)
}

function spine(p: RigPose, lean: number, gaze: number) {
  p.lean = lean
  p.gaze = gaze
  p.shoulder.copy(p.hip).add(new Vector3(0.446 * sin(lean), 0.446 * cos(lean), 0))
  p.neck.copy(p.shoulder).add(new Vector3(0.052 * sin(lean), 0.052 * cos(lean), 0))
  p.head.copy(p.neck).add(new Vector3(0.038 + 0.267 * sin(gaze), 0.256 * cos(gaze), 0))
  p.knot.copy(p.neck).add(new Vector3(-0.121, 0.012, 0.057))
}

function swingArm(p: RigPose, i: number, goal: Vector3, w: number) {
  if (w <= 0) return
  const arm = p.arms[i],
    old = arm.elbow.clone()
  const origin = arm.start.clone()
  const a = arm.wrist.clone().sub(origin).lerp(goal, w)
  inkArm(p, i, a.x, a.y, a.z)
  const delta = origin.sub(arm.start)
  arm.start.addScaledVector(delta, 1 - w)
  arm.wrist.addScaledVector(delta, 1 - w)
  arm.elbow = joint(arm.start, arm.wrist, old.lerp(arm.elbow, w), 0.331)
}

function draw(
  t: number,
  x: number,
  z: number,
  yaw: number,
  gesture: Movement,
  l: Foot,
  r: Foot,
  role: Role = 'hero',
  facing = 1,
) {
  const [hipX, height, lean, gaze, lx, ly, lz, rx, ry, rz] = gesture(t)
  const p = samplePose(role, 'idle', 0)
  const size = role === 'white' ? 0.984 : 1
  const c = cos(yaw),
    s = sin(yaw)
  p.hip.set(hipX, height, 0)
  for (const [i, get] of [l, r].entries()) {
    const [wx, wz, lift, angle, tilt] = get(t)
    const dx = (wx - x) / size,
      dz = (wz - z) / size
    const leg = p.legs[i],
      yawDiff = angle - yaw
    leg.ankle.set((dx * c - dz * s) * facing, floor + lift, dx * s + dz * c)
    leg.toe
      .copy(leg.ankle)
      .add(
        new Vector3(
          0.125 * cos(tilt) * cos(yawDiff),
          0.125 * sin(tilt) - 0.009,
          -0.125 * cos(tilt) * sin(yawDiff),
        ),
      )
    leg.toe.y = Math.max(0.055, leg.toe.y)
    // Soften the last few centimetres of extension. The drawn pole
    // remains on the same side of the leg even at maximum reach.
    const d2 = (hipX - leg.ankle.x) ** 2 + ((i ? 1 : -1) * 0.046 - leg.ankle.z) ** 2
    const high = leg.ankle.y + Math.sqrt(Math.max(0.003, 0.889 ** 2 - d2))
    const gap = Math.max(0, 0.044 - Math.abs(p.hip.y - high))
    p.hip.y = Math.min(p.hip.y, high) - (gap * gap) / 0.176
  }
  for (const [i, leg] of p.legs.entries()) {
    const side = i ? 1 : -1
    leg.socket.set(hipX, p.hip.y, 0.046 * side)
    const a = leg.ankle
    const pole = leg.socket.clone().add(new Vector3(leg.socket.y - a.y, a.x - hipX, side * 0.138))
    leg.knee = joint(leg.socket, a, pole, 0.45)
  }
  spine(p, lean, gaze)
  inkArm(p, 0, lx, ly, lz)
  inkArm(p, 1, rx, ry, rz)
  return p
}

function sketch(key: Key, pose: RigPose, weight: number, role: Role = 'hero'): Key {
  if (weight <= 0) return key
  return { ...key, drawing: weight >= 1 ? pose : bridge(drawing(key, role), pose, weight) }
}

// The next four steps carry the exact two foot marks out of the train
// study. The forward foot catches the last tile while its partner swivels.
const walkLeft = boot(
  [15, 15.962, 8.181, 0, (11 * PI) / 180],
  [15.18, 15.962, 8.181, 0, (11 * PI) / 180],
  [15.398, 16.529, 8.174, 0.154, -0.341, -0.302],
  [15.58, 17.141, 8.587, 0, -0.854],
  [16.002, 17.141, 8.587, 0, -0.854],
  [16.18, 17.394, 9.21, 0.143, -1.074, -0.218],
  [16.37, 17.534, 9.742, 0, -0.849],
  [16.8, 17.534, 9.742, 0, -0.849],
  [16.985, 17.629, 10.072, 0.162, -0.688, -0.24],
  [17.177, 17.778, 10.272, 0, -0.062],
  [19.859, 17.778, 10.272, 0, -0.062],
  [20.052, 17.828, 10.273, 0.055, -0.051, 0.15],
  [20.225, 17.876, 10.273],
  [20.565, 17.876, 10.273],
  [20.723, 17.276, 10.693, 0.234, -1.77, -0.514],
  [20.883, 16.276, 10.779, 0.193, -2.678, -0.389],
  [21.03, 15.48, 10.598, 0, -PI],
)
const walkRight = boot(
  [15, 16.285, 8.388, 0.099, -0.059, -0.046],
  [15.15, 16.571, 8.388, 0, -0.149],
  [15.608, 16.571, 8.388, 0, -0.149],
  [15.79, 16.904, 8.833, 0.138, -0.79, -0.245],
  [15.985, 17.157, 9.319, 0, -1.017],
  [16.4, 17.157, 9.319, 0, -1.017],
  [16.57, 17.168, 10.033, 0.156, -0.868, -0.297],
  [16.77, 17.232, 10.429, 0, -0.19],
  [17.36, 17.232, 10.429, 0, -0.19],
  [17.566, 17.141, 10.497, 0.106, -0.069, -0.188],
  [17.772, 17.118, 10.593],
  [20.547, 17.118, 10.593],
  [20.697, 17.118, 10.593, 0, -0.571],
  [20.835, 16.925, 10.262, 0.193, -1.941, -0.422],
  [21.035, 16.292, 10.349, 0.459, -PI, -0.811],
)
const watch = pencil(
  [15, 0, 0.871, 0.123, 0.039, 0.127, -0.556, -0.188, 0.044, -0.562, 0.191],
  // The left arm comes through with the right shoe. Carry the shoulder
  // turn a fraction past each heel plant, shortening it as the walk ends.
  [15.19, 0, 0.866, 0.128, 0.004, 0.364, -0.46, -0.167, -0.27, -0.526, 0.159],
  [15.613, 0, 0.837, 0.143, 0.112, -0.246, -0.521, -0.175, 0.335, -0.464, 0.188],
  [16.008, 0, 0.856, 0.196, 0.134, 0.328, -0.465, -0.181, -0.211, -0.54, 0.171],
  [16.392, 0, 0.855, 0.168, 0.042, -0.219, -0.531, -0.171, 0.304, -0.487, 0.201],
  [16.794, 0, 0.831, 0.126, 0.024, 0.217, -0.525, -0.203, -0.169, -0.554, 0.175],
  [16.936, 0.009, 0.823, 0.034, -0.094, 0.061, -0.561, -0.211, 0.011, -0.565, 0.184],
  [17.32, -0.022, 0.88, 0.063, -0.012, -0.249, -0.557, -0.132, 0.29, -0.473, 0.151],
  [18.571, -0.039, 0.871, 0.018, -0.255, -0.331, -0.533, -0.14, 0.271, -0.476, 0.153],
  [19.317, -0.02, 0.852, 0.155, 0.095, -0.287, -0.502, -0.173, 0.327, -0.36, 0.162],
  [19.931, 0.035, 0.812, 0.157, 0.128, -0.269, -0.408, -0.228, 0.439, -0.171, 0.144],
  [20.213, -0.021, 0.739, 0.084, 0.183, -0.353, -0.411, -0.155, 0.347, -0.039, 0.088],
  [20.374, -0.098, 0.657, 0.027, -0.03, -0.378, -0.288, -0.221, 0.356, 0.06, 0.129],
  [20.51, 0.121, 0.716, 0.327, 0.137, -0.506, -0.266, -0.116, 0.417, 0.171, 0.087],
  [20.584, 0.083, 0.614, 0.251, 0.238, -0.544, -0.259, -0.106, 0.392, 0.134, 0.128],
  [20.738, -0.077, 0.525, 0.226, 0.386, -0.461, -0.338, -0.196, 0.366, -0.164, 0.357],
  [20.923, 0.063, 0.758, 0.721, 0.124, -0.414, -0.231, -0.184, 0.473, -0.137, 0.121],
  [21.049, 0.011, 0.833, 0.417, 0.093, -0.353, -0.226, -0.168, 0.439, -0.064, 0.153],
)
export function arrive(t: number, x: number, z: number, turn: number, initial: () => RigPose, key: Key) {
  const p = draw(t, x, z, turn, watch, walkLeft, walkRight)
  const v = gate(t, 20.127, 20.413, 20.75, 21.02)
  p.wind = 0.435 * v
  p.recoil = 0.62 * gate(t, 20.428, 20.51, 20.556, 20.719)
  const pose = t < 15.15 ? bridge(initial(), p, smooth(t, 15, 15.15)) : p
  return sketch(key, pose, 1 - smooth(t, 20.858, 21.029))
}

// The far shoe becomes the pivot in the low pass. The near shoe takes
// the weight at the turn and stays put all the way through the kick.
export const platformKick = 24.066
const front = boot(
  [22.25, 5.401, 10.631, 0.374, -PI, -0.69],
  [22.433, 3.686, 10.628, 0.259, -PI, 0.024],
  [22.644, 2.906, 10.625, 0, -PI],
  [22.942, 2.906, 10.625, 0, -PI],
  [23.098, 2.906, 10.625, 0, -1.92],
  [23.191, 3.029, 10.383, 0.207, -0.763, -0.693],
  [23.348, 3.461, 10.437],
  [23.795, 3.461, 10.437],
  [23.921, 3.649, 10.474, 0.424, 0, -1.076],
  [23.987, 3.774, 10.502, 0.661, 0, -0.673],
  [platformKick, 4.296, 10.553, 0.939, 0, 0],
  [24.147, 3.934, 10.542, 0.776, 0, -0.489],
  [24.26, 3.412, 10.454, 0.323, 0, -0.876],
  [24.372, 3.041, 10.411],
  [24.66, 3.041, 10.411],
  [24.786, 3.48, 10.423, 0.267, 0, -0.156],
  [24.893, 3.907, 10.442],
  [25.37, 3.907, 10.442],
  [25.588, 4.113, 10.432, 0.421, 0, -0.81],
)
const rear = boot(
  [22.251, 4.283, 10.363, 0.062, -PI, 0.138],
  [22.295, 4.283, 10.363, 0, -PI],
  [22.423, 4.283, 10.363, 0, -PI],
  [22.615, 3.928, 10.355, 0.251, -PI, -1.093],
  [22.828, 3.754, 10.351, 0.068, -PI, -0.57],
  [22.984, 3.488, 10.415, 0.186, -2.62, -0.818],
  [23.095, 3.24, 10.718, 0, -0.624],
  [23.237, 3.24, 10.718],
  [24.122, 3.24, 10.718],
  [24.251, 2.79, 10.731, 0.213, 0, -0.656],
  [24.436, 2.203, 10.758],
  [24.667, 2.203, 10.758],
  [24.786, 2.308, 10.769, 0.075, 0, -0.634],
  [24.95, 2.788, 10.773, 0.164, 0, -0.988],
  [25.02, 2.971, 10.783, 0.128, 0, -0.641],
  [25.184, 2.932, 10.797, 0.328, 0, -1.174],
  [25.434, 3.442, 10.765, 0.272, 0, -0.899],
  [25.54, 4.134, 10.706],
  [25.674, 4.134, 10.706],
)
const exchange = pencil(
  [22.252, 0, 0.811, 0.402, 0.157, 0.444, 0.12, -0.171, -0.377, -0.268, 0.158],
  [22.413, 0.094, 0.582, 0.701, 0.119, 0.192, -0.102, -0.326, -0.474, -0.152, 0.221],
  [22.544, 0.047, 0.527, 1.049, 0.293, -0.128, -0.388, -0.298, -0.432, -0.049, 0.274],
  [22.675, 0.021, 0.528, 0.57, -0.042, -0.372, -0.245, -0.199, 0.166, -0.191, 0.247],
  [22.786, 0.198, 0.56, 0.854, 0.164, -0.482, -0.262, -0.109, 0.546, 0.111, 0.023],
  [22.864, 0.174, 0.623, 0.964, 0.21, -0.57, -0.223, -0.168, 0.583, 0.186, 0.157],
  [23.029, 0.013, 0.602, 0.536, -0.275, -0.39, -0.204, -0.194, 0.462, 0.153, 0.286],
  [23.166, 0.021, 0.487, 0.497, -0.248, -0.422, -0.327, -0.231, 0.432, 0.221, 0.199],
  [23.281, 0.049, 0.731, 0.272, -0.321, -0.386, -0.32, -0.164, 0.387, 0.391, 0.126],
  [23.422, -0.023, 0.702, 0.167, 0.031, -0.331, -0.317, -0.156, 0.417, 0.258, 0.117],
  [23.566, -0.036, 0.671, 0.236, 0.21, 0.091, -0.246, -0.183, 0.351, 0.038, 0.206],
  // Wind the near arm back as the far hand changes partners. Open the
  // silhouette on both sides of the chest while the knee rises.
  [23.681, 0.053, 0.648, 0.355, 0.164, 0.318, 0.029, -0.137, -0.104, -0.079, 0.378],
  [23.787, 0.091, 0.662, 0.524, 0.179, 0.371, 0.159, -0.103, -0.506, -0.205, 0.197],
  [23.913, 0.043, 0.746, 0.207, -0.108, 0.337, 0.019, -0.142, -0.481, -0.311, 0.159],
  [23.987, 0.131, 0.806, -0.181, 0.044, 0.428, -0.118, -0.138, -0.447, -0.339, 0.123],
  [platformKick, 0.146, 0.847, -0.526, 0.17, 0.508, 0.055, -0.166, -0.421, -0.351, 0.145],
  [24.131, 0.134, 0.839, -0.407, 0.121, 0.401, 0.096, -0.176, -0.537, -0.272, 0.146],
  [24.252, 0.007, 0.739, -0.127, -0.256, -0.171, -0.17, -0.383, -0.419, -0.274, 0.263],
  [24.337, -0.06, 0.711, 0.024, -0.293, -0.474, 0.182, -0.212, 0.105, -0.051, 0.382],
  [24.419, -0.091, 0.687, 0.112, -0.212, -0.448, 0.456, -0.053, 0.527, -0.072, 0.186],
  [24.562, -0.128, 0.553, 0.168, -0.091, -0.526, 0.098, -0.156, 0.496, -0.145, 0.22],
  [24.719, -0.073, 0.63, 0.039, 0.127, -0.451, -0.286, -0.177, 0.373, 0.027, 0.169],
  [24.849, -0.067, 0.703, -0.04, 0.179, -0.298, -0.397, -0.207, 0.402, 0.163, 0.137],
  [24.917, 0.006, 0.681, 0.237, 0.189, -0.384, -0.377, -0.124, 0.283, -0.044, 0.166],
  [25.02, 0.174, 0.597, 0.811, 0.128, -0.541, 0.151, -0.164, 0.532, 0.048, 0.066],
  [25.122, 0.234, 0.569, 1.061, 0.201, -0.49, 0.182, -0.22, 0.562, 0.081, 0.11],
  [25.274, 0.101, 0.609, 0.741, 0.009, -0.353, -0.231, -0.184, 0.436, -0.134, 0.171],
  [25.412, -0.061, 0.513, 0.581, -0.051, -0.521, -0.071, -0.183, 0.394, -0.327, 0.149],
  [25.63, 0.023, 0.738, 0.653, 0.223, -0.53, 0.042, -0.168, 0.494, 0.104, 0.176],
)

export function counter(t: number, x: number, z: number, turn: number, key: Key) {
  const p = draw(t, x, z, turn, exchange, front, rear)
  // Lead the high catch with the far elbow. The pole rolls through depth
  // so the wrist can pass above the scarf without folding across the face.
  const reach = gate(t, 24.013, 24.231, 24.508, 24.737)
  if (reach) {
    const l = p.arms[0]
    const { x, y } = l.wrist
      .clone()
      .sub(l.start)
      .multiplyScalar(1 - 2 * reach)
    // As the wrist travels through depth, guide the elbow down and
    // out. A pole parallel to the forearm flips the silhouette in one sample.
    const tuck = gate(t, 24.067, 24.134, 24.234, 24.313)
    const pole = new Vector3(y - 0.104, -x - 0.149, -0.37 + 0.233 * reach)
      .lerp(new Vector3(-0.044, -0.416, 0.013), tuck)
      .add(l.start)
    l.elbow = joint(l.start, l.wrist, pole, 0.331)
  }
  // Keep the returning elbow on a low arc as the hand rolls through the foreground.
  const roll = gate(t, 23.51, 23.62, 23.691, 23.763) + gate(t, 24.18, 24.33, 24.355, 24.477)
  if (roll > 0) {
    const n = p.arms[1]
    const { x, y } = n.wrist.clone().sub(n.start)
    const pole = new Vector3(y - 0.104, -x - 0.149, 0.37)
      .lerp(new Vector3(-0.381, t < 24 ? 0.135 : -0.173, 0.043), roll)
      .add(n.start)
    n.elbow = joint(n.start, n.wrist, pole, 0.331)
  }
  const drive = gate(t, 22.657, 22.79, 22.876, 23.149) + gate(t, 24.859, 25.015, 25.092, 25.319)
  const rise = gate(t, 23.842, 24.03, 24.155, 24.389)
  p.wind = 0.496 + 0.49 * drive + 0.369 * rise
  p.recoil = 0.51 * drive + 0.358 * rise - 0.427 * gate(t, 24.693, 24.834, 24.93, 24.991)
  p.updraft = 0.293 * gate(t, 22.938, 23.16, 23.229, 23.44)
  return sketch(key, p, gate(t, 22.226, 22.384, 25.424, 25.635))
}

// A loaded run is different from the empty-handed cycle. Preserve the
// opposing shoulder rhythm but swing the forearms outside the torso.
export function carry(key: Key, t: number, phase: number, weight: number, stairs = 0): Key {
  if (weight <= 0) return key
  const p = drawing(key)
  const cycle = 2 * PI * phase
  const lift = 0.118 * sin(cycle + 0.423)
  const fore = 0.444 - 0.117 * cos(cycle + 0.242)
  const back = -0.468 + 0.096 * cos(cycle + 0.417)
  const go = stairs * 0.071
  const kick = gate(t, 25.511, 25.644, 26.093, 26.237)
  const dip = gate(t, 29.227, 29.484, 29.814, 29.961)
  const sweep = gate(t, 29.302, 29.572, 29.713, 29.897)
  const dipHand = gate(t, 29.733, 29.843, 29.881, 29.966)
  const extend = gate(t, 29.554, 29.658, 29.688, 29.782)
  const targets = [
    new Vector3(back, -0.174 + lift + 0.499 * kick, -0.178),
    new Vector3(
      fore - 0.463 * dip + 0.343 * extend,
      -0.063 - lift + go + 0.084 * kick - 0.371 * dip - 0.177 * dipHand + 0.064 * extend,
      0.167 + 0.053 * dip - 0.497 * sweep,
    ),
  ]
  for (const [i, a] of targets.entries()) swingArm(p, i, a, weight)
  return { ...key, drawing: p }
}

// The first scout extends early, the second is still pursuing at the
// instant the hero ducks. Neither actor resets to neutral on contact.
const westFront = boot(
  [22.229, 1.012, 10.289],
  [22.408, 1.659, 10.289, 0.264, 0, -0.851],
  [22.568, 2.453, 10.289],
  [22.849, 2.453, 10.289],
)
const westRear = boot(
  [22.22, 0.203, 10.577, 0.14, 0, -0.754],
  [22.415, 1.039, 10.577],
  [22.527, 1.039, 10.577],
  [22.638, 1.224, 10.577, 0.174, 0, -0.821],
  [22.786, 1.752, 10.598],
  [22.899, 1.752, 10.598],
)
const west = pencil(
  [22.192, 0, 0.79, 0.409, 0.04, -0.379, -0.231, -0.131, 0.334, -0.15, 0.184],
  [22.368, 0.03, 0.704, 0.313, 0.051, -0.362, -0.313, -0.154, 0.505, -0.042, 0.096],
  [22.524, 0.134, 0.693, 0.615, 0.026, -0.528, -0.156, -0.124, 0.469, 0.389, 0.193],
  [22.673, 0.034, 0.743, 0.207, 0.19, -0.462, -0.237, -0.187, 0.56, 0.317, 0.143],
  [22.786, -0.031, 0.794, 0.28, 0.18, -0.413, -0.298, -0.177, 0.512, 0.357, 0.161],
)
const eastFront = boot(
  [20.036, 20.724, 10.295, 0.134, 0, -0.645],
  [20.229, 19.303, 10.295, 0.226, 0, -0.137],
  [20.394, 18.475, 10.295],
  [20.664, 18.475, 10.295],
  [20.819, 18.435, 10.296, 0.163, 0, -0.549],
  [20.995, 18.113, 10.294],
  [23.098, 4.323, 10.281],
  [23.323, 4.323, 10.281],
  [23.52, 4.23, 10.329, 0.171, 0, -0.592],
  [23.695, 4.047, 10.434],
  [24.065, 4.047, 10.434],
  [24.172, 4.58, 10.439, 0.222, 0, -0.256],
  [24.312, 5.21, 10.442, 0.367, 0, -0.743],
  [24.464, 5.252, 10.437],
  [24.58, 5.252, 10.437],
  [24.746, 4.738, 10.434, 0.256, 0, -0.565],
  [24.937, 4.192, 10.396],
  [25.02, 4.192, 10.396],
)
const eastRear = boot(
  [20.049, 20.321, 10.592],
  [20.197, 20.321, 10.592],
  [20.381, 19.828, 10.592, 0.211, 0, -0.693],
  [20.51, 19.417, 10.592],
  [20.81, 19.417, 10.592],
  [20.982, 18.706, 10.592, 0.391, 0, -0.902],
  [23.084, 5.051, 10.672],
  [23.511, 5.051, 10.672],
  [23.787, 5.06, 10.677],
  [24.115, 5.06, 10.677],
  [24.258, 5.655, 10.677, 0.279, 0, -1.057],
  [24.433, 5.966, 10.677],
  [24.653, 5.966, 10.677],
  [24.851, 5.389, 10.677, 0.164, 0, -0.735],
  [25.02, 4.902, 10.706],
)
const east = pencil(
  [20.016, 0, 0.756, 0.438, 0.116, 0.135, -0.159, -0.146, -0.375, -0.246, 0.185],
  [20.231, 0.013, 0.696, 0.347, 0.188, 0.43, 0.115, -0.163, -0.391, -0.264, 0.167],
  [20.376, 0.051, 0.572, 0.531, 0.074, 0.449, 0.126, -0.057, -0.439, -0.272, 0.197],
  [20.51, 0.107, 0.679, 0.507, 0.169, 0.52, 0.233, -0.034, -0.547, -0.133, 0.147],
  [20.644, 0.162, 0.584, 0.656, 0.137, 0.571, 0.091, -0.039, -0.48, -0.205, 0.186],
  [20.79, -0.063, 0.685, 0.244, 0.193, 0.374, -0.202, -0.224, -0.413, -0.299, 0.133],
  [21.079, 0.012, 0.787, 0.516, 0.193, -0.273, -0.215, -0.152, 0.34, -0.181, 0.194],
  [23.083, 0.081, 0.692, 0.542, 0.179, -0.407, -0.196, -0.136, 0.381, -0.154, 0.154],
  [23.36, -0.012, 0.616, 0.22, 0.186, -0.504, -0.183, -0.143, 0.447, 0.041, 0.187],
  [23.581, -0.182, 0.548, 0.027, 0.039, -0.518, -0.079, -0.181, 0.223, -0.182, 0.215],
  [23.787, 0.134, 0.689, 0.47, 0.151, -0.53, 0.174, -0.113, 0.371, 0.142, 0.094],
  [23.951, 0.182, 0.641, 0.66, 0.242, -0.477, 0.123, -0.156, 0.247, -0.226, 0.143],
  [24.008, 0.057, 0.744, 0.294, 0.181, -0.357, -0.163, -0.188, 0.415, 0.187, 0.219],
  [platformKick, -0.035, 0.804, 0.282, 0.242, -0.407, -0.258, -0.152, 0.356, 0.049, 0.179],
  [24.16, -0.133, 0.817, 0.032, -0.261, -0.541, 0.216, -0.136, 0.47, -0.177, 0.143],
  [24.324, -0.022, 0.941, -0.195, -0.258, -0.55, 0.243, -0.153, 0.372, -0.374, 0.147],
  [24.447, 0.066, 0.519, 0.41, 0.359, -0.432, -0.299, -0.139, 0.381, -0.404, 0.186],
  [24.591, -0.028, 0.667, 0.407, 0.162, -0.314, -0.327, -0.166, 0.344, 0.043, 0.185],
  [24.831, 0.09, 0.686, 0.479, 0.178, -0.462, -0.103, -0.129, 0.473, -0.112, 0.149],
  [24.939, 0.077, 0.736, 0.261, 0.146, -0.469, -0.138, -0.178, 0.366, 0.083, 0.164],
  [25.02, -0.031, 0.794, 0.195, 0.021, -0.443, -0.304, -0.178, 0.143, -0.278, 0.178],
)

export function scout(t: number, x: number, z: number, side: number, key: Key): Key {
  const first = side > 0
  const w = first
    ? gate(t, 20.016, 20.214, 20.806, 21.038) + smooth(t, 22.968, 23.203)
    : smooth(t, 22.206, 22.429)
  const loaded = gate(t, 18.126, 18.635, first ? 22.979 : 22.261, first ? 23.199 : 22.428)
  if (loaded > 0) {
    const f = drawing(key, 'white')
    const a = first ? 0 : 1,
      swing = sin(2 * PI * key.phase)
    const weight = loaded * (first ? 1 - gate(t, 19.991, 20.18, 20.822, 21.027) : 1)
    const desired = first
      ? new Vector3(-0.442 + 0.067 * swing, -0.25 + 0.123 * swing, -0.187)
      : new Vector3(0.431 - 0.082 * swing, -0.067 - 0.119 * swing, 0.139)
    swingArm(f, a, desired, weight)
    key = { ...key, drawing: f }
  }
  if (!w) return key
  const p = first
    ? draw(t, x, z, 0, east, eastFront, eastRear, 'white', -1)
    : draw(t, x, z, 0, west, westFront, westRear, 'white')
  p.wind =
    0.736 +
    0.471 * (first ? gate(t, 23.51, 23.813, 24.153, 24.399) : gate(t, 22.31, 22.51, 22.637, 22.78))
  return sketch(key, p, w, 'white')
}

// As a body leaves its footing the chest caves first, then the head
// and arms stream after it. Hold the far forearm in for six more frames
// as the second scout passes the front rank.
export function releaseDrawing(t: number, phase: number, x: number, z: number, side: number) {
  const at = side > 0 ? 25.02 : 22.786
  const u = t - at
  if (u < 0 || u >= (side > 0 ? 0.322 : 0.221)) return
  const p = scout(at, x, z, side, motion('idle', 0)).drawing!
  const impact = gate(u, 0, 0.079, 0.102, 0.196)
  const lag = gate(u, 0.017, 0.108, 0.122, 0.214)
  spine(p, p.lean - 0.322 * impact, p.gaze + 0.463 * lag)
  for (const [i, arm] of p.arms.entries()) {
    const hand = arm.wrist.clone().sub(arm.start)
    inkArm(p, i, hand.x + 0.136 * lag, hand.y - 0.149 * impact + 0.044 * lag, hand.z)
  }
  p.recoil = 0.839 * impact - 0.511 * lag
  const pose = bridge(p, samplePose('white', 'fall', phase), smooth(u, 0, 0.221))
  if (side > 0)
    swingArm(pose, 0, new Vector3(0.119, -0.483, -0.166), gate(u, 0.011, 0.139, 0.186, 0.322))
  return pose
}

// Preserve unit speed at both ends of a foot plant. Only the flight
// portion gets longer, so the support foot never skates. The first long
// bound clears the fallen lead. The next four lengthen into a sprint.
function stretch(q: number, span: number, travel: number) {
  const a = Math.max(0, Math.min(1, q / span))
  const n = 15
  const f = (travel - (span * 2) / n) / (span * (1 - 2 / n))
  return span * (a * f + ((1 - f) * (1 - (1 - a) ** n + a ** n)) / n)
}
export function breakaway(x: number, z: number, stair: number, foot: number) {
  const d = x - stair - 0.212 * (z - foot)
  const push = 3.2 * 0.274
  const free = -19.2 + push
  const landing = -14.4
  const v = span(d, free, landing)
  let stride = d + (d < landing ? 3.2 : 0)
  if (d > free && d < landing) stride = free + 3.2 + stretch(d - free, landing - free, 1.6 - push)
  if (d >= landing && d < landing + 9.6) {
    const j = Math.floor((d - landing) / 2.4)
    const a = d - landing - 2.4 * j
    stride = landing + j * 1.6 + (a <= push ? a : push + stretch(a - push, 2.4 - push, 1.6 - push))
  }
  const p = samplePose('hero', 'run', stride / 3.2)
  const rise = 0.876 * (4 * v * (1 - v)) ** 1.467
  if (rise > 0) {
    for (const a of [p.hip, p.head, p.knot, p.neck, p.shoulder]) a.y += rise
    for (const l of p.legs) for (const a of [l.socket, l.knee, l.ankle, l.toe]) a.y += rise
    for (const h of p.arms) for (const a of [h.start, h.elbow, h.wrist]) a.y += rise
    // Both knees tuck into the jump. Release the leading shoe first,
    // keeping the rear heel above the rescue worker until it passes.
    for (const [i, l] of p.legs.entries()) {
      const u = i ? gate(v, 0.29, 0.514, 0.822, 1) : gate(v, 0.164, 0.361, 0.598, 0.948)
      const delta = new Vector3(i ? 0.177 * u : -0.106 * u, (i ? 0.359 : 0.391) * u, 0)
      l.ankle.add(delta)
      l.toe.add(delta)
      l.knee = joint(l.socket, l.ankle, l.knee, 0.45)
    }
    p.lift += rise
    p.updraft += 0.583 * rise
    p.recoil += 0.426 * sin(2 * PI * v)
  }
  return { action: 'run', phase: stride / 3.2, drawing: p } as Key
}
