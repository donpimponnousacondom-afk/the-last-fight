// A fixed-time position-based cloth spine. Each strip has its own mass, bending
// stiffness and area. The mesh sweeps a twisting fabric cross-section along it.
// Frames are cached in actor space so jumping, reversing and splitting work across
// GPUs all reproduce the same piece of cloth.
import { Vector3 } from 'three'
import { sampleTrain } from '../diorama/paths.js'
import { clamp } from '../studio/tracks'
import { accent, doorX, duration, ease, perform, service, type PerformancePose } from './performance'

export const clothHz = 120
const dt = 1 / clothHz
const count = 32
export const lengths = [1.853, 1.303]
const allFrames: Float32Array[][] = []
const twists: Float32Array[][] = []
const resetTime = -1.85
const tmp = new Vector3()
const normal = new Vector3()
const velocity = new Vector3()
const force = new Vector3()
const head = new Vector3()
const neck = new Vector3()
const origin = new Vector3()
const anchor = new Vector3()

function repel(p: Vector3, c: Vector3, r: number) {
  const d = normal.subVectors(p, c)
  const l = d.lengthSq()
  if (l > 0 && l < r * r) p.addScaledVector(d, r / Math.sqrt(l) - 1)
}

class Strip {
  points = Array.from({ length: count + 1 }, () => new Vector3())
  previous = this.points.map((p) => p.clone())
  // Roll is an independent, damped degree of freedom along the spine.
  // A free end can keep turning after the wearer's shoulders have stopped.
  roll = new Float64Array(count + 1)
  spin = new Float64Array(count + 1)
  direction = new Vector3()
  step: number
  constructor(readonly layer: number) {
    this.step = lengths[layer] / count
    for (let i = 0; i <= count; i++) {
      const t = i / count
      this.points[i].set(10.49 + 0.15 * t, 1.4 - 1.11 * t, 12.33 + 0.94 * t)
      this.previous[i].copy(this.points[i])
    }
  }
  tick(t: number, pose: PerformancePose, train: ReturnType<typeof sampleTrain>) {
    const lower = this.layer
    const base = pose.torsoYaw
    const gust = accent(t, 11.43, 12.68, 14.61)
    const crossing = ease(7.86, 9.43, t)
    const walk = ease(13.13, 14.32, t)
    const shift = accent(t, 12.48, 13.54, 14.82)
    const pulse = accent(t, 8.48, 9.25, 10.36)
    const settle = accent(t, 9.65, 10.58, 11.74)
    const air = 1 - 0.31 * lower
    const drag = 3.82 + lower * 0.72
    const lane = ease(11.98, 14.1, t)
    const rush = 1.6 * accent(t, 6.45, 7.19, 8.83)
    const coast = accent(t, 9.23, 9.56, 10.36)
    // Pressure starts at departure, peaks as the window pillars pass and
    // subsides as the actor turns away. The force follows train distance.
    const slip = train.sinceStop > 0 ? ease(0.03, 0.93, train.velocity) * (1 - ease(13.45, 15.1, t)) : 0
    const eddy = (train.x - 12.3) * 2.87
    const brake = Math.max(0, -train.acceleration)
    const rootDirection = this.direction.set(-Math.cos(base), 0.28 - 0.29 * lower, Math.sin(base))
    rootDirection.x += 0.39 * (1 - crossing) + 0.46 * gust - 0.29 * walk
    rootDirection.z += 0.23 - 0.44 * lower + 0.47 * shift
    rootDirection.normalize()
    const offset = lower ? -0.052 : 0.008
    const points = this.points
    points[0].copy(anchor)
    points[0].y += offset
    // Integrate Verlet in the car frame until the train reaches its stop. Once
    // the feet step through the door the platform is the inertial frame.
    for (let i = 1; i <= count; i++) {
      const p = points[i],
        previous = this.previous[i],
        u = i / count
      const ripple = 2.27 * t - 4.1 * u + lower * 1.8
      const wake = slip * Math.sin(eddy - 3.52 * u + lower * 0.87)
      const wave = 5.73 * t - u * 7.9 + lower * 1.7 + u * (0.155 * Math.sin(ripple) + 0.133 * wake)
      const fringe = Math.sin(13.63 * t - 17.3 * u + lower + 0.42 * Math.cos(ripple))
      const flutter =
        Math.sin(wave) + 0.317 * Math.sin(10.51 * t - u * 11 + lower) + 0.097 * u * u * fringe
      const lift = (0.39 + 0.74 * u) * (1 - 0.62 * settle)
      const sway = 2.2 * Math.sin(wave * 0.69 - 0.67) + 1.2 * Math.cos(t * 9.13 - u * 8)
      // Gravity, wind pressure, a slowly moving lift front, and the slipstream
      // from the departing cars. No random values or display-time deltas.
      force.set(
        (1 - crossing) * (1.95 + 1.3 * Math.sin(wave)) +
          crossing * (10.3 + 6 * pulse - 5.7 * settle + 16 * gust - 19 * walk) +
          sway * 0.56,
        -9.81 +
          (1.9 +
            crossing * 4.8 +
            2.7 * gust +
            3.1 * pulse +
            (1.35 + 2.25 * lower) * settle +
            1.44 * walk +
            (3.2 + 6.6 * crossing + 5.9 * gust + 4.4 * walk) * lift * flutter) *
            air,
        (1 - crossing) * (4.36 - rush) +
          crossing * (0.75 - 1.6 * lane + 9.4 * shift) +
          sway +
          (0.53 - lower) * 1.7,
      )
      force.x += 0.45 * brake + u * (1.17 * wake - 0.61 * coast)
      force.y += u * (1.72 * wake + 1.12 * coast * Math.cos(4.3 * u) + 0.99 * settle * Math.sin(ripple))
      force.z += u * (0.62 * wake + 0.46 * settle * Math.sin(0.82 * ripple) + 0.91 * coast)
      velocity.subVectors(p, previous).multiplyScalar(Math.exp(-(drag + 0.82 * coast * (1 - u)) * dt))
      previous.copy(p)
      p.add(velocity).addScaledVector(force, dt * dt)
      if (i < count) {
        // A weak bending spring dissipates short ripples before they can fold
        // a light strip back through itself at a sharp change of heading.
        tmp
          .addVectors(points[i - 1], points[i + 1])
          .multiplyScalar(0.5)
          .sub(p)
        p.addScaledVector(
          tmp,
          0.04 * (1 - u) + 0.008 + 0.063 * ease(0.144, 0.349, tmp.length() / this.step),
        )
      }
    }
    for (let pass = 0; pass < 8; pass++) {
      for (let j = 1; j <= count; j++) {
        const i = pass % 2 ? j : count + 1 - j
        const a = points[i - 1],
          b = points[i]
        tmp.subVectors(b, a)
        const amount = 1 - this.step / Math.max(1e-8, tmp.length())
        if (i > 1) a.addScaledVector(tmp, amount * 0.5)
        b.addScaledVector(tmp, -amount * (i === 1 ? 1 : 0.5))
        // Pin a short length into the knot with successively softer constraints.
        if (i <= 5) {
          tmp
            .copy(rootDirection)
            .multiplyScalar(this.step * i)
            .add(points[0])
          b.lerp(tmp, 0.37 * (1 - i / 6) ** 2)
        }
        // A span of two links has a minimum bending radius. Otherwise
        // the free tip can snap through ninety degrees during the pivot.
        if (i > 2) {
          const before = points[i - 2]
          tmp.subVectors(b, before)
          const chord = tmp.length(),
            limit = 1.93 * this.step
          if (chord < limit && chord > 1e-8) {
            const correction = 0.225 * (limit / chord - 1)
            before.addScaledVector(tmp, -correction)
            b.addScaledVector(tmp, correction)
          }
        }
        if (pass % 2 === 1) {
          repel(b, head, 0.266)
          if (i > 2) {
            tmp.copy(neck)
            tmp.y = Math.min(tmp.y, Math.max(0.34, b.y))
            repel(b, tmp, 0.177)
          }
          b.y = Math.max(0.086, b.y)
          if (t < 10 && b.z > 11.46) {
            const door = ease(11.46, 11.73, b.z) * (1 - ease(11.83, 12.63, b.z))
            const limit = 0.618 + 1.45 * (1 - door)
            b.x = clamp(b.x, doorX - limit, doorX + limit)
            b.z = Math.min(14.135, b.z)
          }
        }
      }
    }
    // A final forward pass enforces exact rest length even under peak acceleration.
    const result = new Float32Array(3 * (count + 1))
    tmp.subVectors(points[0], origin).toArray(result, 0)
    for (let i = 1; i <= count; i++) {
      normal.subVectors(points[i], points[i - 1]).setLength(this.step)
      tmp.add(normal).toArray(result, i * 3)
    }
    // Transverse speed rolls the ribbon into the air. Transfer angular
    // momentum to neighbours before advancing the angles so neither end
    // gets a one-step advantage. The knot stays pinned, the tip is free.
    const { roll, spin, step } = this
    const coupling = (1.61 / step) ** 2
    for (let i = 1; i <= count; i++) {
      const u = i / count
      velocity.subVectors(points[i], this.previous[i]).multiplyScalar(1 / dt)
      tmp.subVectors(points[i], points[i - 1]).normalize()
      const speed = velocity.x * tmp.z - velocity.z * tmp.x
      const first = 7.7 * u - 3.86 * t + lower * 2.08 - 0.32
      const ripple = 14 * u - 7.32 * t - 0.53 + lower * 0.63
      const wake = slip * Math.sin(eddy - 4 * u + lower * 0.63)
      const wind = 0.594 * Math.sin(first) + 0.23 * Math.sin(ripple) + 0.215 * wake
      const target =
        wind * ease(0, 0.35, u) +
        0.185 * Math.tanh(speed * 1.09) +
        u * u * (0.147 * Math.sin(t * 10.34 - u * 17.64 + lower) + 0.16 * coast)
      const diffuse = roll[i - 1] + roll[Math.min(count, i + 1)] - 2 * roll[i]
      spin[i] += dt * (coupling * diffuse + 112 * (target - roll[i]) - 12.1 * spin[i])
    }
    for (let i = 1; i <= count; i++) roll[i] += spin[i] * dt
    return result
  }
}

const strips = [new Strip(0), new Strip(1)]
let cursor = Math.round(resetTime * clothHz)
function simulateUntil(frame: number) {
  while (cursor <= frame) {
    const t = cursor / clothHz
    const pose = perform(t)
    origin.set(t < 6.2 ? doorX : pose.origin.x, 0, pose.origin.z)
    anchor.addVectors(origin, pose.knot)
    head.addVectors(origin, pose.head)
    neck.addVectors(origin, pose.neck)
    const train = sampleTrain(Math.max(0, t) * service.speed + service.phase)
    const result = strips.map((strip) => strip.tick(t, pose, train))
    if (cursor >= 0) {
      allFrames.push(result)
      twists.push(strips.map((strip) => new Float32Array(strip.roll)))
    }
    cursor++
  }
}

export function sampleCloth(seconds: number) {
  const n = clamp(seconds, 0, duration + 2) * clothHz
  const first = Math.floor(n),
    last = Math.ceil(n)
  simulateUntil(last)
  if (first === last) return allFrames[first]
  return allFrames[first].map((row, strip) =>
    row.map((v, i) => v + (allFrames[last][strip][i] - v) * (n - first)),
  )
}

export function sampleTwist(seconds: number, layer: number) {
  const n = clamp(seconds, 0, duration + 2) * clothHz
  const first = Math.floor(n),
    last = Math.ceil(n)
  simulateUntil(last)
  const row = twists[first][layer]
  return first === last ? row : row.map((v, i) => v + (twists[last][layer][i] - v) * (n - first))
}
