import { Vector3 } from 'three'
import {
  clamp,
  ease,
  proportions,
  samplePose,
  type Action,
  type RigPose,
  type Role,
} from '../battle/cast-motion'
import type { Performer } from '../battle/company'
import type { Key } from '../silk/patterns'
import type { Vec3 } from '../studio/tracks'

// All the paths in the long take use the same time-parameterised Hermite
// curve. A weighted harmonic tangent cannot throw a foot or a camera beyond
// its key, even across a two-frame pause next to a long approach.
export type Row = readonly [number, ...number[]]
export function spline(rows: readonly Row[], endpoints: 'rest' | 'through' = 'rest') {
  // A reversed pair skips the intervening pose on seek. Catch it when
  // loading the drawings, before the jump is hidden by a shutter sample.
  if (rows.length < 2) throw new RangeError('A motion path needs two or more keys')
  for (const [i, row] of rows.entries()) {
    if (row.length !== rows[0].length || !row.every(Number.isFinite))
      throw new RangeError(`Invalid motion key ${i} at ${row[0]}s`)
    if (i && row[0] <= rows[i - 1][0])
      throw new RangeError(`Motion keys must increase in time (${rows[i - 1][0]}s then ${row[0]}s)`)
  }
  const last = rows.length - 1
  const slopes = rows.map((row, i) =>
    row.map((v, k) => {
      const l = rows[i - 1],
        r = rows[i + 1]
      if (!k) return 1
      if (!l) return endpoints === 'through' ? (r[k] - v) / (r[0] - row[0]) : 0
      if (!r) return endpoints === 'through' ? (v - l[k]) / (row[0] - l[0]) : 0
      const a = row[0] - l[0],
        b = r[0] - row[0]
      const before = (v - l[k]) / a,
        after = (r[k] - v) / b
      return before * after > 0 ? (3 * (a + b)) / ((a + 2 * b) / before + (2 * a + b) / after) : 0
    }),
  )
  return (time: number) => {
    const i = Math.max(
      0,
      Math.min(
        last - 1,
        rows.findLastIndex((r) => r[0] <= time),
      ),
    )
    const a = rows[i],
      b = rows[i + 1],
      h = b[0] - a[0]
    const u = clamp((time - a[0]) / h),
      v = 1 - u
    const out: number[] = []
    for (let k = 1; k < a.length; k++) {
      out.push(
        (1 + 2 * u) * v * v * a[k] +
          (1 + 2 * v) * u * u * b[k] +
          h * u * v * (slopes[i][k] * v - slopes[i + 1][k] * u),
      )
    }
    return out
  }
}

// Second, lens xyz, target xyz, vertical field of view, roll, blur.
// Linking the camera path independently of the cue list lets the user
// change any shot duration in the boards without inserting a camera cut.
export type LensKey = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
]
export function lens(keys: readonly LensKey[], ends: 'rest' | 'through' = 'rest') {
  const path = spline(keys, ends)
  return (time: number) => {
    const [x, y, z, tx, ty, tz, fov, roll, blur] = path(time)
    return { position: [x, y, z] as Vec3, target: [tx, ty, tz] as Vec3, fov, roll, blur }
  }
}
export type Lens = ReturnType<ReturnType<typeof lens>>
export type Impulse = readonly [at: number, strength: number, direction?: number]

// Let the camera follow the blow a fraction after contact. Each kick
// starts and settles at zero velocity. Several fast footfalls add to
// one another without interrupting the decay of the previous movement.
export function recoil(shot: Lens, time: number, marks: readonly Impulse[]) {
  let pan = 0,
    tilt = 0,
    cant = 0
  for (const [at, gain, sign = 1] of marks) {
    const t = time - at
    if (t <= 0 || t >= 0.542) continue
    const amplitude = gain * ease(0, 0.026, t) * (1 - ease(0.334, 0.542, t)) * Math.exp(-7.23 * t)
    pan += sign * amplitude * (0.016 * Math.sin(61 * t) + 0.0053 * Math.cos(102 * t))
    tilt += amplitude * 0.028 * Math.sin(51 * t + 0.176)
    cant += sign * amplitude * 1.22 * Math.sin(34 * t)
  }
  if (!pan && !tilt && !cant) return shot
  // Express travel as a fraction of picture height in the local lens
  // plane. A drop into the cutaway should not change apparent weight.
  const forward = new Vector3(...shot.target).sub(new Vector3(...shot.position))
  const height = 2 * forward.length() * Math.tan((shot.fov * Math.PI) / 360)
  const right = new Vector3(-forward.z, 0, forward.x).normalize()
  const up = right.clone().cross(forward).normalize()
  const focus = new Vector3(...shot.target)
    .addScaledVector(right, pan * height)
    .addScaledVector(up, tilt * height)
  return { ...shot, target: focus.toArray(), roll: shot.roll + cant }
}

type Director = {
  dolly: (position: Vec3, target: Vec3, fov: number, roll: number, blur: number) => void
}
export function frameWith(d: Director, c: Lens) {
  d.dolly(c.position, c.target, c.fov, c.roll, c.blur)
}
export function cameraKey(time: number, c: Lens): LensKey {
  return [time, ...c.position, ...c.target, c.fov, c.roll, c.blur]
}

export function motion(action: Action, phase: number, into?: Action, at = 0, weight = 0): Key {
  if (!into || weight <= 0) return { action, phase }
  if (weight >= 1) return { action: into, phase: at }
  return { action, phase, blend: { action: into, phase: at, weight } }
}

export function drawing(key: Key, role: Role = 'hero') {
  return key.drawing ?? samplePose(role, key.action, key.phase, key.power, key.blend)
}

// A blend between independently posed figures, e.g. a tread-bound toe and
// the last flat stride. Re-solve both two-segment chains around the blended
// pole to avoid the shortening that a linear blend of baked joints produces.
export function joint(a: Vector3, b: Vector3, pole: Vector3, r: number) {
  const axis = b.clone().sub(a)
  const h = Math.sqrt(Math.max(0, r * r - axis.lengthSq() * 0.25))
  axis.normalize()
  const n = pole.clone().sub(a)
  n.addScaledVector(axis, -n.dot(axis))
  if (n.lengthSq() < 1e-8) n.set(0, 0, 1).cross(axis)
  return n.setLength(h).addScaledVector(a, 0.5).addScaledVector(b, 0.5)
}

export function bridge(a: RigPose, b: RigPose, w: number) {
  if (w <= 0) return a
  if (w >= 1) return b
  for (const name of ['head', 'neck', 'shoulder', 'hip', 'knot'] as const) a[name].lerp(b[name], w)
  for (const name of ['lean', 'gaze', 'lift', 'wind', 'updraft', 'recoil', 'frontal', 'sway'] as const)
    a[name] += (b[name] - a[name]) * w
  for (const i of [0, 1]) {
    const f = a.legs[i],
      g = b.legs[i],
      h = a.arms[i],
      j = b.arms[i]
    f.socket.lerp(g.socket, w)
    f.ankle.lerp(g.ankle, w)
    f.toe.lerp(g.toe, w)
    h.start.lerp(j.start, w)
    h.wrist.lerp(j.wrist, w)
    f.knee = joint(f.socket, f.ankle, f.knee.lerp(g.knee, w), 0.45)
    h.elbow = joint(h.start, h.wrist, h.elbow.lerp(j.elbow, w), 0.331)
  }
  return a
}

// End-effector constraints are sampled in world space so the flare, reach
// and recoil refer to the same contact even on a reversed or fractional seek.
export function lockHands(lead: Performer, other: Performer, w: number, i: 0 | 1 = 1, j: 0 | 1 = 1) {
  const a = lead.armOrigin(i),
    b = other.armOrigin(j)
  const reach = (p: Performer) => 0.661 * proportions[p.role].scale * Math.abs(p.body.scale.y)
  const r = reach(lead),
    s = reach(other)
  const goal = a.clone().lerp(b, r / (r + s))
  const slack = Math.max(0, Math.min(r - a.distanceTo(goal), s - b.distanceTo(goal)))
  goal.y += Math.min(0.2, 0.6 * slack)
  goal.z += Math.min(0.058, 0.32 * slack)
  if (w > 0) {
    lead.grip(i, goal, w)
    other.grip(j, goal, w)
  }
  return goal
}

export function meet(lead: Performer, other: Performer, weight: number, side: 0 | 1 = 1) {
  const centre = other.sockets.core.getWorldPosition(new Vector3())
  const shoulder = lead.armOrigin(side)
  const goal = centre.clone().lerp(shoulder, 0.093)
  goal.z += 0.039
  if (weight > 0) lead.grip(side, goal, weight)
  return (side ? lead.sockets.right : lead.sockets.left).getWorldPosition(new Vector3())
}

export const gate = (t: number, start: number, peak: number, hold: number, end: number) =>
  ease(start, peak, t) * (1 - ease(hold, end, t))
export const atHit = (time: number, len = 0.062, back = 0.147) =>
  gate(time, -back, -0.016, len, len + back)
export { hitStop } from '../battle/cast-motion'
