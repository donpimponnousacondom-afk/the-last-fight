import { clamp, ease } from './miniature-kit'

// Coordinates in the same metres as the model. Closely spaced stations sit at
// the door posts and the two axles. The side walls and roof carry the load.
export const xs = [
  -5.32, -4.36, -3.76, -3.23, -2.7, -2.18, -1.725, -1.34, -0.94, -0.54, -0.235, 0.065, 0.41, 0.758,
  1.124, 1.45, 1.746, 2.25, 2.66, 3.02, 3.44, 3.94, 4.62, 5.32,
]
export const ys = [0.34, 0.535, 0.919, 1.277, 1.755, 2.211, 2.566, 2.889]
export const zs = [-1.184, -0.783, -0.393, 0, 0.393, 0.783, 1.184]
const nx = xs.length,
  ny = ys.length,
  nz = zs.length
export const station = (x: number, y: number, z: number) => x + nx * (y + ny * z)
const size = nx * ny * nz
export const frameHz = 120
const steps = 204
const dt = 1 / frameHz
export const crushSeconds = steps / frameHz

// Each member has an elastic length and a permanent set. Yielding changes
// the latter only beyond the elastic limit. Longer links over joints model
// bending resistance separately from stretching of the individual beams.
function makeMembers(rest: Float64Array) {
  const left: number[] = [],
    right: number[] = [],
    initial: number[] = [],
    compliance: number[] = [],
    limit: number[] = []
  const compression: number[] = [],
    traction: number[] = [],
    flow: number[] = []
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++) {
        const a = station(i, j, k)
        const floor = j < 2,
          roof = j >= ny - 2
        const side = k === 0 || k === nz - 1
        const end = i === 0 || i === nx - 1
        const shell = side || floor || roof || end
        const add = (dx: number, dy: number, dz: number, kind: 'rail' | 'web' | 'hinge') => {
          if (i + dx < 0 || i + dx >= nx || j + dy < 0 || j + dy >= ny || k + dz < 0 || k + dz >= nz)
            return
          const b = station(i + dx, j + dy, k + dz)
          const length = Math.hypot(
            rest[3 * b] - rest[3 * a],
            rest[3 * b + 1] - rest[3 * a + 1],
            rest[3 * b + 2] - rest[3 * a + 2],
          )
          const x = 0.5 * (xs[i] + xs[i + dx])
          const core = 1 - ease(Math.abs(x + 0.12), 1.63, 3.48)
          const sheet = (side && !dz) || (roof && !dy) || (floor && !dy) || (end && !dx)
          const rail = kind === 'rail',
            bend = kind === 'hinge'
          const sill = floor && j + dy < 2
          const pillar = side && dy !== 0 && dx === 0
          const stiffness = sheet ? (sill ? 1.86 : pillar ? 0.476 : 0.72) : 0.055
          const alpha = rail ? 0.069 : bend ? 1.81 : 1.074
          const yieldLimit = rail ? 0.022 : bend ? 0.011 : 0.017
          left.push(a)
          right.push(b)
          initial.push(length)
          compliance.push(alpha / (stiffness * (1.9 - 0.9 * core)))
          limit.push(yieldLimit * (1 + (1 - core) * 2.5) * (sill ? 1.58 : 1))
          compression.push(
            1 - (0.04 + core * (sill ? 0.16 : rail && sheet ? (pillar ? 0.59 : 0.276) : 0.721)),
          )
          traction.push(1 + 0.024 + core * (rail && sheet ? 0.094 : 0.293))
          flow.push(rail && sheet ? 0.533 : 0.695)
        }
        add(1, 0, 0, 'rail')
        add(0, 1, 0, 'rail')
        add(0, 0, 1, 'rail')
        for (const dir of [-1, 1]) {
          add(1, dir, 0, 'web')
          add(0, 1, dir, 'web')
          add(1, 0, dir, 'web')
        }
        if (shell) {
          add(2, 0, 0, 'hinge')
          add(0, 2, 0, 'hinge')
          add(0, 0, 2, 'hinge')
        }
      }
  return {
    left: Int32Array.from(left),
    right: Int32Array.from(right),
    initial: Float64Array.from(initial),
    rest: Float64Array.from(initial),
    compliance: Float64Array.from(compliance),
    limit: Float64Array.from(limit),
    compression: Float64Array.from(compression),
    traction: Float64Array.from(traction),
    flow: Float64Array.from(flow),
    lambda: new Float64Array(initial.length),
  }
}

class Chassis {
  origin = new Float64Array(size * 3)
  p = new Float64Array(size * 3)
  last = new Float64Array(size * 3)
  inverse = new Float64Array(size)
  impulse = new Float64Array(size * 3)
  support = new Float64Array(size)
  springs: number[] = []
  members: ReturnType<typeof makeMembers>
  constructor() {
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++)
        for (let k = 0; k < nz; k++) {
          const x = xs[i],
            y = ys[j],
            z = zs[k],
            node = station(i, j, k),
            a = node * 3
          this.origin[a] = x
          this.origin[a + 1] = y
          this.origin[a + 2] = z
          const axle = Math.min(Math.abs(x - 3.02), Math.abs(x + 3.23))
          const floor = j < 2,
            side = k === 0 || k === nz - 1
          const core = 1 - ease(Math.abs(x), 1.95, 3.44)
          const mass = floor ? 2.54 : side || j >= ny - 2 ? 1 : 0.511
          this.inverse[node] = 1 / ((1.7 - 0.7 * core) * mass)
          if (j === 0 && axle < 0.58) {
            this.springs.push(node)
            this.support[node] =
              (0.1 + 0.9 * (1 - ease(axle, 0.03, 0.62))) * (0.36 + 0.64 * ease(Math.abs(z), 0, 0.83))
          }
          // The yellow ring meets an offset patch of the roof first. Its lateral
          // impulse reaches the curb flank next and bends the empty doorway.
          const dx = x + 0.24 + 0.19 * z
          const radial = Math.exp(-0.59 * dx * dx - 0.356 * (z - 0.64) ** 2)
          const top = ease(y, 1.71, 2.84)
          const flank = ease(z, 0.42, 1.184) * ease(y, 0.38, 1.23)
          const jitter = Math.sin(i * 9.237 + j * 7.923 + k * 3.823)
          this.impulse[a] = (-11.1 * dx + 3.543 * jitter) * radial * (0.2 + 0.8 * top)
          this.impulse[a + 1] = -(56 + 6.6 * jitter) * radial * top
          this.impulse[a + 2] = (-17.35 * flank - 1.24 * top + 3.1 * jitter) * radial
        }
    this.p.set(this.origin)
    this.last.set(this.origin)
    this.members = makeMembers(this.origin)
  }
  advance(step: number) {
    const { p, last, inverse, origin, impulse, support, springs } = this
    const time = step * dt
    // Distribute a finite velocity impulse over the contact interval. No
    // prescribed dent or target pose is imposed on the nodes.
    const strike = step < 14 ? (2 / 14) * Math.sin((Math.PI * (step + 0.5)) / 14) ** 2 : 0
    const push = step >= 7 && step < 26 ? (2 / 19) * Math.sin((Math.PI * (step - 6.5)) / 19) ** 2 : 0
    const damp = Math.exp(-dt * (3.25 + 15 * ease(time, 0.57, 1.43)))
    for (let i = 0; i < size; i++) {
      const a = i * 3
      for (let j = 0; j < 3; j++) {
        const x = p[a + j]
        const dv = impulse[a + j] * (j === 2 ? push : strike) * inverse[i]
        p[a + j] = x + (x - last[a + j]) * damp + dv * dt
        last[a + j] = x
      }
      p[a + 1] -= 9.81 * dt * dt
    }
    const { left, right, initial, rest, limit, compression, traction, flow, compliance, lambda } =
      this.members
    const count = rest.length
    function gap(a: number, b: number, ratio: number) {
      const correction = (origin[b] - origin[a]) * ratio - (p[b] - p[a])
      if (correction > 0) {
        const u = inverse[Math.floor(a / 3)],
          v = inverse[Math.floor(b / 3)]
        const step = correction / (u + v)
        p[a] -= u * step
        p[b] += v * step
      }
    }
    lambda.fill(0)
    // XPBD distance and bending constraints. Sweep in both directions so
    // the front of the vehicle does not solve ahead of the back.
    for (let pass = 0; pass < 4; pass++) {
      for (let n = 0; n < count; n++) {
        const m = pass % 2 ? n : count - 1 - n
        const u = left[m],
          v = right[m],
          a = 3 * u,
          b = 3 * v
        const dx = p[b] - p[a],
          dy = p[b + 1] - p[a + 1],
          dz = p[b + 2] - p[a + 2]
        const length = Math.sqrt(dx * dx + dy * dy + dz * dz)
        if (length < 1e-8) continue
        if (pass === 0) {
          const strain = (length - rest[m]) / initial[m]
          const excess = Math.abs(strain) - limit[m]
          if (excess > 0) {
            const change = Math.sign(strain) * excess * initial[m] * flow[m]
            rest[m] = Math.max(
              initial[m] * compression[m],
              Math.min(initial[m] * traction[m], rest[m] + change),
            )
          }
        }
        const alpha = compliance[m]
        const dl = (rest[m] - length - alpha * lambda[m]) / (inverse[u] + inverse[v] + alpha)
        lambda[m] += dl
        const l = (-inverse[u] * dl) / length,
          r = (inverse[v] * dl) / length
        p[a] += dx * l
        p[a + 1] += dy * l
        p[a + 2] += dz * l
        p[b] += dx * r
        p[b + 1] += dy * r
        p[b + 2] += dz * r
      }
      // Unilateral anti-inversion stops preserve a layer of material between
      // adjacent cross sections after a post has folded beyond its yield.
      for (let k = 0; k < nz; k++)
        for (let j = 0; j < ny; j++)
          for (let i = 0; i < nx; i++) {
            const a = 3 * station(i, j, k)
            if (i > 0) gap(a - 3, a, 0.37)
            if (j > 0) gap(a - 3 * nx + 1, a + 1, j === 1 ? 0.71 : 0.21)
            if (k > 0) gap(a - 3 * ny * nx + 2, a + 2, 0.28)
          }
      // Rubber mounts damp the lateral slide while allowing the shortened
      // chassis to pull its wheelbase inward.
      for (const node of springs) {
        const a = node * 3,
          w = support[node]
        p[a] += (last[a] - p[a]) * 0.038 * w
        p[a + 2] += (origin[a + 2] - p[a + 2]) * 0.092 * w
        p[a + 1] += (origin[a + 1] - p[a + 1]) * 0.382 * w
      }
      for (let k = 0; k < nz; k++)
        for (let i = 0; i < nx; i++) {
          const a = 3 * station(i, 0, k)
          p[a + 1] = Math.max(0.112, p[a + 1])
        }
    }
  }
}

export type FrameBake = { frames: Float32Array[]; yieldCount: number; permanentSet: number }

// Bake once per asset. Render frames can then be sampled on separate hosts,
// backwards, or at fractional shutter times without advancing shared state.
export function bakeFrame(): FrameBake {
  const body = new Chassis()
  const frames = [new Float32Array(size * 3)]
  for (let n = 0; n < steps; n++) {
    body.advance(n)
    const displacements = new Float32Array(size * 3)
    for (let i = 0; i < displacements.length; i++) displacements[i] = body.p[i] - body.origin[i]
    frames.push(displacements)
  }
  let yieldCount = 0,
    permanentSet = 0
  for (let i = 0; i < body.members.rest.length; i++) {
    const strain = Math.abs(body.members.rest[i] / body.members.initial[i] - 1)
    if (strain > 0.025) yieldCount++
    permanentSet = Math.max(permanentSet, strain)
  }
  return { frames, yieldCount, permanentSet }
}

export function seekFrame(bake: FrameBake, amount: number, output: Float32Array) {
  const f = clamp(amount) * steps
  const k = Math.floor(f),
    p = f - k
  const a = bake.frames[k],
    b = bake.frames[Math.min(k + 1, steps)]
  for (let i = 0; i < a.length; i++) output[i] = a[i] + p * (b[i] - a[i])
}
