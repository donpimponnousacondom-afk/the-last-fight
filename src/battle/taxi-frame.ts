import { Matrix4, Vector3 } from 'three'
import { makeCrush, type Crush, type CrushOptions } from './crush'

// Coordinates belong to the factory sedan (+X bonnet, +Z kerb). The first
// four cars carry the same light footprint, then buckle in different places.
// The final landing goes through the roof rails themselves.
const stations = [
  { contact: [-2.32, 0.82, 0.39], normal: [0.977, -0.212, -0.172], radius: 0.904, depth: 0.708 },
  { contact: [-0.49, 1.03, 0.86], normal: [0.266, -0.358, -0.89], radius: 0.79, depth: 0.672 },
  { contact: [2.32, 0.67, 0.29], normal: [-0.99, -0.151, -0.11], radius: 1.006, depth: 0.857 },
  { contact: [1.01, 1.08, -0.81], normal: [-0.496, -0.461, 0.746], radius: 1.054, depth: 0.72 },
  { contact: [0.06, 1.46, 0.4], normal: [0, -1, 0], radius: 0.887, depth: 0.53 },
  { contact: [0.06, 1.46, 0.4], normal: [0, -1, 0], radius: 0.613, depth: 0.195 },
] as const satisfies readonly Pick<CrushOptions, 'contact' | 'normal' | 'radius' | 'depth'>[]

const banks: Crush[] = []
const layout = { min: [-2.39, 0.06, -0.95], max: [2.39, 1.49, 0.95], segments: [16, 7, 8] } as const
const [nx, ny, nz] = layout.segments
const dx = (layout.max[0] - layout.min[0]) / nx
const dy = (layout.max[1] - layout.min[1]) / ny
const dz = (layout.max[2] - layout.min[2]) / nz
const stride = nx + 1,
  plane = stride * (ny + 1)
function cage(index: number) {
  return (banks[index] ??= makeCrush({
    ...layout,
    seed: 173 + index * 149,
    ...stations[index],
  }))
}

const unit = (x: number) => Math.min(1, Math.max(0, x))
const ridge = (x: number, halfWidth: number) => Math.max(0, 1 - Math.sqrt(x * x + 0.00013) / halfWidth)
const bell = (x: number) => Math.exp(-x * x)

// Rest-space crease directions. They only displace the skin when the
// supports under it actually shorten. The leading lip, return fold and
// diagonal pinch are deliberately offset across the width of the panel.
function grain(index: number, point: Vector3, out: Vector3) {
  const { x, y, z } = point
  const skin = unit((y - 0.4) / 0.43)
  const upper = unit((y - 0.93) / 0.42)
  out.set(0, 0, 0)
  if (index === 0 || index === 2) {
    const front = index === 2,
      end = front ? 1 : -1
    const line = end * x - (front ? 1.626 : 1.869) + (front ? -0.224 : 0.157) * z + 0.054 * bell(4 * z)
    const span = front ? 0.434 : 0.317
    const peak =
      ridge(line, span) - 0.297 * ridge(line - 0.244, 0.182) + 0.177 * ridge(line - 0.433, 0.157)
    const slant = skin * (0.892 + 0.283 * z) * unit((1.02 - Math.abs(z)) / 0.342)
    out.y = 0.658 * peak * slant + 0.132 * slant * ridge(line + 0.165 - 0.33 * z, 0.212)
    out.z = z * (0.226 * ridge(line, 0.312) - 0.149 * ridge(line + 0.318, 0.146)) * skin
    out.x = -0.088 * end * ridge(line - 0.077, 0.29) * skin
  } else if (index === 1) {
    const side = unit((z - 0.32) / 0.43)
    const line = x + 0.487 - 0.47 * (y - 0.74)
    const crease = ridge(line, 0.314) - 0.396 * ridge(line - 0.34, 0.216)
    out.z =
      side * (0.446 * crease + 0.215 * ridge(y - 0.52 + 0.14 * x, 0.121)) * bell((x + 0.41) / 0.878)
    out.y = -side * (0.331 * ridge(line + 0.12, 0.489) * upper + 0.11 * crease * skin)
    out.x = 0.247 * side * ridge(line - 0.28, 0.32) * skin
  } else if (index === 3) {
    const side = unit((0.681 - z) * 0.88),
      line = x - 1.228 - 0.338 * z
    const fold = ridge(line, 0.497) - 0.331 * ridge(line - 0.347, 0.216)
    out.y = skin * side * (0.818 * fold + 0.307 * ridge(line - 0.67, 0.218))
    out.z = 0.21 * skin * side * ridge(line + 0.23, 0.421)
    out.x = -0.183 * side * upper * ridge(line + 0.431, 0.723)
  } else {
    const crease = ridge(x - 0.44 + 0.19 * z, 0.223) + 0.691 * ridge(x + 0.728 + 0.161 * z, 0.251)
    out.y = 0.288 * upper * crease
    out.z =
      (0.226 * ridge(y - 1.051 - 0.057 * x, 0.127) - 0.092 * ridge(y - 0.856 + 0.042 * x, 0.18)) *
      bell((x - 0.04) / 0.849) *
      unit((z - 0.32) / 0.46)
    out.x = -0.169 * upper * ridge(x - 0.498 + 0.21 * z, 0.186)
  }
  return out
}

export function taxiFrame(index: number) {
  const impact = stations[index]
  const main = cage(index)
  const footprint = index === 4 ? undefined : cage(5)
  const normal = new Vector3(...impact.normal).normalize()
  const contact = new Vector3(...impact.contact)
  const probe = new Vector3(),
    secondary = new Vector3()
  const base = new Vector3(-0.294, 1.473, 0)
  const origin = new Vector3(),
    along = new Vector3(),
    up = new Vector3(),
    across = new Vector3()
  const sign = new Matrix4()
  const field = new Float32Array(3 * plane * (nz + 1))
  let time = 0,
    step = 0,
    height = 0,
    compression = 0

  function project(p: Vector3, out: Vector3) {
    main.sample(p, time, out)
    if (footprint && step) out.add(footprint.sample(p, step, secondary).sub(p))
    return out
  }
  function prepare(amount: number) {
    time = footprint ? unit((amount - 0.25) / 0.75) : amount
    step = footprint ? unit(amount * 4) : 0
    // Thin metal buckles instead of stretching with the deep grid. Two
    // hinged halves of a strip of fixed length L yield a perpendicular
    // fold of height sqrt(L² - shortenedSpan²)/2.
    const inset = main.sample(contact, time, probe).sub(contact).dot(normal)
    compression = unit(inset / impact.depth)
    const span = index === 2 ? 1.06 : index === 0 ? 0.81 : 0.863
    const shortening = Math.max(0, Math.min(span, inset - 0.046))
    height = Math.sqrt(shortening * (2 * span - shortening)) * 0.5
    // The light box is hard plastic. Carry it on a tangent frame across
    // its feet so its lettering and shell tilt together and stay rigid.
    project(base, origin)
    project(probe.copy(base).setX(base.x + 0.36), along)
    project(probe.copy(base).setX(base.x - 0.36), up)
    along.sub(up).normalize()
    project(probe.copy(base).setZ(0.16), across)
    project(probe.copy(base).setZ(-0.16), up)
    across.sub(up).normalize()
    up.crossVectors(across, along).normalize()
    across.crossVectors(along, up)
    const tip = [-0.24, -0.116, 0.267, 0.158, 0.121][index] * compression
    const swing = tip * (0.65 + 0.54 * Math.sin(13 * time) * Math.sin(Math.PI * time))
    // Hinge the loose beacon on its lower, still-fastened foot.
    probe.copy(along)
    along.applyAxisAngle(across, swing)
    origin.addScaledVector(probe.sub(along), -0.414 * Math.sign(swing))
    up.crossVectors(across, along)
    along.applyAxisAngle(up, tip * 0.891)
    across.crossVectors(along, up)
    sign.makeBasis(along, up, across).setPosition(origin)
  }
  function sample(point: Vector3, fold: Vector3, out: Vector3, isSign = false) {
    if (isSign) return out.subVectors(point, base).applyMatrix4(sign)
    project(point, out)
    if (height) out.addScaledVector(fold, height)
    out.y = Math.max(0.008, out.y)
    return out
  }
  // Sample the two simulations once per *node*. A high-detail painted
  // surface can then share these 1,224 values with the trim and decals.
  function grid() {
    let k = 0
    for (let z = 0; z <= nz; z++)
      for (let y = 0; y <= ny; y++)
        for (let x = 0; x <= nx; x++) {
          probe.set(layout.min[0] + x * dx, layout.min[1] + y * dy, layout.min[2] + z * dz)
          project(probe, origin).sub(probe).toArray(field, k)
          k += 3
        }
    return field
  }
  return {
    prepare,
    sample,
    project,
    contact,
    grid,
    grain: (point: Vector3, out: Vector3) => grain(index, point, out),
    get compression() {
      return compression
    },
    get height() {
      return height
    },
  }
}

export type TaxiFrame = ReturnType<typeof taxiFrame>

// Each rest vertex stays bound to its eight neighbouring cage nodes.
const corners = [0, 1, stride, stride + 1, plane, plane + 1, plane + stride, plane + stride + 1].map(
  (n) => 3 * n,
)
export function skinWeights(rest: Float32Array) {
  const base = new Uint16Array(rest.length / 3)
  const weights = new Float32Array(base.length * 8)
  for (let i = 0; i < base.length; i++) {
    const x = nx * unit((rest[i * 3] - layout.min[0]) / (dx * nx))
    const y = ny * unit((rest[i * 3 + 1] - layout.min[1]) / (dy * ny))
    const z = nz * unit((rest[i * 3 + 2] - layout.min[2]) / (dz * nz))
    const a = Math.min(x | 0, nx - 1),
      b = Math.min(y | 0, ny - 1),
      c = Math.min(z | 0, nz - 1)
    base[i] = 3 * (a + b * stride + c * plane)
    for (let k = 0; k < 8; k++) {
      weights[i * 8 + k] =
        (k & 1 ? x - a : 1 - x + a) * (k & 2 ? y - b : 1 - y + b) * (k & 4 ? z - c : 1 - z + c)
    }
  }
  return (grid: Float32Array, fold: Float32Array, height: number, positions: Float32Array) => {
    for (let i = 0; i < base.length; i++) {
      const p = 3 * i
      let x = rest[p] + height * fold[p],
        y = rest[p + 1] + height * fold[p + 1],
        z = rest[p + 2] + height * fold[p + 2]
      for (let j = 0; j < 8; j++) {
        const n = base[i] + corners[j],
          w = weights[8 * i + j]
        x += w * grid[n]
        y += w * grid[n + 1]
        z += w * grid[n + 2]
      }
      positions[p] = x
      positions[p + 1] = Math.max(0.008, y)
      positions[p + 2] = z
    }
  }
}
