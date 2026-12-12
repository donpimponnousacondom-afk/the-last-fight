import { Vector3 } from 'three'
import { pressureSpeed } from '../battle/pressure'
import { attachment } from '../battle/cast-costume'
import {
  clamp,
  ease,
  proportions,
  samplePose,
  type Role,
  type Action,
  type RigPose,
  type Blend,
} from '../battle/cast-motion'
import type { Vec3 } from '../studio/tracks'

export type Pattern = {
  length: number
  width: number
  pitch: number
  curvature: number
  columns: number
  rows: number
  layer: number
  role: Role
  drag: number
  lift: number
  seed: number
  wave: number
  side: number
}
function cut(
  role: Role,
  layer: number,
  length: number,
  width: number,
  pitch: number,
  curvature: number,
  seed: number,
) {
  const cape = role === 'blue',
    short = role === 'white' || role === 'yellow'
  return {
    role,
    layer,
    length,
    width,
    pitch,
    curvature,
    seed,
    columns: cape ? 12 : short ? 2 : 4,
    rows: cape ? 26 : short ? 14 : 28,
    drag: cape ? 3.7 : short ? 6.85 : role === 'red' ? 4.01 : 4.85,
    lift: cape ? 49 : short ? 172 : role === 'red' ? 66 : 84,
    wave: cape ? 3.77 : short ? 7.2 : role === 'red' ? 4.1 : 4.86,
    side: role === 'hero' && layer >= 3 ? 1 : -1,
  }
}
export const clothPatterns: Record<Role, Pattern[]> = {
  hero: [
    cut('hero', 0, 2.13, 0.242, 0.11, -0.19, 0.1),
    cut('hero', 1, 1.77, 0.164, -0.592, 0.201, 1.383),
    cut('hero', 2, 1.98, 0.202, 0.915, -0.13, 3.8),
    cut('hero', 3, 2.125, 0.233, 0.06, -0.19, 0.32),
    cut('hero', 4, 1.72, 0.167, -0.43, 0.2, 1.67),
    cut('hero', 5, 1.95, 0.208, 0.87, -0.13, 3.62),
  ],
  white: [
    cut('white', 0, 0.799, 0.087, 0.07, -0.298, 0.71),
    cut('white', 1, 0.628, 0.073, -0.466, -0.218, 2.6),
  ],
  yellow: [
    cut('yellow', 0, 1.084, 0.188, 0.332, -0.291, 0.241),
    cut('yellow', 1, 0.861, 0.124, -0.372, -0.143, 1.38),
  ],
  blue: [cut('blue', 0, 2.91, 2.08, -0.396, 0.124, 0.69)],
  red: [
    cut('red', 0, 2.36, 0.346, 0.182, -0.22, 0.5),
    cut('red', 1, 1.99, 0.201, -0.367, -0.031, 2.4),
    cut('red', 2, 1.552, 0.134, -0.863, 0.201, 3.991),
  ],
}
export type Pulse = { start: number; centre: Vec3; strength: number }
// All distances and wind vectors are in the performer's unmirrored space.
// The moving root belongs in this space too. Translation is subtracted again
// at playback so the take can be placed, rotated or mirrored on the set.
export type Key = {
  action: Action
  phase: number
  drawing?: RigPose
  blend?: Blend
  power?: number
  root?: Vec3
  wind?: number
  lift?: number
  // Diverging air as the wake splits above and below the scarf knot.
  fork?: number
  roll?: number
  // World heading of the cloth frame. Free nodes keep their velocity
  // across a turn, even when the knot is rotating with the shoulders.
  yaw?: number
  reverse?: number
  // Local inertial load measured from the moving support. It is separate
  // from root translation so arbitrary world coordinates never reach pins.
  acceleration?: Vec3
  // A loose thread may catch when an actual edge node reaches the
  // marked protrusion. Its coordinates use the same yaw frame as barrier.
  snag?: { point: Vec3; radius: number; tension: number; open: boolean }
  damage?: number
  // Raised seam, fasteners and the thickness of a hem under compression.
  allowance?: number
  // Height the cloth can hang below the support at a given lateral
  // position, in the same yaw frame as the rail and the snag.
  overhang?: (x: number) => number
  // Local Z clearance between a railing and the near wrist.
  passage?: number
  // Backward displacement in the unrolled drawing plane. A sleeve,
  // stride or bent knee can push a scarf behind it as the wearer moves.
  limbDepth?: (x: number, y: number, z: number) => number
  // Return the penetration into a one-sided support in metres. The
  // normal is in the rig's yaw frame, before its animated roll.
  barrier?: { x: number; z: number; depth: (x: number, y: number, z: number) => number }
  gusts?: readonly Pulse[]
  drop?: number
  seed?: number
  clock?: number
}
export type Track = (seconds: number) => Key
export function sampleAnchor(role: Role, at: Track, seconds: number) {
  const key = at(seconds),
    power = clamp(key.power ?? 0),
    p = key.drawing ?? samplePose(role, key.action, key.phase, power, key.blend)
  const scale = proportions[role].scale
  const root = key.root ? new Vector3(...key.root) : new Vector3()
  const roll = key.roll ?? 0
  const c = Math.cos(roll),
    s = Math.sin(roll)
  const place = (point: Vector3) =>
    point.set(c * point.x - s * point.y, s * point.x + c * point.y, point.z).add(root)
  const knot = place(attachment(role, p))
  const motion = key.action === 'rise' ? 1 - key.phase : key.action === 'fall' ? key.phase : 0
  const drop = key.drop ?? ease(0.26, 0.771, motion)
  return {
    knot,
    root,
    roll,
    head: place(p.head.clone().multiplyScalar(scale)),
    neck: place(p.neck.clone().multiplyScalar(scale)),
    shoulder: place(p.shoulder.clone().multiplyScalar(scale)),
    hip: place(p.hip.clone().multiplyScalar(scale)),
    seconds,
    t: (key.clock ?? seconds) + (key.seed ?? 0),
    power,
    frontal: p.frontal,
    drop,
    wind: (key.wind ?? 1) + p.wind * 0.543,
    lift: (key.lift ?? 0) + p.updraft * 0.28 + p.recoil * 0.73,
    pulses: key.gusts ?? [],
    key,
  }
}
export type Anchor = ReturnType<typeof sampleAnchor>

export const speedOfWave = pressureSpeed
// A travelling positive front and weaker trailing suction. The delay is
// evaluated at each point, not at the chest or at the centre of a mesh.
export function pressure(distance: number, age: number) {
  const t = age - distance / speedOfWave
  if (t <= 0 || t >= 0.48) return 0
  return (
    (Math.sin(Math.PI * clamp(t / 0.108)) ** 2 -
      0.273 * Math.sin(Math.PI * clamp((t - 0.108) / 0.347)) ** 2) /
    (1 + 0.147 * distance)
  )
}
export function displaySize(p: Pattern, power: number) {
  return p.role === 'hero' && p.layer > 1
    ? ease(0.07 + (p.layer - 2) * 0.049, 0.628 + 0.094 * (p.layer - 2), power)
    : 1
}
