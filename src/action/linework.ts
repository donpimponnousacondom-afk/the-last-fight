import { Vector3 } from 'three'
import { clamp, samplePose, type Role, type RigPose } from '../battle/cast-motion'
import type { Key } from '../silk/patterns'
import { bridge, drawing, joint, spline } from './motion'

// Key drawings on one continuous action plane. Feet and pelvis are
// measured from a common mark on the set. Wrist offsets follow the
// moving shoulder. Repeating a heel coordinate pins it to the floor,
// even when the director's root travels underneath the character.
export type Shoe = [heel: number, height?: number, pitch?: number, depth?: number]
export type Arm = [forward: number, lift: number, depth?: number]
export type Frame = [
  time: number,
  x: number,
  y: number,
  lean: number,
  gaze: number,
  far: Shoe,
  near: Shoe,
  left: Arm,
  right: Arm,
]

const limit = (h: number, r: number, w: number) => {
  const d = Math.max(0, w - Math.abs(h - r))
  return Math.min(h, r) - (d * d) / (4 * w)
}
function shoe([x, y = 0.064, angle = 0, z = 0.132]: Shoe) {
  return [x, y, angle, z]
}
function hand([x, y, z = 0.15]: Arm) {
  return [x, y, z]
}

// Constrain the bend, not the ink radius. Sliding the middle point on
// its exact hinge circle preserves both segment lengths in deep crouches.
export function aboveBoard(a: Vector3, b: Vector3, m: Vector3, side: number, height: number) {
  if (m.y >= height) return
  const centre = a.clone().lerp(b, 0.5)
  const axis = b.clone().sub(a).normalize()
  const up = new Vector3(0, 1, 0).addScaledVector(axis, -axis.y).normalize()
  const radius = centre.distanceTo(m)
  const h = Math.min(radius, Math.max(-radius, (height - centre.y) / Math.max(1e-6, up.y)))
  const outward = new Vector3().crossVectors(axis, up)
  const reach = Math.sqrt(Math.max(0, radius * radius - h * h))
  m.copy(centre)
    .addScaledVector(up, h)
    .addScaledVector(outward, side * Math.sign(outward.z || 1) * reach)
}
export function page(role: Role, frames: Frame[]) {
  const path = spline(
    frames.map(([t, x, y, l, g, a, b, c, d]) => [
      t,
      x,
      y,
      l,
      g,
      ...shoe(a),
      ...shoe(b),
      ...hand(c),
      ...hand(d),
    ]),
  )
  return (time: number, offset = 0): RigPose => {
    const v = path(time)
    const x = v[0] - offset,
      lean = v[2],
      gaze = v[3]
    let y = v[1]
    const p = samplePose(role, 'idle', 0)
    p.lean = lean
    p.gaze = gaze
    for (let i = 0; i < 2; i++) {
      const sign = i ? 1 : -1
      const k = 4 + 4 * i
      const leg = p.legs[i],
        angle = v[k + 2],
        z = sign * v[k + 3]
      leg.ankle.set(v[k] - offset, v[k + 1], z)
      leg.toe.set(
        leg.ankle.x + 0.125 * Math.cos(angle),
        Math.max(0.055, leg.ankle.y - 0.009 + 0.125 * Math.sin(angle)),
        z + sign * 0.019,
      )
      const reach = 0.894 ** 2 - (leg.ankle.x - x) ** 2 - (z - sign * 0.046) ** 2
      y = limit(y, leg.ankle.y + Math.sqrt(Math.max(0.001, reach)), 0.032)
    }
    p.hip.set(x, y, 0)
    p.shoulder.copy(p.hip).add(new Vector3(0.446 * Math.sin(lean), 0.446 * Math.cos(lean), 0))
    p.neck.copy(p.shoulder).add(new Vector3(0.052 * Math.sin(lean), 0.052 * Math.cos(lean), 0))
    p.head.copy(p.neck).add(new Vector3(0.038 + 0.267 * Math.sin(gaze), 0.256 * Math.cos(gaze), 0))
    p.knot.copy(p.neck).add(new Vector3(-0.121, 0.012, 0.057))
    for (let i = 0; i < 2; i++) {
      const sign = i ? 1 : -1
      const l = p.legs[i],
        a = p.arms[i]
      l.socket.set(x, y, sign * 0.046)
      const knee = new Vector3(y - l.ankle.y, l.ankle.x - x, sign * 0.16)
      l.knee = joint(l.socket, l.ankle, knee.add(l.socket), 0.45)
      aboveBoard(l.socket, l.ankle, l.knee, sign, 0.079)
      const k = 12 + i * 3
      a.start.copy(p.shoulder).add(new Vector3(sign * 0.023, sign * 0.011, sign * 0.088))
      a.wrist.set(v[k], v[k + 1], sign * v[k + 2])
      a.wrist.setLength(limit(a.wrist.length(), 0.656, 0.029))
      // The pole travels with the forearm. It cannot change sides
      // when the trailing hand passes under the shoulder.
      const pole = new Vector3(a.wrist.y, -a.wrist.x, sign * 0.298)
      a.wrist.add(a.start)
      a.elbow = joint(a.start, a.wrist, pole.add(a.start), 0.331)
      aboveBoard(a.start, a.wrist, a.elbow, sign, 0.066)
    }
    return p
  }
}

export function paintKey(key: Key, role: Role, pose: RigPose, weight = 1): Key {
  if (weight <= 0) return key
  return { ...key, drawing: weight >= 1 ? pose : bridge(drawing(key, role), pose, clamp(weight)) }
}
