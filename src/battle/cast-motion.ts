import { Quaternion, Vector3 } from 'three'

export type Role = 'hero' | 'white' | 'yellow' | 'blue' | 'red'
type Stunt = 'spin' | 'snap' | 'skid' | 'rebound'
export type Action =
  | Stunt
  | 'fall'
  | 'rise'
  | 'idle'
  | 'run'
  | 'leap'
  | 'dodge'
  | 'brace'
  | 'land'
  | 'surge'
  | 'ascend'
  | 'sway'
  | 'sit'
export const tau = 2 * Math.PI
export const clamp = (x: number) => Math.min(1, Math.max(0, x))
export function ease(a: number, b: number, t: number) {
  const x = clamp((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}
export function hitStop(t: number, at: number, hold = 0.062, recover = 0.22) {
  const dt = t - at
  if (dt <= 0 || dt >= hold + recover) return t
  return t - Math.min(dt, hold) * (1 - ease(hold, hold + recover, dt))
}
const beat = (t: number, a: number, b: number, c: number, d: number) =>
  ease(a, b, t) * (1 - ease(c, d, t))

// Values are unscaled actor-local metres. Local +X is downstage travel,
// +Y points up, +Z is the near side in the profile camera. Both sides
// can be mirrored or placed anywhere in 3D by transforming the root.
export const proportions = {
  hero: { scale: 1, girth: 1, stance: 0.322, lean: 0.08, weight: 0.0, reach: 0.31 },
  white: { scale: 0.984, girth: 0.94, stance: 0.361, lean: 0.269, weight: 0.087, reach: 0.335 },
  yellow: { scale: 1.032, girth: 0.96, stance: 0.36, lean: 0.378, weight: 0.084, reach: 0.421 },
  blue: { scale: 1.041, girth: 0.99, stance: 0.308, lean: 0.04, weight: -0.005, reach: 0.405 },
  red: { scale: 1.182, girth: 1.147, stance: 0.329, lean: 0.039, weight: 0.006, reach: 0.3 },
} as const

// Every reach is solved from its two end points. The pole gives the
// elbow or knee a plane even when the profile is nearly straight.
function joint(a: Vector3, b: Vector3, pole: Vector3, length: number) {
  const axis = b.clone().sub(a)
  const span = axis.length()
  axis.normalize()
  const radius = Math.sqrt(Math.max(0, length * length - 0.25 * span * span))
  const normal = pole.addScaledVector(axis, -pole.dot(axis))
  if (normal.lengthSq() < 1e-8) normal.set(0, 0, 1).cross(axis)
  return normal
    .setLength(radius)
    .addScaledVector(axis, span * 0.5)
    .add(a)
}

/** Metres per full near-foot-to-near-foot cycle of the unit rig. */
export const runStride = 3.2
/** Pass distance travelled along the facing direction, including for mirrored actors. */
export function runPhase(distance: number, role: Role = 'hero', scale = 1) {
  return scale === 0 ? 0 : distance / (runStride * proportions[role].scale * Math.abs(scale))
}

const heel = 0.064
// Track the ball of the foot in the street's coordinate system. The first
// .226 of a stride lands flat, then the heel lifts around a stationary toe.
// The return passes under the hip and reaches out before the next contact.
// Time, toe x/y, toe dx/dy per unit time, shoe pitch and pitch velocity.
const street = [
  [0, 0.482, 0.055, 0, 0, 0, 0],
  [0.226, 0.482, 0.055, 0, 0, 0, 0],
  [0.274, 0.482, 0.055, 0, 0, -0.626, -13.7],
  [0.343, 0.542, 0.198, 1.95, 2.73, -1.08, -1.87],
  [0.461, 0.959, 0.447, 5.047, 1.14, -1.166, 0.212],
  [0.565, 1.593, 0.462, 6.824, -0.624, -1.054, 1.64],
  [0.682, 2.357, 0.361, 6.483, -0.868, -0.596, 5.176],
  [0.78, 2.996, 0.304, 5.905, -0.634, -0.065, 3.37],
  [0.88, 3.427, 0.219, 3.37, -1.63, 0.147, 0.31],
  [0.934, 3.576, 0.123, 2.58, -1.81, 0.071, -1.72],
  [1, 0.482 + runStride, 0.055, 0, 0, 0, 0],
]

// Each bound spans four station treads. The pelvis follows the slope
// continuously, while the sole rises ahead of each successive riser. Both
// derivatives vanish at landing, including when a director reverses time.
const stairRun = 4 * 0.249,
  stairRise = 4 * 0.1725
const stairs = [
  [0, 0.149, 0.055, 0, 0, 0, 0],
  [0.218, 0.149, 0.055, 0, 0, 0, 0],
  [0.37, 0.149, 0.055, 0, 0, -1.011, -1.986],
  [0.518, 0.17, 0.216, 0.286, 1.22, -1.193, -0.621],
  [0.709, 0.286, 0.448, 0.774, 1.19, -1.242, 0.084],
  [0.967, 0.552, 0.761, 1.379, 1.526, -1.113, 0.447],
  [1.177, 0.954, 1.103, 2.636, 1.114, -0.963, 1.28],
  [1.355, 1.445, 1.29, 2.817, 1.267, -0.642, 2.114],
  [1.56, 1.913, 1.534, 1.527, 0.776, -0.284, 1.248],
  [1.72, 2.071, 1.577, 0.506, -0.282, -0.028, 1.175],
  [1.875, 2.128, 1.472, 0.27, -0.55, 0.073, -0.23],
  [2, 0.149 + 2 * stairRun, 0.055 + 2 * stairRise, 0, 0, 0, 0],
]

function stride(phase: number, side: number, uphill: boolean) {
  const u = uphill ? 2 * phase : phase
  const path = uphill ? stairs : street
  const i = path.findIndex((row) => row[0] > u)
  const a = path[i - 1],
    b = path[i]
  const dt = b[0] - a[0],
    x = (u - a[0]) / dt
  const at = (k: number, rate: number) =>
    a[k] + (b[k] - a[k]) * x * x * (3 - 2 * x) + dt * x * (1 - x) * ((1 - x) * a[rate] - x * b[rate])
  const pitch = at(5, 6)
  const toe = new Vector3(
    at(1, 3) - u * (uphill ? stairRun : runStride),
    at(2, 4) - u * (uphill ? stairRise : 0),
    side * 0.133,
  )
  const ankle = new Vector3(
    toe.x - 0.125 * Math.cos(pitch),
    toe.y + 0.009 - 0.125 * Math.sin(pitch),
    side * 0.114,
  )
  return { ankle, toe }
}

// Build the running arms from two fixed-length links. The rising hand
// closes towards the chest while the returning one opens. This separates
// the wrists in profile when the two shoulders pass one another.
function runArm(start: Vector3, side: number, cycle: number, uphill: boolean) {
  const raw = -side * Math.cos(cycle)
  const drive = raw * (0.824 + 0.176 * raw * raw)
  const pass = side * Math.sin(cycle)
  const upper = -0.354 + 1.138 * drive + 0.037 * pass + (uphill ? 0.104 : 0)
  const lower = upper + 1.227 + 0.173 * drive + 0.417 * pass
  const arm = (origin: Vector3, angle: number, depth: number) => {
    const r = Math.sqrt(0.331 ** 2 - depth ** 2)
    return new Vector3(r * Math.sin(angle), -r * Math.cos(angle), side * depth).add(origin)
  }
  const elbow = arm(start, upper, 0.117 - 0.041 * drive)
  const wrist = arm(elbow, lower, 0.039 + 0.038 * pass)
  return { start, elbow, wrist }
}

function sampleCycle(
  role: Role,
  action: Exclude<Action, 'fall' | 'rise' | Stunt>,
  phase: number,
  power = 0,
  steps?: number,
) {
  const profile = proportions[role]
  const running = action === 'run'
  const uphill = running && role === 'hero' && steps !== undefined
  if (uphill) phase = steps / 2
  const p = phase - Math.floor(phase),
    a = tau * p
  const sitting = action === 'sit'
  // The hero opens toward +Z as the two continuous scarf tails split.
  // Never rotate the director's root or mounted items to achieve the turn.
  const frontal = role === 'hero' && action === 'ascend' ? ease(0.08, 1, power) : 0
  const sway = action === 'sway' ? beat(p, 0.019, 0.372, 0.661, 0.989) : 0
  const leap = action === 'leap' ? beat(p, 0.115, 0.39, 0.61, 0.848) : 0
  const travel = action === 'leap' ? clamp((p - 0.128) / 0.714) : 0
  // Round the first and last few frames of the ballistic arc so its
  // velocity blends into the compression and release at either end.
  const blend = (u: number) => ((u * u) / 0.067) * (2 - u / 0.067)
  const jump = travel < 0.067 ? blend(travel) : travel > 0.933 ? 1 - blend(1 - travel) : travel
  const brace = action === 'brace' ? beat(p, 0.04, 0.32, 0.72, 0.968) : 0
  const dodge = action === 'dodge' ? beat(p, 0.015, 0.392, 0.619, 0.976) : 0
  const surge = action === 'surge' ? beat(p, 0.107, 0.342, 0.629, 0.971) : 0
  const ascend = action === 'ascend' ? beat(p, 0.075, 0.39, 0.693, 0.996) : 0
  const land = action === 'land' ? beat(p, 0.016, 0.18, 0.283, 0.875) : 0
  const gather =
    action === 'leap'
      ? beat(p, 0, 0.108, 0.11, 0.214) + 0.91 * beat(p, 0.761, 0.869, 0.891, 0.997)
      : action === 'surge'
        ? beat(p, 0, 0.125, 0.129, 0.345)
        : action === 'ascend'
          ? beat(p, 0.008, 0.123, 0.123, 0.246)
          : 0
  const lift = jump * (1 - jump) * 2.89 + ascend * (0.456 + 0.024 * Math.sin(2 * a))
  const drift = Math.sin(a)
  const stance = profile.stance
  const feet = [-1, 1].map((s, i) => {
    const u = (p + (i === 0 ? 0.5 : 0)) % 1
    // The leg nearest the camera trails in the establishing pose.
    if (running) return stride(u, s, uphill)
    const ankle = new Vector3(-s * stance, heel, 0.157 * s)
    ankle.lerp(new Vector3(s < 0 ? 0.396 : -0.583, s < 0 ? 0.362 : 0.509, 0.217 * s), leap)
    ankle.lerp(new Vector3(s < 0 ? 0.225 : -0.25, s < 0 ? 0.138 : heel, 0.08 * s), ascend)
    ankle.y += lift
    if (sway && s > 0) {
      // The forward foot stays locked. The other heel arcs clear of it
      // before the torso flattens under the suspended raindrops.
      ankle.x += (0.752 - ankle.x) * sway
      ankle.y += sway * (0.117 + 0.527 * (1 - sway))
      ankle.z += sway * 0.051
    }
    if (sitting) ankle.set(s > 0 ? 0.223 : 0.262, heel, s * 0.128)
    if (frontal)
      ankle.lerp(
        new Vector3(0.041 * s, heel + lift + 0.026 * s * ascend + 0.031 * ascend, 0.019 * s),
        frontal,
      )
    const toeAngle = -leap * (s < 0 ? 0.237 : 1.04) - ascend * (s < 0 ? 0.53 : 0.9)
    const toe = ankle.clone()
    toe.x += 0.125 * Math.cos(toeAngle)
    toe.y = Math.max(0.055, ankle.y - 0.009 + 0.125 * Math.sin(toeAngle))
    toe.z += s * 0.019
    if (sway && s > 0) toe.y += 0.043 * sway
    if (frontal)
      toe.lerp(
        new Vector3(ankle.x + 0.011 * s, Math.max(0.055, ankle.y - 0.099), ankle.z + 0.07),
        frontal,
      )
    return { ankle, toe }
  })

  const hip = new Vector3(
    (uphill ? -0.032 : running ? 0 : -0.031) +
      0.036 * brace +
      0.097 * dodge +
      0.101 * land -
      0.074 * gather +
      0.095 * surge,
    (running
      ? uphill
        ? 0.727 - 0.046 * Math.cos(2 * tau * (p - 0.0795))
        : 0.837 - 0.058 * Math.cos(2 * tau * (p - 0.116))
      : 0.881 -
        profile.weight * (1 - Math.max(brace, dodge, land, surge, gather)) +
        0.008 * drift -
        0.174 * brace -
        0.473 * dodge -
        0.476 * land -
        0.221 * gather -
        0.189 * surge) +
      lift +
      0.013 * ascend,
    running ? 0.023 * Math.sin(a + 0.7) : 0.012 * Math.cos(a),
  )
  if (sway) hip.lerp(new Vector3(0.105, 0.663 + 0.011 * drift, 0.032), sway)
  if (sitting) hip.set(-0.178, 0.095 * profile.girth, 0)
  if (frontal) hip.lerp(new Vector3(0, 0.906 + lift + 0.007 * drift, 0), frontal)
  // When both feet are in contact, the lower leg limit wins. Soft-min
  // near extension keeps a straightening knee from snapping into place.
  for (const [i, { ankle }] of feet.entries()) {
    const s = i ? 1 : -1
    const radius2 =
      (hip.x + s * 0.046 * frontal - ankle.x) ** 2 + (hip.z + s * 0.046 * (1 - frontal) - ankle.z) ** 2
    const ceiling = ankle.y + Math.sqrt(Math.max(0.004, 0.888 ** 2 - radius2))
    const fall = Math.max(0.046 - Math.abs(hip.y - ceiling), 0)
    hip.y = Math.min(hip.y, ceiling) - (fall * fall) / 0.184
  }
  const swing = a + (uphill ? 0.501 : 0.419)
  const gait = running ? Math.cos(swing) : 0
  let lean =
    (running
      ? (uphill ? 0.52 : 0.411) + 0.037 * Math.sin(2 * a)
      : profile.lean + 0.021 * Math.sin(a + 0.539)) +
    0.278 * brace -
    1.228 * dodge +
    0.803 * land +
    0.346 * gather +
    0.688 * surge +
    0.311 * leap -
    0.238 * ascend
  if (sway) lean += (-1.361 + 0.043 * drift - lean) * sway
  if (sitting) lean = (role === 'red' ? 0.123 : -0.044) + 0.012 * drift
  lean *= 1 - frontal
  const bend = running ? 0.132 * gait : 0.121 * brace + 0.161 * dodge - 0.126 * leap + 0.047 * drift
  const shoulder = hip
    .clone()
    .add(
      new Vector3(
        0.446 * Math.sin(lean) * Math.cos(bend),
        0.446 * Math.cos(lean),
        0.446 * Math.sin(lean) * Math.sin(bend),
      ),
    )
  if (frontal) shoulder.lerp(new Vector3(0, hip.y + 0.44, 0.074), frontal)
  const neck = shoulder.clone().add(new Vector3(0.052 * Math.sin(lean), 0.052 * Math.cos(lean), 0))
  let gaze =
    0.406 * lean + 0.049 + 0.155 * gather + 0.092 * brace + 0.158 * land - 0.227 * ascend - 0.388 * dodge
  if (sway) gaze += (-0.987 + 0.049 * drift - gaze) * sway
  if (sitting) gaze = (role === 'red' ? 1.031 : 0.281) + 0.024 * drift
  const head = neck
    .clone()
    .add(new Vector3(0.267 * Math.sin(gaze) + 0.038, 0.256 * Math.cos(gaze), 0.043 * bend))
  if (frontal) head.lerp(new Vector3(0, neck.y + 0.245, 0.148), frontal)
  const knot = neck.clone().add(new Vector3(-0.121, 0.012, 0.057))
  const legs = feet.map(({ ankle, toe }, i) => {
    const s = i ? 1 : -1
    const socket = hip.clone()
    socket.z += s * 0.046 * (1 - frontal)
    socket.x += s * 0.046 * frontal
    const pole = running
      ? new Vector3(socket.y - ankle.y, ankle.x - socket.x, s * (uphill ? 0.073 : 0.053))
      : new Vector3(1, 0.044, s * (0.259 + 0.362 * land + 1.07 * dodge))
    if (sitting) pole.set(0.026, 1, 0.083 * s)
    if (frontal) pole.lerp(new Vector3(0.052 * s, 0, 1), frontal)
    const knee = joint(socket, ankle, pole, 0.45)
    return { socket, knee, ankle, toe }
  })
  const arms = [-1, 1].map((s, i) => {
    const front = s > 0
    const start = shoulder
      .clone()
      .add(
        new Vector3(
          s * (0.023 - gait * 0.046 + 0.045 * brace - 0.026 * land),
          s * (0.011 + 0.017 * gait),
          s * 0.088,
        ),
      )
    if (frontal) start.lerp(new Vector3(0.079 * s, shoulder.y, 0.071), frontal)
    if (running) return runArm(start, s, swing, uphill)
    const wrist = new Vector3(front ? profile.reach : -0.275, front ? -0.443 : -0.551, s * 0.141)
    if (role === 'white') wrist.set(front ? 0.347 : -0.463, front ? -0.219 : -0.306, s * 0.178)
    if (role === 'yellow') wrist.set(front ? 0.441 : -0.557, front ? -0.121 : -0.324, s * 0.145)
    if (role === 'blue') wrist.set(front ? 0.495 : -0.209, front ? -0.118 : -0.531, s * 0.2)
    if (role === 'red') wrist.set(front ? 0.289 : -0.268, front ? -0.51 : -0.54, s * 0.161)
    wrist.x += s * 0.034 * drift
    wrist.y += 0.022 * Math.sin(a + 0.372 * s)
    const reach = (weight: number, x: number, y: number, z: number) => {
      if (weight) wrist.lerp(new Vector3(x, y, z), weight)
    }
    reach(brace, front ? 0.521 : -0.333, front ? 0.081 : -0.352, s * 0.195)
    reach(gather, front ? 0.168 : -0.468, front ? -0.447 : -0.292, s * 0.148)
    reach(leap, front ? 0.545 : -0.501, front ? 0.21 : -0.305, s * 0.18)
    reach(dodge, front ? 0.558 : -0.366, front ? 0.313 : -0.479, s * 0.171)
    reach(surge, front ? 0.397 : -0.544, front ? -0.248 : -0.339, s * 0.166)
    reach(ascend, s * 0.519, -0.317 - 0.092 * Math.sin(a + 0.167), s * 0.204)
    reach(land, front ? 0.213 : -0.536, front ? 0.081 - start.y : -0.28, s * 0.185)
    reach(sway, front ? 0.208 : -0.197, front ? -0.499 : -0.568, s * 0.199)
    reach(frontal, s * (0.259 + 0.017 * drift), -0.559, 0.065)
    if (sitting) {
      if (front && role !== 'red') wrist.set(0.297 - start.x, 0.484 - start.y, 0.139)
      else
        wrist.set(
          (role === 'red' ? -0.331 : -0.398) - start.x,
          0.064 * profile.girth - start.y,
          s * 0.149,
        )
    }
    const span = wrist.length()
    const softness = Math.max(0.083 - Math.abs(span - 0.645), 0)
    if (!sitting) wrist.setLength(Math.min(span, 0.645) - (softness * softness) / 0.332)
    wrist.add(start)
    // Keep relaxed wrists from merging into the hip or the loaded knee.
    const pole = new Vector3(wrist.y - start.y, start.x - wrist.x, s * 0.424)
    if (sitting) pole.set(0, 0.114, s)
    if (frontal) pole.lerp(new Vector3(s * 0.062, -0.073, -1), frontal)
    const elbow = joint(start, wrist, pole, 0.331)
    return { start, elbow, wrist }
  })
  // The costume sees the same impulse as the body. Its corners lag through
  // the change in acceleration while the centre of mass remains on model.
  const wind =
    (running ? 1 : 0) +
    0.46 * brace +
    0.36 * dodge +
    0.97 * leap +
    0.68 * surge +
    0.56 * land +
    0.288 * gather +
    0.246 * sway
  const updraft =
    ascend + 0.536 * leap + 0.42 * dodge + 0.43 * land + (uphill ? 0.337 + 0.081 * Math.sin(2 * a) : 0)
  const recoil =
    action === 'land'
      ? 0.54 * beat(p, 0.052, 0.245, 0.324, 0.709) - 0.164 * beat(p, 0.467, 0.732, 0.799, 0.989)
      : action === 'leap'
        ? -0.29 * Math.sin(tau * jump)
        : action === 'ascend'
          ? -0.18 * Math.sin(tau * p)
          : 0
  return {
    hip,
    shoulder,
    neck,
    head,
    knot,
    legs,
    arms,
    lean,
    gaze,
    lift,
    wind,
    updraft,
    recoil,
    sitting,
    frontal,
    sway,
  }
}
export type RigPose = ReturnType<typeof sampleCycle> & { turn?: number; carried?: number }

// One authored tumble. The bent knees release at different times, the hip
// catches first, then the shoulder and finally the head. All bounces are
// compactly supported so a held end frame has no residual skeletal drift.
function topple(role: Role, rest: RigPose, t: number): RigPose {
  const g = proportions[role].girth
  const bounce = (a: number, b: number) => beat(t, a, (a + b) * 0.5, (a + b) * 0.5, b)
  const travel = clamp((t - 0.11) / 0.42)
  const brake = (1 - travel) / 0.096
  const fall = (brake > 1 ? travel : 1 - 0.096 * brake * brake * (2 - brake)) ** 2
  // The spine is wider than the hip. Leave a submicron allowance for
  // the Float32 instance matrix when the barrel is parallel to the floor.
  const floor = (0.104 + 1e-7) * g
  const hip = rest.hip.clone().lerp(new Vector3(-0.232, floor, 0), ease(0, 0.622, t))
  hip.y =
    floor +
    (rest.hip.y - floor) * (1 - fall) -
    0.04 * beat(t, 0, 0.084, 0.093, 0.237) +
    0.033 * bounce(0.53, 0.638) +
    0.007 * bounce(0.638, 0.666)
  const spin = ease(0.03, 0.67, t) ** 1.11
  const lean =
    rest.lean +
    (-Math.PI / 2 - rest.lean) * spin +
    0.045 * beat(t, 0.01, 0.08, 0.08, 0.17) +
    0.064 * bounce(0.67, 0.785) +
    0.012 * bounce(0.785, 0.855)
  const yaw = 0.16 * beat(t, 0.12, 0.433, 0.443, 0.86)
  const shoulder = hip
    .clone()
    .add(
      new Vector3(
        0.446 * Math.sin(lean) * Math.cos(yaw),
        0.446 * Math.cos(lean),
        0.446 * Math.sin(lean) * Math.sin(yaw),
      ),
    )
  const neck = shoulder.clone().add(new Vector3(0.052 * Math.sin(lean), 0.052 * Math.cos(lean), 0))
  // The back of the collar rolls toward the cheek as the shoulders settle.
  neck.y += 0.057 * g * (1 - ease(0.139, 0.363, shoulder.y))
  const length = rest.head.distanceTo(rest.shoulder)
  const initial = Math.atan2(rest.head.x - rest.shoulder.x, rest.head.y - rest.shoulder.y)
  const rotation =
    initial + (-Math.acos((0.224 - floor) / length) - initial) * ease(0.092, 0.73, t) ** 1.2
  const headY = 0.224 + 0.022 * bounce(0.73, 0.841) + 0.004 * bounce(0.841, 0.91)
  const contact = -Math.acos(clamp((headY - shoulder.y) / length))
  const angle = rotation + (contact - rotation) * ease(0.593, 0.73, t)
  const gaze = rest.gaze + angle - initial
  const head = shoulder
    .clone()
    .add(
      new Vector3(
        length * Math.sin(angle) * Math.cos(yaw),
        length * Math.cos(angle),
        length * Math.sin(angle) * Math.sin(yaw),
      ),
    )
  const knot = neck.clone().add(new Vector3(-0.121, 0.012, 0.057))
  const legs = rest.legs.map((leg, i) => {
    const s = i ? 1 : -1
    const socket = hip.clone()
    socket.z += s * 0.046
    const sweep = i ? ease(0.14, 0.751, t) : ease(0.424, 0.792, t)
    const ankle = leg.ankle
      .clone()
      .lerp(i ? new Vector3(0.613, heel, 0.218) : new Vector3(0.46, heel, -0.348), sweep)
    const arc = i ? beat(t, 0.232, 0.528, 0.592, 0.828) : beat(t, 0.424, 0.582, 0.617, 0.786)
    ankle.y += i
      ? 0.408 * arc + 0.031 * bounce(0.828, 0.895)
      : 0.117 * arc + 0.014 * bounce(0.786, 0.884)
    const tilt = (i ? 0.869 : 0.533) * arc
    const toe = ankle
      .clone()
      .add(new Vector3(0.125 * Math.cos(tilt), -0.009 + 0.125 * Math.sin(tilt), s * 0.019))
    const pole = new Vector3(1, 0.044, s * 0.259).lerp(
      new Vector3(-0.08, i ? 0.145 : 0.48, s),
      ease(0.14, i ? 0.372 : 0.604, t),
    )
    if (i) pole.y += 0.59 * beat(t, 0.207, 0.379, 0.451, 0.67)
    const knee = joint(socket, ankle, pole, 0.45)
    return { socket, knee, ankle, toe }
  })
  const arms = rest.arms.map((arm, i) => {
    const s = i ? 1 : -1
    const release = ease(0.085, i ? 0.669 : 0.567, t)
    const start = arm.start
      .clone()
      .sub(rest.shoulder)
      .lerp(new Vector3(0, 0.004, s * 0.097), release)
      .add(shoulder)
    const delta = arm.wrist.clone().sub(arm.start)
    const pole = arm.elbow.clone().sub(arm.start).addScaledVector(delta, -0.5).normalize()
    const palm = 0.064 * g - floor - 0.004
    delta.lerp(i ? new Vector3(0.489, palm, 0.364) : new Vector3(-0.438, palm, -0.418), release)
    delta.y += 0.074 * beat(t, 0.111, 0.345, 0.398, 0.596)
    if (i) {
      const swing = beat(t, 0.163, 0.417, 0.497, 0.723)
      delta.x -= 0.16 * swing
      delta.y += 0.39 * swing
      delta.z += 0.081 * swing
    }
    const wrist = start.clone().add(delta)
    wrist.y = Math.max(0.064 * g, wrist.y)
    pole.lerp(new Vector3(-delta.z, 0, delta.x).normalize(), release)
    const elbow = joint(start, wrist, pole, 0.331)
    return { start, elbow, wrist }
  })
  return {
    ...rest,
    hip,
    shoulder,
    neck,
    head,
    knot,
    legs,
    arms,
    lean,
    gaze,
    updraft: 0.3 * beat(t, 0.151, 0.426, 0.524, 0.793),
    wind: 0.28 * beat(t, 0.106, 0.483, 0.544, 0.81),
    recoil: 0.31 * beat(t, 0.259, 0.488, 0.53, 0.683) - 0.135 * beat(t, 0.553, 0.701, 0.714, 0.91),
  }
}

// The stunt cues all start and end on the same role-specific idle drawing.
// Distances here describe the key silhouettes. Between them the same
// two-link solver as the walk cycle keeps every elbow and knee on model.
// Only internal sampling reads these templates. Returned poses have
// their own mutable joints, including the exact idle frame at a cut.
const idleDrawings: Partial<Record<Role, RigPose>> = {}
const corkscrew = new Vector3(-0.247, 0.228, -0.942).normalize()
function stunt(action: Stunt, rest: RigPose, t: number): RigPose {
  const hip = rest.hip.clone()
  const hands = rest.arms.map(({ start, wrist }) => wrist.clone().sub(start))
  const feet = rest.legs.map(({ ankle }) => ankle.clone())
  const angles = [0, 0],
    poles = [new Vector3(1, 0.044, -0.259), new Vector3(1, 0.044, 0.259)]
  const target = new Vector3()
  let lean = rest.lean,
    gaze = rest.gaze,
    lift = 0,
    wind = 0,
    recoil = 0,
    updraft = 0,
    turn = 0,
    arch = 0
  const beatAt = (a: number, b: number, c: number, d: number) => beat(t, a, b, c, d)
  const base = (w: number, x: number, height: number, pitch: number, look: number) => {
    hip.lerp(target.set(x, height, 0), w)
    lean += (pitch - lean) * w
    gaze += (look - gaze) * w
  }
  const hand = (i: number, w: number, x: number, y: number, depth: number) => {
    hands[i].lerp(target.set(x, y, i ? depth : -depth), w)
  }
  const foot = (i: number, w: number, x: number, y: number, depth: number, angle = 0) => {
    feet[i].lerp(target.set(x, y, i ? depth : -depth), w)
    angles[i] += (angle - angles[i]) * w
  }
  const airborne = action === 'spin' || action === 'rebound'
  if (airborne) {
    const spinning = action === 'spin'
    const gather = beatAt(0, 0.115, 0.138, 0.26)
    const land = beatAt(0.71, 0.854, 0.872, 1)
    const travel = clamp((t - 0.155) / 0.67)
    // Round the takeoff and landing until their velocities meet the ground.
    const u = travel * (1 - travel) * 4
    lift = (spinning ? 1.013 : 0.683) * u * u * (2 - u)
    const open = beatAt(0.159, 0.345, 0.605, 0.821)
    base(gather, -0.114, 0.557, 0.668, 0.395)
    base(land, 0.043, 0.481, 0.823, 0.423)
    hand(0, gather, -0.562, -0.171, 0.177)
    hand(1, gather, 0.092, -0.467, 0.343)
    hand(0, land, -0.506, -0.158, 0.236)
    hand(1, land, 0.347, -0.402, 0.307)
    if (spinning) {
      // A single oblique rotation of the solved actor preserves all bone
      // lengths and carries the hands in and out of the picture plane.
      turn = tau * ease(0.18, 0.82, t)
      const fold = beatAt(0.312, 0.476, 0.541, 0.707)
      base(open, 0.013, 0.803, 0.389, 0.262)
      foot(0, open, 0.479, 0.577, 0.273, -0.291)
      foot(1, open, -0.61, 0.298, 0.205, -0.763)
      foot(0, fold, 0.406, 0.551, 0.173, -0.572)
      foot(1, fold, -0.431, 0.686, 0.334, -1.207)
      hand(0, open, -0.562, -0.217, 0.214)
      hand(1, open, 0.471, 0.231, 0.352)
      hand(0, fold, -0.527, 0.28, 0.144)
      hand(1, fold, 0.61, -0.13, 0.071)
      hand(1, beatAt(0.498, 0.599, 0.66, 0.778), 0.542, -0.243, 0.205)
      recoil = -0.326 * Math.sin(turn) + 0.505 * fold
      wind = 0.834 * open + 0.413 * land
      updraft = 0.322 * open + 0.483 * land
    } else {
      // The hips describe a shallow leading arc. The hands, face and toes
      // hang for successive beats before the silhouette uncoils.
      const float = beatAt(0.202, 0.382, 0.572, 0.778)
      arch = open
      const follow = beatAt(0.269, 0.46, 0.61, 0.812)
      base(open, 0.148, 0.765, -0.849, -0.81)
      base(float, 0.18, 0.801, -1.073, -1.497)
      foot(0, open, -0.253, 0.198, 0.275, -0.968)
      foot(1, follow, -0.596, 0.514, 0.237, -1.157)
      hand(0, float, 0.212, 0.532, 0.253)
      hands[0].y -= 0.898 * float * (1 - float)
      hands[0].x += 1.03 * float * (1 - float)
      hand(1, open, 0.511, 0.164, 0.311)
      hand(1, follow, 0.563, 0.128, 0.241)
      recoil = 0.436 * beatAt(0.143, 0.298, 0.373, 0.645) - 0.338 * beatAt(0.507, 0.732, 0.755, 0.946)
      wind = 0.339 * open + 0.547 * land
      updraft = 0.48 * open + 0.31 * land
    }
  } else if (action === 'snap') {
    const load = beatAt(0, 0.218, 0.251, 0.407)
    const flash = beatAt(0.256, 0.421, 0.49, 0.672)
    const recoilPose = beatAt(0.492, 0.644, 0.668, 0.886)
    const settle = beatAt(0.698, 0.828, 0.836, 1)
    base(load, -0.158, 0.563, -0.285, -0.029)
    base(flash, 0.168, 0.605, 0.974, 0.322)
    base(recoilPose, -0.041, 0.742, -0.226, 0.022)
    base(settle, 0.022, 0.743, 0.379, 0.189)
    hand(0, load, -0.373, -0.288, 0.314)
    hand(1, load, 0.105, -0.099, 0.378)
    hand(0, flash, -0.573, 0.098, 0.209)
    hand(1, flash, 0.641, 0.026, 0.13)
    hand(0, recoilPose, -0.368, -0.351, 0.176)
    hand(1, recoilPose, 0.353, 0.176, 0.318)
    foot(0, flash, 0.589, heel, 0.134)
    foot(1, flash, -0.511, 0.163, 0.18, -0.639)
    poles[1].z += 0.44 * flash
    wind = 0.939 * flash + 0.329 * recoilPose
    recoil = -0.475 * load + 0.539 * flash - 0.297 * recoilPose
    updraft = 0.178 * load + 0.282 * recoilPose
  } else {
    const lead = beatAt(0, 0.119, 0.133, 0.28)
    const slide = beatAt(0.092, 0.282, 0.678, 0.958)
    const drag = beatAt(0.159, 0.352, 0.579, 0.849)
    const settle = beatAt(0.696, 0.86, 0.872, 1)
    base(lead, -0.043, 0.68, 0.542, 0.358)
    base(slide, -0.008, 0.312, -0.318, -0.035)
    base(drag, -0.028, 0.226, -0.425, -0.072)
    base(settle, -0.061, 0.6, 0.373, 0.26)
    foot(0, slide, 0.829, heel, 0.164, 0.251)
    foot(1, slide, -0.273, heel, 0.251)
    poles[1].lerp(new Vector3(0.415, 0.137, 1.016), slide)
    poles[0].lerp(new Vector3(0.067, 1, -0.364), slide)
    hand(0, slide, -0.467, -0.379, 0.219)
    hand(0, drag, -0.408, -0.511, 0.086)
    hand(1, slide, 0.422, 0.098, 0.279)
    hand(1, drag, 0.49, 0.036, 0.21)
    wind = 0.903 * slide
    updraft = 0.402 * lead + 0.262 * drag
    recoil = 0.344 * lead - 0.249 * drag + 0.237 * settle
  }
  // Cap the height against the current foot separation before launch.
  for (const [i, ankle] of feet.entries()) {
    const reach = (hip.x - ankle.x) ** 2 + (hip.z + (i ? 1 : -1) * 0.046 - ankle.z) ** 2
    hip.y = Math.min(hip.y, ankle.y + Math.sqrt(Math.max(0, 0.894 ** 2 - reach)))
  }
  hip.y += lift
  const shoulder = hip.clone().add(new Vector3(0.446 * Math.sin(lean), 0.446 * Math.cos(lean), 0))
  const neck = shoulder.clone().add(new Vector3(0.052 * Math.sin(lean), 0.052 * Math.cos(lean), 0))
  const head = neck.clone().add(new Vector3(0.267 * Math.sin(gaze) + 0.038, 0.256 * Math.cos(gaze), 0))
  if (arch) {
    const length = head.distanceTo(shoulder)
    head
      .sub(shoulder)
      .setLength(length + (0.317 - length) * arch)
      .add(shoulder)
  }
  const legs = feet.map((ankle, i) => {
    const s = i ? 1 : -1
    ankle.y += lift
    const socket = hip.clone()
    socket.z += s * 0.046
    const toe = ankle
      .clone()
      .add(new Vector3(0.125 * Math.cos(angles[i]), -0.009 + 0.125 * Math.sin(angles[i]), s * 0.019))
    toe.y = Math.max(0.055, toe.y)
    const knee = joint(socket, ankle, poles[i], 0.45)
    return { socket, knee, ankle, toe }
  })
  const arms = hands.map((delta, i) => {
    const s = i ? 1 : -1
    const start = shoulder.clone().add(new Vector3(s * 0.023, s * 0.011, s * 0.088))
    const wrist = start.clone().add(delta)
    const pole = new Vector3(delta.y, -delta.x, s * 0.424)
    if (action === 'snap' && i) pole.x -= 0.351 * beatAt(0, 0.218, 0.251, 0.407)
    const elbow = joint(start, wrist, pole, 0.331)
    return { start, elbow, wrist }
  })
  if (turn > 0 && turn < tau) {
    const rotation = new Quaternion().setFromAxisAngle(corkscrew, turn)
    const rotate = (v: Vector3) => v.sub(hip).applyQuaternion(rotation).add(hip)
    rotate(shoulder)
    rotate(neck)
    rotate(head)
    for (const l of legs) {
      rotate(l.socket)
      rotate(l.knee)
      rotate(l.ankle)
      rotate(l.toe)
    }
    for (const a of arms) {
      rotate(a.start)
      rotate(a.elbow)
      rotate(a.wrist)
    }
  }
  const knot = neck.clone().add(new Vector3(-0.121, 0.012, 0.057))
  const pose: RigPose = {
    ...rest,
    hip,
    shoulder,
    neck,
    head,
    knot,
    legs,
    arms,
    lean,
    gaze,
    lift,
    wind,
    updraft,
    recoil,
  }
  if (turn > 0 && turn < tau) pose.turn = turn
  return pose
}

export type Blend = { action: Action; phase: number; weight: number }

// Interpolate end effectors, then solve the elbows and knees again. This
// keeps bone lengths intact during the run, catch and get-away overlaps.
// For a hero running upstairs, steps counts four-tread bounds and replaces
// the gait clock. Place the root at (.996 * steps, .69 * steps), level.
// A run used as a blend target stays on the street gait for transitions.
export function samplePose(
  role: Role,
  action: Action,
  phase: number,
  power = 0,
  blend?: Blend,
  steps?: number,
): RigPose {
  if (blend && blend.weight > 0) {
    const b = samplePose(role, blend.action, blend.phase, power)
    if (blend.weight >= 1) return b
    const a = samplePose(role, action, phase, power, undefined, steps)
    const w = blend.weight
    for (const k of ['hip', 'shoulder', 'neck', 'head', 'knot'] as const) a[k].lerp(b[k], w)
    for (const k of ['lean', 'gaze', 'lift', 'wind', 'updraft', 'recoil', 'frontal', 'sway'] as const)
      a[k] += (b[k] - a[k]) * w
    for (let i = 0; i < 2; i++) {
      const arm = a.arms[i],
        leg = a.legs[i],
        f = b.arms[i],
        g = b.legs[i]
      arm.start.lerp(f.start, w)
      arm.wrist.lerp(f.wrist, w)
      leg.socket.lerp(g.socket, w)
      leg.ankle.lerp(g.ankle, w)
      leg.toe.lerp(g.toe, w)
      arm.elbow = joint(arm.start, arm.wrist, arm.elbow.lerp(f.elbow, w).sub(arm.start), 0.331)
      leg.knee = joint(leg.socket, leg.ankle, leg.knee.lerp(g.knee, w).sub(leg.socket), 0.45)
    }
    return a
  }
  if (action === 'spin' || action === 'snap' || action === 'skid' || action === 'rebound') {
    const t = phase - Math.floor(phase)
    if (!t) return sampleCycle(role, 'idle', 0, power)
    const rest = (idleDrawings[role] ??= sampleCycle(role, 'idle', 0))
    return stunt(action, rest, t)
  }
  if (action !== 'fall' && action !== 'rise') return sampleCycle(role, action, phase, power, steps)
  // Quantize the phase before reversing to avoid one-bit discrepancies
  // when the director samples the same instant from either end.
  const key = Math.round(clamp(phase) * 1e9)
  const t = (action === 'fall' ? key : 1e9 - key) / 1e9
  const rest = sampleCycle(role, 'idle', 0, power)
  return t === 0 ? rest : topple(role, rest, t)
}
