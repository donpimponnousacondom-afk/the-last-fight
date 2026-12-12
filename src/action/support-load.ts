import type { Vec3 } from '../studio/tracks'
import { gate } from './motion'

type Root = { x: number; y: number; z: number }

// Body axes rotate through the tracking shot. Estimate acceleration in
// the set frame *before* projecting it onto the cloth. Differencing the
// local coordinates instead throws the fabric sideways on every pivot.
export function supportLoad(
  t: number,
  root: Root,
  facing: number,
  path: (s: number) => Root,
  weight = 1,
): Vec3 {
  const h = 5 / 120
  const p = path(t - h),
    q = path(t + h)
  const dx = (p.x - root.x + q.x - root.x) / (h * h)
  const dy = (p.y - root.y + q.y - root.y) / (h * h)
  const dz = (p.z - root.z + q.z - root.z) / (h * h)
  const s = Math.sin(facing),
    c = Math.cos(facing)
  // Soft saturation makes the load finite at a planted heel or a held
  // drawing, while preserving the sign of a rebound on the next step.
  const limit = (v: number, m: number) => m * Math.tanh(v / m) * weight
  return [limit(dx * c - dz * s, 93), limit(dy, 104), limit((dx * s + dz * c) * 0.642, 58)]
}
export function approachWeight(t: number) {
  return gate(t, 30.064, 30.463, 53.885, 54.32)
}
