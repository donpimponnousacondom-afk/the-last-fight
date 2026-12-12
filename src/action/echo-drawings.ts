import { Vector3 } from 'three'
import { ease, proportions, samplePose, type RigPose } from '../battle/cast-motion'
import { bridge, joint, spline } from './motion'

// The last exchange is one moving drawing per fighter. Each hand has a
// separate path relative to the shoulder. Feet have absolute X marks on the
// street so that a shift of the hips can't drag an already planted sole.
type Spine = [at: number, x: number, height: number, lean: number, look: number, twist: number]
type Hands = [at: number, lx: number, ly: number, lz: number, rx: number, ry: number, rz: number]
type Foot = [at: number, x: number, height: number, pitch: number, depth: number]
type Plan = { spine: Spine[]; hands: Hands[]; far: Foot[]; near: Foot[] }
type Role = 'hero' | 'blue'

export function exposure(role: Role, plan: Plan, face: 1 | -1 = 1) {
  const centre = spline(plan.spine)
  const wrists = spline(plan.hands)
  const shoes = [spline(plan.far), spline(plan.near)]
  const scale = proportions[role].scale
  return (t: number, x = 0): RigPose => {
    const [dx, height, lean, gaze, twist] = centre(t)
    const hands = wrists(t)
    const p = samplePose(role, 'idle', 0)
    p.hip.set(dx, height, 0)
    p.lean = lean
    p.gaze = gaze
    // Keep a little flex in each knee through the whole transfer of
    // support, including just before the rear toe leaves the floor.
    for (const i of [0, 1]) {
      const side = i ? 1 : -1
      const leg = p.legs[i]
      const [pin, h, pitch, depth] = shoes[i](t)
      leg.ankle.set((face * (pin - x)) / scale, h, side * depth)
      leg.toe.set(
        leg.ankle.x + 0.125 * Math.cos(pitch),
        Math.max(0.055, h - 0.009 + 0.125 * Math.sin(pitch)),
        side * (depth + 0.019),
      )
      const sq = (leg.ankle.x - dx) ** 2 + (depth - 0.046) ** 2
      const ceiling = h + Math.sqrt(Math.max(0.002, 0.893 ** 2 - sq))
      const give = Math.max(0.046 - Math.abs(ceiling - p.hip.y), 0)
      p.hip.y = Math.min(ceiling, p.hip.y) - (give * give) / 0.184
    }
    const spine = new Vector3(
      Math.sin(lean) * Math.cos(twist),
      Math.cos(lean),
      Math.sin(lean) * Math.sin(twist),
    )
    p.shoulder.copy(p.hip).addScaledVector(spine, 0.446)
    p.neck.copy(p.shoulder).addScaledVector(spine, 0.052)
    p.head
      .copy(p.neck)
      .add(new Vector3(0.038 + 0.267 * Math.sin(gaze), 0.256 * Math.cos(gaze), 0.027 * Math.sin(twist)))
    p.knot.copy(p.neck).add(new Vector3(-0.121, 0.012, 0.057))
    for (const i of [0, 1]) {
      const side = i ? 1 : -1
      const leg = p.legs[i]
      leg.socket.copy(p.hip)
      leg.socket.z += side * 0.046
      const up = ease(0.15, 0.74, leg.ankle.y)
      const kneeline = leg.socket
        .clone()
        .add(
          new Vector3(
            1,
            0.052 + up * 0.79,
            side * (0.326 - 0.187 * up + 0.5 * ease(0.54, 0.31, p.hip.y)),
          ),
        )
      leg.knee = joint(leg.socket, leg.ankle, kneeline, 0.45)
      const arm = p.arms[i]
      arm.start
        .copy(p.shoulder)
        .add(
          new Vector3(
            side * (0.023 + 0.114 * Math.sin(twist)),
            side * 0.011,
            side * 0.088 * Math.cos(twist),
          ),
        )
      const [ux, uy, z] = hands.slice(3 * i)
      const reach = new Vector3(ux, uy, side * z)
      reach.y = Math.max(0.083 - arm.start.y, reach.y)
      if (reach.length() > 0.653) reach.setLength(0.653)
      arm.wrist.copy(arm.start).add(reach)
      // Let the elbow travel around the outside of the torso as the hand
      // folds in. Avoid a change of side at the narrowest part of the arc.
      const bend = arm.start.clone().add(new Vector3(reach.y, -reach.x, side * 0.294 * reach.length()))
      arm.elbow = joint(arm.start, arm.wrist, bend, 0.331)
    }
    return p
  }
}

// Hero faces left. First the far palm rises with the incoming rush, then
// the shoulders corkscrew away, the legs fold under the passing heel and
// the near palm arrives last. The far foot plants a second time before
// the counter extends. The feet come back separately as the hero rises.
const lead = exposure(
  'hero',
  {
    spine: [
      [0.61, 0.023, 0.765, 0.518, 0.21, -0.19],
      [0.814, 0.101, 0.686, 0.526, 0.15, 0.058],
      [0.932, 0.051, 0.568, 0.627, 0.172, -0.151],
      [1.035, -0.054, 0.653, 0.181, 0.022, -0.097],
      [1.15, 0.048, 0.654, 0.51, 0.22, -0.225],
      [1.213, 0.027, 0.577, 0.395, 0.216, -0.19],
      [1.336, -0.096, 0.618, -0.294, -0.117, 0.326],
      [1.402, -0.067, 0.527, -0.061, 0.026, 0.284],
      [1.528, 0.014, 0.322, 1.001, 0.528, 0.143],
      [1.612, 0.033, 0.31, 1.185, 0.488, 0.114],
      [1.691, 0.048, 0.333, 1.146, 0.312, 0.067],
      [1.801, 0.036, 0.419, 0.803, 0.012, -0.135],
      [1.906, 0.022, 0.475, 0.314, -0.073, -0.291],
      [2, 0.188, 0.55, 0.576, 0.018, 0.238],
      [2.089, 0.201, 0.524, 0.726, 0.132, 0.332],
      [2.262, 0.147, 0.604, 0.649, 0.051, 0.101],
      [2.482, 0.071, 0.568, 0.321, 0.093, -0.159],
      [2.651, 0.045, 0.597, 0.471, 0.266, -0.194],
      [2.831, 0.081, 0.701, 0.333, 0.244, -0.162],
      [3.216, 0.061, 0.649, 0.432, 0.315, -0.102],
      [3.471, 0.062, 0.676, 0.343, 0.383, -0.029],
      [4.107, 0.018, 0.791, 0.112, 0.321, 0.112],
      [4.547, -0.057, 0.812, 0.116, 0.118, 0.181],
      [5.027, -0.03, 0.857, 0.093, 0.092, 0],
      [5.492, -0.031, 0.853, 0.101, 0.068, 0],
    ],
    hands: [
      [0.61, -0.312, -0.416, 0.161, 0.283, -0.278, 0.14],
      [0.836, 0.268, -0.254, 0.223, -0.501, -0.107, 0.219],
      [0.916, 0.337, -0.116, 0.27, -0.434, -0.26, 0.196],
      [1.027, 0.294, -0.303, 0.249, -0.063, -0.401, 0.291],
      [1.15, 0.449, 0.096, 0.137, -0.202, -0.307, 0.223],
      [1.258, 0.484, 0.243, 0.207, 0.142, -0.246, 0.366],
      [1.382, 0.401, 0.022, 0.238, 0.415, -0.194, 0.197],
      [1.501, 0.31, -0.242, 0.244, -0.193, -0.293, 0.313],
      [1.602, 0.293, -0.397, 0.163, -0.539, -0.181, 0.142],
      [1.733, 0.282, -0.414, 0.221, -0.541, -0.124, 0.195],
      [1.861, 0.413, -0.247, 0.232, -0.077, -0.316, 0.214],
      [1.907, 0.26, -0.317, 0.208, 0.248, -0.238, 0.165],
      [1.946, -0.128, -0.421, 0.194, 0.414, -0.071, 0.11],
      [2, -0.487, -0.139, 0.236, 0.511, 0.075, 0.066],
      [2.102, -0.557, -0.164, 0.194, 0.624, 0.039, 0.096],
      [2.291, -0.411, -0.327, 0.171, 0.512, -0.125, 0.117],
      [2.456, 0.117, -0.464, 0.196, 0.414, -0.189, 0.216],
      [2.656, 0.315, -0.269, 0.261, 0.347, -0.098, 0.177],
      [2.806, 0.331, -0.201, 0.142, 0.456, -0.066, 0.222],
      [3.192, 0.174, -0.36, 0.231, 0.445, -0.134, 0.236],
      [3.819, -0.215, -0.512, 0.148, 0.385, -0.312, 0.19],
      [4.477, -0.284, -0.495, 0.216, 0.337, -0.435, 0.148],
      [5.206, -0.305, -0.508, 0.138, 0.328, -0.421, 0.156],
      [5.571, -0.277, -0.547, 0.137, 0.31, -0.434, 0.14],
    ],
    far: [
      [0.615, -0.052, 0.41, -0.754, 0.163],
      [0.762, -1.052, 0.293, -0.267, 0.186],
      [0.887, -1.255, 0.064, 0, 0.167],
      [1.674, -1.255, 0.064, 0, 0.167],
      [1.734, -1.342, 0.199, -0.166, 0.216],
      [1.824, -1.765, 0.147, -0.092, 0.228],
      [1.895, -1.921, 0.064, 0, 0.163],
      [2.965, -1.921, 0.064, 0, 0.163],
      [3.125, -1.919, 0.108, -0.126, 0.177],
      [3.365, -1.9, 0.064, 0, 0.157],
      [5.571, -1.9, 0.064, 0, 0.157],
    ],
    near: [
      [0.615, -0.434, 0.41, -0.935, 0.232],
      [0.84, -0.082, 0.302, -1.102, 0.178],
      [1.01, -0.245, 0.064, 0, 0.145],
      [1.725, -0.245, 0.064, 0, 0.145],
      [1.799, -0.273, 0.143, -0.682, 0.169],
      [1.917, -0.654, 0.201, -0.753, 0.192],
      [2, -0.95, 0.129, -0.309, 0.207],
      [2.122, -0.96, 0.089, -0.104, 0.201],
      [2.236, -0.964, 0.064, 0, 0.2],
      [2.457, -0.964, 0.064, 0, 0.2],
      [2.611, -1.096, 0.171, -0.294, 0.169],
      [2.823, -1.256, 0.064, 0, 0.157],
      [5.571, -1.256, 0.064, 0, 0.157],
    ],
  },
  -1,
)

// Blue loses the first exchange. The heel starts out tucked, sweeps
// through the picture plane and folds back underneath on the descent.
// Angular momentum carries both arms beyond the torso on the recoil.
const captain = exposure('blue', {
  spine: [
    [0.73, 0.039, 0.787, 0.465, 0.17, 0.13],
    [0.904, 0.062, 0.564, 0.633, 0.175, 0.064],
    [1.029, -0.021, 0.651, 0.233, 0.057, -0.167],
    [1.15, 0.048, 0.664, 0.532, 0.209, 0.179],
    [1.248, -0.039, 0.589, -0.196, -0.207, -0.13],
    [1.349, -0.063, 0.465, 0.162, 0.083, -0.356],
    [1.451, 0.034, 0.686, 0.043, 0.063, -0.251],
    [1.56, 0.183, 0.749, -0.567, -0.182, 0.271],
    [1.637, 0.168, 0.788, -0.651, -0.239, 0.193],
    [1.732, 0.162, 0.725, -0.332, -0.036, -0.104],
    [1.859, 0.086, 0.541, 0.407, 0.183, -0.261],
    [1.949, 0.024, 0.718, 0.146, 0.069, -0.212],
    [2, 0.006, 0.764, 0.07, -0.021, -0.182],
    [2.04, -0.04, 0.714, 0.166, 0.037, -0.121],
    [2.122, -0.051, 0.674, 0.273, 0.141, 0.172],
    [2.256, -0.059, 0.624, -0.584, -0.411, 0.248],
    [2.435, -0.136, 0.455, -0.814, -0.586, 0.117],
  ],
  hands: [
    [0.717, -0.394, -0.226, 0.227, 0.427, -0.048, 0.207],
    [0.924, -0.403, -0.217, 0.161, 0.473, -0.179, 0.205],
    [1.025, 0.134, -0.257, 0.254, 0.429, 0.097, 0.197],
    [1.15, -0.482, -0.17, 0.169, 0.462, 0.039, 0.135],
    [1.258, -0.418, -0.318, 0.181, 0.468, 0.321, 0.163],
    [1.342, -0.357, -0.339, 0.271, 0.457, -0.146, 0.231],
    [1.482, 0.409, -0.116, 0.162, -0.438, -0.341, 0.208],
    [1.573, 0.441, 0.112, 0.175, -0.501, -0.285, 0.217],
    [1.676, 0.435, 0.047, 0.171, -0.517, -0.178, 0.167],
    [1.757, 0.217, -0.258, 0.174, -0.423, -0.29, 0.166],
    [1.804, -0.161, -0.413, 0.192, -0.068, -0.443, 0.173],
    [1.877, -0.492, -0.228, 0.134, 0.347, -0.149, 0.171],
    [1.929, -0.54, -0.208, 0.216, 0.118, -0.303, 0.227],
    [2, -0.493, -0.123, 0.216, -0.227, -0.449, 0.214],
    [2.081, -0.378, -0.183, 0.214, 0.032, -0.461, 0.214],
    [2.163, 0.118, -0.406, 0.174, 0.45, -0.054, 0.191],
    [2.251, 0.141, -0.421, 0.188, 0.449, 0.088, 0.192],
    [2.352, -0.451, -0.159, 0.176, 0.43, 0.236, 0.15],
  ],
  far: [
    [0.715, -4.556, 0.574, -0.906, 0.143],
    [0.871, -2.588, 0.282, -0.126, 0.135],
    [1.044, -1.938, 0.064, 0, 0.131],
    [1.331, -1.938, 0.064, 0, 0.131],
    [1.444, -2.179, 0.712, -0.341, 0.217],
    [1.533, -1.503, 0.931, 0.162, 0.156],
    [1.597, -1.293, 0.951, 0.192, -0.012],
    [1.648, -1.418, 0.932, 0.208, -0.139],
    [1.748, -2.207, 0.609, -0.678, -0.059],
    [1.861, -2.344, 0.064, 0, 0.141],
    [2.021, -2.344, 0.064, 0, 0.141],
    [2.138, -2.674, 0.289, -0.226, 0.164],
    [2.266, -3.176, 0.321, -0.162, 0.17],
    [2.45, -3.502, 0.226, 0.006, 0.151],
  ],
  near: [
    [0.717, -4.103, 0.115, -0.151, 0.136],
    [0.85, -3.32, 0.206, -0.398, 0.157],
    [0.994, -3.04, 0.064, 0, 0.136],
    [1.374, -3.04, 0.064, 0, 0.136],
    [1.472, -2.943, 0.381, -1.162, 0.184],
    [1.617, -2.808, 0.434, -1.243, 0.17],
    [1.732, -2.806, 0.221, -1.085, 0.134],
    [1.866, -2.99, 0.064, 0, 0.16],
    [2.021, -2.99, 0.064, 0, 0.16],
    [2.208, -3.634, 0.156, -0.153, 0.177],
    [2.45, -4.134, 0.174, -0.027, 0.169],
  ],
})

// Through the turn the rear toe is the pivot. The raised leg folds once
// and travels over the broken slab. Running a looping walk cycle during
// these airborne frames would make the feet pedal through empty space.
const pivot = exposure('hero', {
  spine: [
    [0.03, -0.031, 0.861, 0.095, 0.089, 0.014],
    [0.147, -0.103, 0.687, 0.246, 0.032, 0.271],
    [0.219, -0.128, 0.527, 0.461, 0.107, 0.416],
    [0.318, -0.077, 0.716, 0.383, 0.172, 0.143],
    [0.471, 0.028, 0.799, 0.255, 0.128, -0.273],
    [0.633, 0.068, 0.769, 0.407, 0.185, -0.252],
    [0.795, 0.086, 0.694, 0.472, 0.197, 0.038],
  ],
  hands: [
    [0.03, -0.269, -0.55, 0.14, 0.319, -0.426, 0.138],
    [0.181, -0.454, -0.324, 0.168, 0.267, -0.221, 0.219],
    [0.274, -0.419, -0.271, 0.237, 0.245, -0.349, 0.274],
    [0.441, -0.201, -0.461, 0.182, 0.467, -0.045, 0.173],
    [0.573, 0.201, -0.414, 0.223, 0.201, -0.306, 0.221],
    [0.733, 0.327, -0.216, 0.201, -0.402, -0.224, 0.176],
  ],
  far: [
    [0.033, 0.322, 0.064, 0, 0.157],
    [0.117, 0.268, 0.185, -0.534, 0.176],
    [0.221, 0.23, 0.269, -0.769, 0.24],
    [0.37, 0.384, 0.308, -0.706, 0.253],
    [0.592, 0.337, 0.427, -0.771, 0.175],
    [0.738, 0.461, 0.299, -0.401, 0.151],
  ],
  near: [
    [0.033, -0.322, 0.064, 0, 0.157],
    [0.257, -0.322, 0.064, 0, 0.157],
    [0.33, -0.359, 0.21, -0.941, 0.167],
    [0.539, -0.513, 0.384, -0.981, 0.226],
    [0.77, -0.524, 0.316, -0.925, 0.182],
  ],
})

export function drawLead(p: RigPose, t: number, x: number) {
  if (t <= 0.033 || t >= 5.614) return p
  if (t < 0.798) {
    const jump = bridge(p, pivot(t), ease(0.033, 0.186, t))
    if (t <= 0.631) return jump
    return bridge(jump, lead(t, x), ease(0.631, 0.798, t))
  }
  return bridge(p, lead(t, x), 1 - ease(5.017, 5.614, t))
}

export function drawCaptain(p: RigPose, t: number, x: number) {
  if (t <= 0.944) {
    const arm = p.arms[1]
    const cadence = ((x + 2.344) * Math.PI * 2) / 3.3312
    arm.wrist
      .copy(arm.start)
      .add(new Vector3(0.493 - 0.032 * Math.cos(cadence), -0.091 + 0.125 * Math.sin(cadence), 0.181))
    arm.elbow = joint(
      arm.start,
      arm.wrist,
      arm.start.clone().add(new Vector3(-0.292, -0.445, 0.164)),
      0.331,
    )
  }
  if (t <= 0.729 || t >= 2.431) return p
  const pose = captain(t, x)
  const active = ease(0.729, 0.944, t) * (1 - ease(2.136, 2.431, t))
  return bridge(p, pose, active)
}
