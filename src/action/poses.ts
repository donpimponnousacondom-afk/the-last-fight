import { Vector3 } from 'three'
import { samplePose } from '../battle/cast-motion'
import type { Key } from '../silk/patterns'
import { bridge, drawing, gate, joint } from './motion'

// Silhouette drawings for the short accents in the take. Hip, tilt and
// gaze are independent of the two foot pins and two wrist offsets. A
// contact constraint may still retarget the near hand in world space.
type Foot = [x: number, y: number, angle: number]
type Hand = [x: number, y: number, z: number]
type Drawing = [
  hipX: number,
  hipY: number,
  lean: number,
  gaze: number,
  far: Foot,
  near: Foot,
  left: Hand,
  right: Hand,
]
const shapes = {
  // A low, long diagonal along the platform tiles.
  platform: [
    0.199,
    0.561,
    0.844,
    0.174,
    [0.582, 0.064, 0],
    [-0.518, 0.113, -0.404],
    [-0.349, -0.39, 0.24],
    [0.577, 0.096, 0.134],
  ],
  // The initial weight change compresses forward over the toe.
  load: [
    0.043,
    0.666,
    0.378,
    0.155,
    [0.481, 0.102, -0.207],
    [-0.292, 0.101, -0.201],
    [-0.556, -0.269, 0.207],
    [0.191, -0.24, 0.249],
  ],
  // Single long bounds cover the space between runners. At this speed
  // a distance-driven sprint would fit three extra steps into ten frames.
  gather: [
    0.134,
    0.761,
    0.693,
    0.042,
    [0.354, 0.243, -0.722],
    [-0.536, 0.441, -1.061],
    [-0.158, -0.443, 0.126],
    [0.08, -0.148, 0.35],
  ],
  skim: [
    0.094,
    0.632,
    1.016,
    0.208,
    [-0.482, 0.351, -1.077],
    [0.399, 0.309, -0.462],
    [0.384, -0.243, 0.194],
    [-0.509, -0.227, 0.214],
  ],
  // A distinct upright beat between the two low passes on the curb.
  high: [
    0.241,
    0.798,
    0.613,
    0.177,
    [0.445, 0.616, -0.813],
    [-0.168, 0.064, 0],
    [0.411, 0.063, 0.119],
    [-0.445, -0.371, 0.188],
  ],
  // The heel already leaves the road behind him at the last contact.
  bound: [
    0.193,
    0.659,
    0.901,
    -0.028,
    [0.508, 0.064, 0],
    [-0.471, 0.453, -0.971],
    [-0.514, 0.202, 0.193],
    [0.59, 0.061, 0.123],
  ],
  // The upper body runs ahead of the feet on the facade.
  reaching: [
    0.163,
    0.686,
    1.005,
    0.122,
    [0.477, 0.064, 0],
    [-0.499, 0.37, -0.773],
    [-0.569, -0.222, 0.123],
    [0.556, -0.145, 0.172],
  ],
  // A long upright recoil before the jump to the first steel bracket.
  rise: [
    0.209,
    0.731,
    0.719,
    -0.338,
    [0.524, 0.064, 0],
    [-0.302, 0.137, -0.274],
    [-0.315, -0.454, 0.132],
    [0.551, 0.046, 0.169],
  ],
  // A low planted finish. Let the rear heel slide and trail the sash.
  planted: [
    0.163,
    0.476,
    0.866,
    0.251,
    [0.571, 0.064, 0],
    [-0.591, 0.089, -0.159],
    [-0.446, -0.369, 0.181],
    [0.569, 0.153, 0.201],
  ],
} satisfies Record<string, Drawing>
export type Accent = keyof typeof shapes

export function silhouette(name: Accent) {
  const [x, y, lean, gaze, far, near, left, right] = shapes[name]
  const p = samplePose('hero', 'snap', 0.446)
  p.hip.set(x, y, 0)
  p.lean = lean
  p.gaze = gaze
  p.shoulder.copy(p.hip).add(new Vector3(0.446 * Math.sin(lean), 0.446 * Math.cos(lean), 0))
  p.neck.copy(p.shoulder).add(new Vector3(0.052 * Math.sin(lean), 0.052 * Math.cos(lean), 0))
  p.head.copy(p.neck).add(new Vector3(0.038 + 0.267 * Math.sin(gaze), 0.256 * Math.cos(gaze), 0))
  p.knot.copy(p.neck).add(new Vector3(-0.121, 0.012, 0.057))
  for (const i of [0, 1]) {
    const sign = i ? 1 : -1
    const [x0, height, pitch] = i ? near : far
    const leg = p.legs[i],
      arm = p.arms[i]
    leg.socket.set(x, y, sign * 0.046)
    leg.ankle.set(x0, height, sign * 0.131)
    leg.toe.set(
      x0 + 0.125 * Math.cos(pitch),
      Math.max(0.055, height - 0.009 + 0.125 * Math.sin(pitch)),
      sign * 0.15,
    )
    leg.knee = joint(leg.socket, leg.ankle, new Vector3(x + 0.613, y - 0.044, sign * 0.221), 0.45)
    const [dx, dy, dz] = i ? right : left
    arm.start.copy(p.shoulder).add(new Vector3(sign * 0.023, sign * 0.011, sign * 0.088))
    arm.wrist.copy(arm.start).add(new Vector3(dx, dy, sign * dz))
    const elbow = arm.start.clone().add(new Vector3(-0.301, -0.427, sign * 0.236))
    arm.elbow = joint(arm.start, arm.wrist, elbow, 0.331)
  }
  return p
}

// Ease into each drawing in the local action clock, hold precisely across
// the contact, and carry the same shoulder line out through the release.
export function accentDrawing(key: Key, name: Accent, age: number, enter = 0.143, exit = 0.217): Key {
  const w = gate(age, -enter, -0.023, 0.019, exit)
  if (!w) return key
  return { ...key, drawing: bridge(drawing(key), silhouette(name), w) }
}
