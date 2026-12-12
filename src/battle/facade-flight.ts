import { Quaternion, Vector3 } from 'three'

const gravity = 9.81
const up = new Vector3(0, 1, 0)
const localUp = new Vector3()
const spin = new Quaternion()
const inverse = new Quaternion()

// Spring Street has a raised wet sidewalk, a stone kerb and a lower road.
export function paving(x: number, z: number) {
  if (x > 15 || z > 7) return 0.033
  return z >= 6.85 || x > 14.85 ? 0.169 : 0.15
}

export type Launch = {
  origin: Vector3
  velocity: Vector3
  omega: Vector3
  half: Vector3
  glass?: boolean
  ground?: (x: number, z: number) => number
}

type Arc = {
  start: number
  position: Vector3
  rotation: Quaternion
  velocity: Vector3
  axis: Vector3
  speed: number
}

function ballistic(a: Arc, dt: number, p: Vector3, q: Quaternion) {
  p.copy(a.position).addScaledVector(a.velocity, dt)
  p.y -= 0.5 * gravity * dt * dt
  q.copy(a.rotation).premultiply(spin.setFromAxisAngle(a.axis, dt * a.speed))
}

// The support point changes as the brick tumbles. In body coordinates
// the floor normal selects a corner, even for long, thin pieces of trim.
function support(q: Quaternion, half: Vector3) {
  localUp.copy(up).applyQuaternion(inverse.copy(q).invert())
  return Math.abs(localUp.x) * half.x + Math.abs(localUp.y) * half.y + Math.abs(localUp.z) * half.z
}

// Bake only the impulses. Sampling a shutter fraction, a reverse scrub or
// the very last frame first never changes a later contact.
export function flight({ origin, velocity, omega, half, glass = false, ground = paving }: Launch) {
  const p = origin.clone(),
    q = new Quaternion()
  const v = velocity.clone(),
    w = omega.clone()
  const arcs: Arc[] = []
  const corner = new Vector3()
  let elapsed = 0
  const radius = half.length()
  const inertia = (radius * radius) / 3
  for (let bounce = 0; bounce < 3; bounce++) {
    const a: Arc = {
      start: elapsed,
      position: p.clone(),
      rotation: q.clone(),
      velocity: v.clone(),
      axis: w.clone().normalize(),
      speed: w.length(),
    }
    arcs.push(a)
    const clearance = (time: number) => {
      ballistic(a, time, p, q)
      return p.y - ground(p.x, p.z) - support(q, half)
    }
    // Skip the high part of flight. Then sweep the rotating hull and
    // bisect the first contact, including a possible step off the kerb.
    let low = Math.max(
      0,
      (v.y + Math.sqrt(Math.max(0, v.y * v.y + 2 * gravity * (p.y - radius - 0.169)))) / gravity,
    )
    let high = low + 0.008
    while (clearance(high) > 0) {
      low = high
      high += 0.008
    }
    for (let i = 0; i < 11; i++) {
      const mid = (high + low) * 0.5
      if (clearance(mid) > 0) low = mid
      else high = mid
    }
    elapsed += high
    ballistic(a, high, p, q)
    p.y = ground(p.x, p.z) + support(q, half)
    v.y -= gravity * high
    corner
      .set(
        -Math.sign(localUp.x) * half.x,
        -Math.sign(localUp.y) * half.y,
        -Math.sign(localUp.z) * half.z,
      )
      .applyQuaternion(q)
    const approach = Math.min(0, v.y + w.z * corner.x - w.x * corner.z)
    const k = 1 + (corner.x * corner.x + corner.z * corner.z) / inertia
    const impulse = (-approach * (glass ? 1.26 : 1.19)) / k
    // Tangential grip removes energy while a contact away from the
    // centre changes angular momentum about the two horizontal axes.
    w.x -= (corner.z * impulse) / inertia
    w.z += (corner.x * impulse) / inertia
    w.multiplyScalar(0.47)
    w.clampLength(0, glass ? 22 : 14)
    v.y = Math.max(-v.y * (glass ? 0.189 : 0.154), v.y + impulse * 0.7, 0)
    v.x *= glass ? 0.57 : 0.48
    v.z *= glass ? 0.57 : 0.48
    if (v.y < 0.46 || high < 0.031 || bounce === 2) break
  }

  // Settle onto a broad face rather than freezing midway through a spin.
  const finalNormal =
    glass || half.z < Math.min(half.x, half.y)
      ? new Vector3(0, 0, 1)
      : half.y <= half.x
        ? new Vector3(0, 1, 0)
        : new Vector3(1, 0, 0)
  finalNormal.applyQuaternion(q)
  if (finalNormal.y < 0) finalNormal.negate()
  const endRotation = q.clone().premultiply(new Quaternion().setFromUnitVectors(finalNormal, up))
  const stop = Math.min(0.39, 0.17 + Math.hypot(v.x, v.z) * 0.074)
  const end = p.clone()
  end.x += v.x * stop * 0.5
  end.z += v.z * stop * 0.5
  end.y = ground(end.x, end.z) + support(endRotation, half)
  const finish = elapsed + stop
  function at(age: number, out: Vector3, rotation: Quaternion) {
    if (age >= finish) {
      out.copy(end)
      rotation.copy(endRotation)
      return
    }
    if (age >= elapsed) {
      const t = (age - elapsed) / stop
      const u = t * (2 - t)
      rotation.copy(q).slerp(endRotation, u)
      out.lerpVectors(p, end, u)
      out.y = Math.max(ground(out.x, out.z) + support(rotation, half), out.y)
      return
    }
    let i = arcs.length - 1
    while (i > 0 && age < arcs[i].start) i--
    const a = arcs[i]
    ballistic(a, Math.max(0, age - a.start), out, rotation)
    out.y = Math.max(ground(out.x, out.z) + support(rotation, half), out.y)
  }
  return { at, finish, end, origin, firstContact: arcs[1]?.start ?? elapsed, contacts: arcs.length }
}
