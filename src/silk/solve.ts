import { Vector3 } from 'three'
import { clamp, ease, type Role } from '../battle/cast-motion'
import {
  clothPatterns,
  pressure,
  sampleAnchor,
  type Anchor,
  type Key,
  type Pattern,
  type Track,
} from './patterns'
import { drape } from './drape'

export const clothRate = 120
const dt = 1 / clothRate
const force = new Vector3(),
  v = new Vector3(),
  normal = new Vector3(),
  nearest = new Vector3(),
  axis = new Vector3()

type Seam = { a: number; b: number; rest: number; k: number; weight: number }
function repel(p: Vector3, c: Vector3, r: number) {
  normal.subVectors(p, c)
  const d = normal.lengthSq()
  if (d < r * r && d > 1e-14) p.addScaledVector(normal, r / Math.sqrt(d) - 1)
}

class Sheet {
  readonly pattern: Pattern
  readonly points: Vector3[]
  readonly last: Vector3[]
  readonly field: Vector3[]
  readonly seams: Seam[] = []
  readonly row: number
  private caught = -1
  private hook = new Vector3()
  private heading?: number
  private wake = 0
  private pivot = new Vector3()
  constructor(pattern: Pattern, a: Anchor) {
    this.pattern = pattern
    this.heading = a.key.yaw
    this.pivot.copy(a.root)
    const { columns, rows } = pattern
    this.row = columns + 1
    const nodes = () => Array.from({ length: this.row * (rows + 1) }, () => new Vector3())
    this.points = nodes()
    this.field = nodes()
    this.last = nodes()
    drape(pattern, a, this.field, true)
    const cape = pattern.role === 'blue'
    // Warp and weft, both shear diagonals and longer-range bending.
    // Each side of the triangular cape has its own rest length.
    const join = (x: number, y: number, k: number) => {
      this.seams.push({
        a: x,
        b: y,
        rest: this.field[x].distanceTo(this.field[y]),
        k,
        weight: x < this.row ? 0 : 0.5,
      })
    }
    for (let i = 1; i <= rows; i++)
      for (let j = 0; j <= columns; j++) {
        const n = i * this.row + j
        join(n - this.row, n, 0.97)
        if (j > 0) {
          join(n - 1, n, 0.96)
          join(n - this.row - 1, n, 0.58)
          join(n - this.row, n - 1, 0.58)
        }
        if (i >= 2) join(n - 2 * this.row, n, cape ? 0.259 : 0.38)
        if (j >= 2) join(n - 2, n, cape ? 0.087 : 0.251)
      }
    drape(pattern, a, this.points)
    this.last.forEach((v, i) => v.copy(this.points[i]))
  }
  step(a: Anchor) {
    const { pattern, points, last, row, seams, field } = this
    const { drag, lift, role } = pattern
    const cape = role === 'blue',
      short = role === 'white' || role === 'yellow'
    // Carry *both* Verlet samples into the new yaw frame. Rotating
    // just the current sample injects angular speed on every tick.
    // Gravity, floor, pin and wall normals are already in this frame.
    const limbDepth = a.key.limbDepth
    const c = Math.cos(a.roll),
      s = Math.sin(a.roll)
    const heading = a.key.yaw
    let speed = 0
    if (heading !== undefined && this.heading !== undefined && heading !== this.heading) {
      const delta = this.heading - heading
      const c = Math.cos(delta),
        s = Math.sin(delta)
      speed = -Math.atan2(s, c) / dt
      const ox = this.pivot.x,
        oz = this.pivot.z
      for (const samples of [points, last]) {
        for (let i = row; i < samples.length; i++) {
          const p = samples[i]
          const x = p.x - ox,
            z = p.z - oz
          p.x = ox + c * x + s * z
          p.z = oz - s * x + c * z
        }
      }
    }
    this.heading = heading
    this.pivot.copy(a.root)
    const shear = Math.tanh(0.176 * speed) * ease(0.742, 4.27, Math.abs(speed))
    this.wake += (shear - this.wake) * (1 - Math.exp(-dt * 9.671))
    drape(pattern, a, field, false, this.wake)
    const fade = 1 - a.drop
    const base = 0.019 + (a.key.allowance ?? 0)
    const gravity = 9.81
    const damping = Math.exp(-dt * (drag + 0.79 * a.drop))
    for (let k = 0; k < row; k++) points[k].copy(field[k])
    const pulse = !!a.pulses.length
    for (let k = row; k < points.length; k++) {
      const x = points[k],
        old = last[k],
        g = field[k]
      const u = Math.floor(k / row) / pattern.rows
      v.subVectors(x, old).multiplyScalar(damping)
      // Gravity is countered by the upward component of the local wind.
      // Removing that support lets a heavy sheet fold and slide to a stop.
      const support = fade * fade * (0.065 + 0.935 * ease(0, 0.564, a.wind))
      const hold = support * (lift * (1.137 - 0.38 * u) + 173 * (1 - ease(0, 0.27, u))) + 5.33
      force.subVectors(g, x).multiplyScalar(hold)
      // D'Alembert term in the moving body frame. Loose fabric continues
      // on the incoming path when a foot or a hand stops the body.
      const acceleration = a.key.acceleration
      if (acceleration) {
        const free = fade * ease(0.013, 0.39, u)
        force.x -= free * acceleration[0]
        force.y -= free * acceleration[1]
        force.z -= free * acceleration[2]
      }
      force.y += gravity * (support * (0.913 + 0.041 * Math.cos(a.t * 3.59 - u * 7.31)) - 1)
      if (pulse)
        for (const e of a.pulses) {
          const age = a.seconds - e.start
          if (age <= 0 || age > 3) continue
          const rx = x.x - e.centre[0],
            ry = x.y - e.centre[1],
            rz = x.z - e.centre[2]
          const d = Math.sqrt(rx * rx + ry * ry + rz * rz)
          const wave = pressure(d, age) * e.strength * (short ? 193 : cape ? 166 : 150)
          if (wave === 0) continue
          const inverse = 1 / Math.max(0.05, d)
          force.x += wave * rx * inverse
          force.y += wave * (ry * inverse + 0.612 + 0.115 * Math.sin((k % row) * 0.591))
          force.z += wave * (rz * inverse + 0.236)
        }
      old.copy(x)
      x.add(v).addScaledVector(force, dt * dt)
      if (k < points.length - row) {
        // The compliant rest-angle bias suppresses high spatial frequencies.
        normal
          .addVectors(points[k - row], points[k + row])
          .multiplyScalar(0.5)
          .sub(x)
        x.addScaledVector(normal, (cape ? 0.012 : 0.035) * (0.35 + support * 0.65))
      }
    }
    // Static friction at a snag. Latch only on an actual crossing of an
    // outside thread, never the interior of a face. Work in the moving
    // actor frame so a pinned edge stays behind as the body moves on.
    const hook = a.key.snag
    if (!hook) this.caught = -1
    else {
      this.hook.fromArray(hook.point).add(a.root)
      if (this.caught < 0 && hook.open) {
        let best = hook.radius * hook.radius
        for (let k = points.length - 1; k >= Math.floor(pattern.rows * 0.63) * row; k -= row) {
          const d = this.hook.distanceToSquared(points[k])
          if (d < best) {
            best = d
            this.caught = k
          }
        }
      }
    }
    axis.subVectors(a.shoulder, a.hip)
    const inverse = 1 / Math.max(1e-9, axis.lengthSq())
    // Alternate traversal so forward and reverse solves do not bias a side.
    for (let pass = 0; pass < 6; pass++) {
      for (let j = 0; j < seams.length; j++) {
        const joint = seams[pass % 2 === 0 ? j : seams.length - j - 1]
        const x = points[joint.a],
          y = points[joint.b]
        const dx = y.x - x.x,
          dy = y.y - x.y,
          dz = y.z - x.z
        const error = (1 - joint.rest / Math.sqrt(dx * dx + dy * dy + dz * dz + 1e-19)) * joint.k
        const l = joint.weight * error,
          r = error - l
        x.x += dx * l
        x.y += dy * l
        x.z += dz * l
        y.x -= dx * r
        y.y -= dy * r
        y.z -= dz * r
      }
      if (pass % 2)
        for (let k = row; k < points.length; k++) {
          const x = points[k]
          if (hook && this.caught === k) x.lerp(this.hook, 0.727 * hook.tension)
          if (k < 2 * row) x.lerp(field[k], 0.164 * fade)
          repel(x, a.head, role === 'white' ? 0.228 : 0.241)
          if (k >= 2 * row) {
            normal.subVectors(x, a.hip)
            nearest.copy(a.hip).addScaledVector(axis, clamp(axis.dot(normal) * inverse))
            repel(x, nearest, 0.133)
          }
          if (limbDepth && k >= 2 * row) {
            const px = x.x - a.root.x,
              py = x.y - a.root.y
            const intrusion = limbDepth(c * px + s * py, c * py - s * px, x.z - a.root.z)
            if (intrusion > 0) {
              x.z -= intrusion
              // Retain tangential velocity rather than rebounding through
              // the front of the leg when the elbow lifts off the cloth.
              if (pass === 5 && last[k].z < x.z) last[k].z = x.z
            }
          }
          const wall = a.key.barrier
          if (wall) {
            const d = wall.depth(x.x - a.root.x, x.y - a.root.y, x.z - a.root.z)
            if (d > 0) {
              x.x += d * wall.x
              x.z += d * wall.z
              if (pass === 5) {
                const prev = last[k]
                // Lose the inward normal velocity. Keep the sliding motion
                // along the iron instead of reflecting all of it at the rail.
                const impact = (prev.x - x.x) * wall.x + (prev.z - x.z) * wall.z
                if (impact > 0) {
                  prev.x -= impact * wall.x
                  prev.z -= impact * wall.z
                }
              }
            }
          }
          const floor = base - (a.key.overhang?.(x.x - a.root.x) ?? 0)
          if (x.y < floor) {
            // Non-penetration and sliding friction. Each part of the hem
            // comes to rest separately, even in a slow-motion fall.
            const old = last[k]
            const mu = 0.434 + Math.min(0.435, (floor - x.y) * 39)
            x.x += mu * (old.x - x.x)
            x.z += mu * (old.z - x.z)
            x.y = floor
            if (pass === 5) old.y = floor
          }
        }
    }
  }
  write(target: Float32Array, a: Anchor) {
    const p = this.points
    const c = Math.cos(a.roll),
      s = Math.sin(a.roll)
    for (let k = 0; k < p.length; k++) {
      normal.subVectors(p[k], a.root)
      target[3 * k] = normal.x * c + normal.y * s
      target[3 * k + 1] = normal.y * c - normal.x * s
      target[3 * k + 2] = normal.z
    }
  }
}

// Lazy, seekable, deterministic. A worker can render the end of a shot
// first. It will integrate exactly the same history as a local playback.
export function makeTake(role: Role, at: Track, duration: number, extraTails = false, seamless = false) {
  if (!Number.isFinite(duration) || duration <= 0) throw Error('A cloth take needs a finite duration')
  const patterns = clothPatterns[role].slice(0, role === 'hero' && !extraTails ? 2 : undefined)
  // A frame such as 248 / 60 lands a fraction of an ulp above tick
  // 496. Never integrate a spurious extra step into a seamless loop.
  const end = Math.max(1, Math.ceil(duration * clothRate - 1e-9))
  const bridge = seamless ? Math.max(1, Math.floor(Math.min(0.692, duration * 0.291) * clothRate)) : 0
  let cursor = -Math.round(1.34 * clothRate) - bridge
  const pre: Float32Array[][] = []
  const initial = sampleAnchor(role, at, cursor / clothRate)
  const cache: Float32Array[][] = []
  const sheets = patterns.map((p) => new Sheet(p, initial))
  function stepTo(frame: number) {
    while (cursor <= frame) {
      const a = sampleAnchor(role, at, cursor / clothRate)
      const current: Float32Array[] = []
      for (const s of sheets) {
        s.step(a)
        if (cursor >= -bridge) {
          const row = new Float32Array(s.points.length * 3)
          s.write(row, a)
          current.push(row)
        }
      }
      if (cursor < 0 && cursor >= -bridge) pre.push(current)
      if (cursor >= 0) {
        if (bridge && cursor > end - bridge) {
          const source = cursor === end ? cache[0] : pre[cursor - end + bridge]
          const v = ease(end - bridge, end, cursor)
          current.forEach((xs, i) => {
            for (let j = 0; j < xs.length; j++) xs[j] += v * (source[i][j] - xs[j])
          })
        }
        cache.push(current)
      }
      cursor++
    }
  }
  function read(seconds: number) {
    if (!Number.isFinite(seconds)) throw Error('Invalid cloth time')
    const t = seamless
      ? Math.max(0, Math.min(1, seconds / duration)) * end
      : Math.min(end, Math.max(0, Math.min(seconds, duration) * clothRate))
    const lo = Math.floor(t),
      hi = Math.ceil(t)
    stepTo(hi)
    if (lo === hi) return cache[lo]
    return cache[lo].map((xs, i) => {
      const out = new Float32Array(xs.length),
        ys = cache[hi][i]
      for (let j = 0; j < xs.length; j++) out[j] = xs[j] + (ys[j] - xs[j]) * (t - lo)
      return out
    })
  }
  return { read, role, patterns, duration, at }
}
export type Take = ReturnType<typeof makeTake> & {
  // Optional transfer between garments with different underlying grids.
  // Modify the displayed surface only, never the numerical solver state.
  transfer?: (
    time: number,
    key: Key,
    layer: number,
    vertices: Float32Array,
    rows: number,
    columns: number,
  ) => void
}
