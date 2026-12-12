import { Vector3 } from 'three'
import type { Stage } from './stage'
import { inkTrail } from './ink-trail'
import { clamp, ease, type RigPose } from '../battle/cast-motion'

// Let the shoulders arrive under their own weight, while the last few
// drawings of the hand or toe travel into a *hard* stop. Easing twice
// into the same mark made the silhouettes hover together before each hit.
// This is the end-tangent term of a Hermite curve in the facing frame.
export function followMark(
  tip: Vector3,
  end: Vector3,
  age: number,
  arrive: number,
  hold: number,
  leave: number,
  speed: number,
  rise: number,
) {
  if (age <= -arrive || age >= leave) return
  const u = clamp(1 + age / arrive)
  tip.lerp(end, u * u * (3 - 2 * u) * (1 - ease(hold, leave, age)))
  const lag = speed * Math.min(age, 0) * u * u
  tip.x += lag
  tip.y += lag * rise
}

// A bend follows its forearm on a continuous arc in depth. The old pole
// snapped upward on a passing wrist, putting a bent elbow over the eyes.
// Roll the elbow outwards instead as a hand trails behind the shoulder.
export function aroundShoulder(offset: Vector3) {
  // A free hand passes UNDER the shoulder. Keep an arc through x = 0
  // so its two-bone pole always has a well-defined image-plane normal.
  const v = ease(0, 0.391, Math.abs(offset.x))
  offset.y = Math.min(offset.y, -0.315 + v * (offset.y + 0.315))
  return offset
}

export function inkArm(pose: RigPose, i: number, offset: Vector3, open = 0) {
  const { start, elbow, wrist } = pose.arms[i]
  offset.clampLength(0, 0.658)
  wrist.copy(start).add(offset)
  const { x, y, z } = offset
  const radius = Math.sqrt(Math.max(0, 0.331 ** 2 - 0.25 * offset.lengthSq()))
  const planar = Math.hypot(x, y)
  const len = offset.length()
  if (planar < 1e-8) {
    elbow.copy(start).addScaledVector(offset, 0.5).y -= radius
    return
  }
  const pitch = ease(-0.02, -0.462, x)
  const height = ease(-0.374, 0.151, y)
  const angle = (i ? 1 : -1) * (0.444 + open + pitch * (0.391 + 1.413 * height))
  const c = (radius * Math.cos(angle)) / planar
  const s = (radius * Math.sin(angle)) / len
  elbow.set(
    0.5 * x + c * y - (s * z * x) / planar,
    0.5 * y - c * x - (s * z * y) / planar,
    0.5 * z + s * planar,
  )
  elbow.add(start)
}

// Sample at a fixed time interval, never by distance along a spline.
// Distance-based stroking ran ahead during the wind-up and arrived late
// when the drawing accelerated. The leading lip is now a past exposure
// of the very same cap, including during a rewind or partial shutter.
export function windTrace(
  d: Stage,
  path: (before: number) => Vector3,
  color: number,
  width: number,
  lead = 0.145,
) {
  const count = 48
  const samples = Array.from({ length: count + 1 }, (_, i) => path(lead * (1 - i / count)))
  const ribbons = samples.map((p, i) => {
    const from = samples[Math.max(0, i - 1)],
      to = samples[Math.min(count, i + 1)]
    const n = new Vector3(from.y - to.y, to.x - from.x, 0)
    const velocity = (n.length() * count) / lead / (i === 0 || i === count ? 1 : 2)
    const half = width * ease(0, 5, velocity)
    n.setLength(half)
    const v = p.clone()
    v.z -= 0.169
    return [v.clone().sub(n), v.add(n)] as const
  })
  const paint = inkTrail(d, color, 0.102)
  return (age: number) => {
    paint(
      age + lead,
      lead,
      (u) => {
        const x = u * count,
          i = Math.min(count - 1, Math.floor(x))
        const mix = (k: number) => ribbons[i][k].clone().lerp(ribbons[i + 1][k], x - i)
        return [mix(0), mix(1)]
      },
      0.697,
    )
  }
}
