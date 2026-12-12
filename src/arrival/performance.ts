// The first car stops with its first pair of doors at x=10.365. The yellow
// tactile strip ends at z=11.52. All the foot marks below are in world metres.
import { Vector3 } from 'three'
import { sampleTrain, carLength } from '../diorama/paths.js'
import { clamp } from '../studio/tracks'

export const platform = -6.757
export const carFloor = -6.738
export const doorX = 12.3 - carLength * 0.125
export const service = { speed: 1.48, phase: -1.55 }
export const frameRate = 60
export const duration = 18
const PI = Math.PI,
  rad = PI / 180
export const ease = (a: number, b: number, t: number) => {
  const u = clamp((t - a) / (b - a), 0, 1)
  return u * u * (3 - 2 * u)
}
export const accent = (t: number, start: number, peak: number, end: number) =>
  ease(start, peak, t) * (1 - ease(peak, end, t))
const fwd = (angle: number) => new Vector3(Math.cos(angle), 0, -Math.sin(angle))
const lateral = (angle: number) => new Vector3(Math.sin(angle), 0, Math.cos(angle))
// The tactile panel is 8 mm above the tile. The thresholds blend only
// where a sole is already clear of the ground, never under a held shoe.
const floorHeight = (z: number) =>
  platform + 0.008 * ease(10.906, 11.014, z) + (carFloor - platform - 0.008) * ease(11.517, 11.682, z)

type Plant = { x: number; z: number; yaw: number }
const mark = (x: number, z: number, yaw: number) => ({ x, z, yaw: yaw * rad })
const initial: [Plant, Plant] = [mark(10.24, 12.29, 103), mark(10.49, 12.04, 79)]
// A lift only affects one foot. The other remains in world space even if
// the body twists, the scarf drags or the camera changes direction.
export const steps = [
  // Left foot crosses the gap. Drive the second stride from the back leg.
  [7.05, 7.71, 0, 10.245, 11.34, 92, 0.163],
  [7.765, 8.29, 1, 10.56, 10.68, 71, 0.157],
  [8.36, 8.87, 0, 10.45, 10.04, 119, 0.139],
  [8.93, 9.49, 1, 10.92, 9.743, 142, 0.118],
  // Break the pose at the shoulders, pivot, then walk to the stairs.
  [12.69, 13.245, 0, 10.59, 9.665, 53, 0.086],
  [13.32, 13.925, 1, 11.298, 9.98, -3, 0.127],
  [14.0, 14.475, 0, 11.941, 9.554, 12, 0.132],
  [14.54, 15.015, 1, 12.616, 9.603, 4, 0.132],
  [15.075, 15.54, 0, 13.281, 9.189, 22, 0.135],
  [15.605, 16.065, 1, 13.958, 9.051, 18, 0.136],
  [16.125, 16.59, 0, 14.597, 8.626, 28, 0.134],
  [16.65, 17.114, 1, 15.306, 8.56, 10, 0.128],
  [17.179, 17.637, 0, 15.962, 8.181, 11, 0.132],
  [17.695, 18.16, 1, 16.691, 8.278, -3, 0.133],
  [18.23, 18.687, 0, 17.425, 7.994, 10, 0.131],
  [18.75, 19.22, 1, 18.12, 8.212, -5, 0.133],
  [19.285, 19.77, 0, 18.78, 8.02, 6, 0.128],
] as const

const contacts = [initial]
for (const [, , foot, x, z, degrees] of steps) {
  const feet = [...contacts.at(-1)!] as [Plant, Plant]
  feet[foot] = mark(x, z, degrees)
  contacts.push(feet)
}
const centres = contacts.map(([a, b], index) => {
  const t = index === 0 ? 6.963 : steps[index - 1][1] + 0.028
  return { x: (a.x + b.x) * 0.5, z: (a.z + b.z) * 0.5, t }
})
// Smooth centre of mass through double support, with zero velocity in the
// long hold. The two sides of the pause must not share a tangent.
centres.splice(5, 0, { ...centres[4], t: 12.658 })
function centre(t: number) {
  const i = centres.findIndex((p) => p.t >= t)
  if (i < 0) return centres.at(-1)!
  if (i === 0) return centres[0]
  const a = centres[i - 1],
    b = centres[i],
    before = centres[i - 2] ?? a,
    after = centres[i + 1] ?? b
  if (a.x === b.x && a.z === b.z) return a
  const h = b.t - a.t,
    u = (t - a.t) / h
  const component = (key: 'x' | 'z') => {
    const v0 = before[key] === a[key] ? 0 : (b[key] - before[key]) / (b.t - before.t)
    const v1 = after[key] === b[key] ? 0 : (after[key] - a[key]) / (after.t - a.t)
    return a[key] + (b[key] - a[key]) * u * u * (3 - 2 * u) + h * u * (1 - u) * ((1 - u) * v0 - u * v1)
  }
  return { x: component('x'), z: component('z') }
}
export function direction(t: number) {
  const angle =
    94 -
    13 * ease(6.72, 7.955, t) +
    83 * ease(8.06, 9.55, t) +
    7 * ease(10.15, 11.53, t) -
    12 * ease(12.1, 12.66, t) -
    96 * ease(12.63, 13.35, t) -
    54 * ease(13.16, 13.96, t) +
    16 * ease(14.55, 16.14, t) -
    23 * ease(16.34, 17.9, t)
  return angle * rad
}
export function blocking(t: number) {
  const pos = centre(t)
  const trainX = t < 6.2 ? sampleTrain(Math.max(-1.55, t * service.speed + service.phase)).x - 12.3 : 0
  // Transfer the pivot before first contact. The two feet can now
  // straddle the car and the raised strip without dragging a planted toe.
  const y = carFloor - (carFloor - platform) * ease(7.23, 7.665, t)
  return { x: pos.x + trainX, y, z: pos.z, yaw: direction(t) }
}
function footPose(t: number, index: number, origin: ReturnType<typeof blocking>) {
  let plant = initial[index]
  let lift = 0,
    tilt = 0,
    progress = 0
  for (let i = 0; i < steps.length; i++) {
    const [start, end, foot, , , , height] = steps[i]
    if (start > t) break
    if (foot !== index) continue
    const next = contacts[i + 1][index]
    if (t < end) {
      const u = (t - start) / (end - start)
      const w = u * u * u * (10 + u * (-15 + 6 * u))
      const delta = next.yaw - plant.yaw
      const arc = Math.sin(PI * u) ** 2
      const outward = (index === 1 ? 1 : -1) * 0.05 * arc
      plant = {
        x: plant.x + (next.x - plant.x) * w + outward * Math.sin(origin.yaw),
        z: plant.z + (next.z - plant.z) * w + outward * Math.cos(origin.yaw),
        yaw: plant.yaw + delta * ease(0.08, 0.9, u),
      }
      // Zero lateral and vertical speed at the contact ends. The shoe
      // rolls heel-first, then points through the arc before landing.
      lift = height * arc * (1 + 0.18 * Math.cos(PI * u))
      tilt =
        -0.47 * Math.min(1, height / 0.145) * accent(u, 0.024, 0.267, 0.715) +
        0.18 * accent(u, 0.67, 0.842, 1)
      progress = arc
      break
    }
    plant = next
  }
  const ground = floorHeight(plant.z) - origin.y
  const ankle = new Vector3(plant.x - centre(t).x, ground + 0.064 + lift, plant.z - origin.z)
  const toe = ankle.clone().addScaledVector(fwd(plant.yaw), 0.125 * Math.cos(tilt))
  toe.y = ground + 0.055 + Math.max(0, lift + 0.125 * Math.sin(tilt))
  return { ankle, toe, ground, progress, yaw: plant.yaw, planted: progress === 0 }
}
function bend(a: Vector3, b: Vector3, pole: Vector3, length: number) {
  const line = b.clone().sub(a)
  const span = line.length()
  line.normalize()
  const height = Math.sqrt(Math.max(0.00016, length * length - 0.25 * span * span))
  const normal = pole.clone().addScaledVector(line, -pole.dot(line)).normalize()
  return a.clone().lerp(b, 0.5).addScaledVector(normal, height)
}

// The centre of mass starts lowering before the next heel contact. Constrain
// it against both feet over a short horizon, then smooth the feasible heights.
// Solving this once avoids knee pops when an extended leg changes support.
const hz = 120
const heights: number[] = [],
  counterSwing: number[] = []
function buildHeightGuide() {
  const limits: number[] = [],
    strides: number[] = []
  for (let n = 0; n <= (duration + 2) * hz; n++) {
    const t = n / hz
    const origin = blocking(t),
      side = lateral(origin.yaw)
    const feet = [footPose(t, 0, origin), footPose(t, 1, origin)]
    strides.push(feet[1].ankle.clone().sub(feet[0].ankle).dot(fwd(origin.yaw)))
    const sway = 0.04 * (feet[0].progress - feet[1].progress)
    const walking = Math.max(feet[0].progress, feet[1].progress)
    const target =
      0.891 +
      0.048 * walking -
      0.032 * accent(t, 6.68, 7.01, 7.52) -
      0.026 * accent(t, 9.18, 9.58, 10.12) -
      0.043 * accent(t, 12.45, 12.84, 13.72) +
      0.0045 * Math.sin(3 * t)
    let top = target
    for (const [i, foot] of feet.entries()) {
      const root = side.clone().multiplyScalar(sway + (i === 0 ? -1 : 1) * 0.041)
      const span2 = (foot.ankle.x - root.x) ** 2 + (foot.ankle.z - root.z) ** 2
      top = Math.min(top, foot.ankle.y + Math.sqrt(Math.max(0, 0.881 ** 2 - span2)))
    }
    limits.push(top)
  }
  const ceiling = limits.map((height, i) => {
    for (let n = Math.max(0, i - 26); n < Math.min(limits.length, i + 27); n++)
      height = Math.min(height, limits[n] + 4.62 * ((i - n) / hz) ** 2)
    return height
  })
  for (let i = 0; i < ceiling.length; i++) {
    let sum = 0,
      total = 0
    for (let n = -17; n <= 17; n++) {
      const weight = Math.exp(-0.5 * (n / 6.38) ** 2)
      sum += weight * ceiling[clamp(i + n, 0, ceiling.length - 1)]
      total += weight
    }
    heights.push(sum / total)
    // The shoulder swing trails the changing support by a fraction of a step.
    let rotation = 0,
      weights = 0
    for (let n = -28; n <= 28; n++) {
      const weight = Math.exp(-0.5 * (n / 9.3) ** 2)
      rotation += weight * strides[clamp(i - 5 + n, 0, strides.length - 1)]
      weights += weight
    }
    counterSwing.push(rotation / weights)
  }
}
function guide(t: number, values: number[]) {
  if (!heights.length) buildHeightGuide()
  // A fractional shutter can straddle these samples, including the rig
  // handoff. Carry one tangent across each value for continuous velocity.
  const f = clamp(t, 0, duration + 2) * hz,
    n = Math.min(Math.floor(f), values.length - 2)
  const u = f - n,
    a = values[n],
    b = values[n + 1]
  const start = (b - (values[n - 1] ?? a)) * 0.5,
    end = ((values[n + 2] ?? b) - a) * 0.5
  return a + (b - a) * u * u * (3 - 2 * u) + u * (1 - u) * ((1 - u) * start - u * end)
}

// All bone centres are relative to the actor's ground pivot, expressed along
// world axes. Cast keys transform the complete performance about that pivot.
export function perform(t: number) {
  const origin = blocking(t),
    angle = origin.yaw
  const feet = [footPose(t, 0, origin), footPose(t, 1, origin)]
  const forward = fwd(angle),
    side = lateral(angle)
  const walking = Math.max(feet[0].progress, feet[1].progress)
  const stride = guide(t, counterSwing)
  const sway = 0.04 * (feet[0].progress - feet[1].progress)
  const hip = side.clone().multiplyScalar(sway).setY(guide(t, heights))
  const rise = 0.007 * Math.cos(t * 2.9)
  const braking = accent(t, 3.8, 5.25, 6.21)
  const gesture = ease(9.49, 10.31, t) * (1 - ease(11.38, 12.28, t))
  const leadTurn = accent(t, 12.24, 12.91, 13.88)
  const torsoYaw = angle - 0.245 * stride - 0.53 * leadTurn + 0.09 * gesture
  const facing = fwd(torsoYaw),
    across = lateral(torsoYaw)
  const bendForward =
    0.022 + 0.062 * accent(t, 6.47, 7.26, 9.76) + 0.032 * ease(13.18, 14.08, t) + 0.041 * leadTurn
  const shoulder = hip
    .clone()
    .addScaledVector(facing, bendForward)
    .addScaledVector(across, -0.26 * sway)
  shoulder.y += 0.441 + rise
  shoulder.x += 0.049 * braking
  const neck = shoulder.clone().addScaledVector(facing, 0.016)
  neck.y += 0.048
  const look = torsoYaw - 0.51 * accent(t, 11.82, 12.56, 13.39)
  const head = neck
    .clone()
    .addScaledVector(fwd(look), 0.035 + 0.046 * accent(t, 6.2, 7.05, 8.25) + 0.052 * gesture)
  head.y += 0.251 - 0.035 * gesture - 0.024 * accent(t, 6.67, 7.18, 7.73) + 0.007 * Math.sin(t * 2.67)
  const knot = neck.clone().addScaledVector(facing, -0.114).addScaledVector(across, 0.07)
  knot.y += 0.02
  const legs = feet.map(({ ankle, toe, ground, planted, yaw }, i) => {
    const sign = i === 0 ? -1 : 1
    const socket = hip.clone().addScaledVector(side, sign * 0.041)
    // The rear shoe passes across the old line of travel during the
    // quarter turn. Open the knees briefly to clear the planted leg.
    const spacing = 0.24 + 0.164 * accent(t, 8.82, 9.138, 9.398)
    const pole = forward
      .clone()
      .addScaledVector(fwd(yaw), 0.35)
      .addScaledVector(side, sign * spacing)
    const knee = bend(socket, ankle, pole, 0.45)
    return { socket, knee, ankle, toe, ground, planted }
  })
  const hold = ease(8.7, 9.67, t) * (1 - ease(12.55, 13.43, t))
  const arms = feet.map((_, i) => {
    const sign = i === 0 ? -1 : 1
    const start = shoulder.clone().addScaledVector(across, sign * 0.086)
    start.y += sign * 0.015 * stride
    const reach = -sign * 0.467 * Math.tanh(1.39 * stride) + sign * 0.167 * hold
    const stepForward = 0.068 + 0.024 * Math.sin(t * 2.9)
    const spread = 0.161 + 0.064 * walking + 0.037 * leadTurn
    const depth = stepForward + reach
    const wrist = start
      .clone()
      .addScaledVector(facing, depth)
      .addScaledVector(across, sign * spread)
    wrist.y -= Math.sqrt(Math.max(0.076, 0.624 ** 2 - depth ** 2 - spread ** 2))
    const pole = facing
      .clone()
      .negate()
      .addScaledVector(across, sign * 0.93)
    // The hand catches the lower fold of the scarf during the close-up.
    if (i === 1) {
      const grasp = neck.clone().addScaledVector(facing, 0.135).addScaledVector(across, 0.112)
      grasp.y += -0.074 - 0.022 * accent(t, 10.25, 10.68, 11.2)
      const path = gesture * (1 - gesture) * 4
      wrist
        .lerp(grasp, gesture)
        .addScaledVector(facing, 0.21 * path)
        .addScaledVector(across, 0.067 * path)
      pole.lerp(new Vector3(0, -1, 0).addScaledVector(across, 0.32), gesture)
    }
    const elbow = bend(start, wrist, pole, 0.331)
    return { start, elbow, wrist }
  })
  return { origin, head, neck, knot, hip, shoulder, legs, arms, angle, torsoYaw, gesture }
}
export type PerformancePose = ReturnType<typeof perform>
