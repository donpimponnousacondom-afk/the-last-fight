import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from 'three'
import { bakeFrame, seekFrame, station, xs, ys, zs } from './bus-frame'
import { clamp, ease } from './miniature-kit'

// Cut long, single-quad mouldings at the same stations as the surrounding
// sheet metal. This keeps stripes, jambs and roof rails welded during folding.
function planes(stops: number[], spacing: number) {
  const cuts: number[] = []
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1],
      b = stops[i]
    const n = Math.ceil((b - a) / spacing)
    for (let k = 0; k < n; k++) cuts.push(a + ((b - a) * k) / n)
  }
  cuts.push(stops[stops.length - 1])
  return cuts
}
const grids = [planes(xs, 0.129), planes(ys, 0.155), planes(zs, 0.142)]
const plain = [xs, ys, zs]

function subdivide(g: BufferGeometry) {
  const { position, normal, color } = g.attributes
  const p: number[] = [],
    n: number[] = [],
    c: number[] = [],
    index: number[] = []
  const seen = new Map<number, number>()
  let slices = grids
  const emit = (v: number[]) => {
    // Welding coincident corners of the same colour and normal keeps the
    // attribute upload bounded even across the many thin routed strips.
    let key = 37
    for (let i = 0; i < 9; i++) key = Math.imul(key, 16777619) ^ Math.round(100000 * v[i])
    const match = seen.get(key)
    if (match !== undefined) {
      let same = true
      for (let j = 0; j < 3; j++)
        if (
          Math.abs(p[match * 3 + j] - v[j]) > 0.00001 ||
          Math.abs(n[match * 3 + j] - v[3 + j]) > 0.00001 ||
          Math.abs(c[match * 3 + j] - v[6 + j]) > 0.00001
        )
          same = false
      if (same) {
        index.push(match)
        return
      }
    }
    seen.set(key, p.length / 3)
    index.push(p.length / 3)
    p.push(v[0], v[1], v[2])
    n.push(v[3], v[4], v[5])
    c.push(v[6], v[7], v[8])
  }
  function split(poly: number[][], axis: number) {
    if (axis === 3) {
      for (let i = 2; i < poly.length; i++) {
        emit(poly[0])
        emit(poly[i - 1])
        emit(poly[i])
      }
      return
    }
    let min = Infinity,
      max = -Infinity
    for (const v of poly) {
      min = Math.min(min, v[axis])
      max = Math.max(max, v[axis])
    }
    let cut = NaN
    if (max - min > 0.0001) {
      const grid = slices[axis]
      let a = 0,
        b = grid.length
      while (a < b) {
        const mid = (a + b) >> 1
        if (grid[mid] < min + 0.00001) a = mid + 1
        else b = mid
      }
      if (grid[a] < max - 0.00001) cut = grid[a]
    }
    if (Number.isNaN(cut)) {
      split(poly, axis + 1)
      return
    }
    const low: number[][] = [],
      high: number[][] = []
    let prev = poly[poly.length - 1]
    for (const v of poly) {
      const d0 = prev[axis] - cut,
        d1 = v[axis] - cut
      if (d0 * d1 < 0) {
        const t = d0 / (d0 - d1)
        const edge = prev.map((value, i) => value + (v[i] - value) * t)
        low.push(edge)
        high.push(edge)
      }
      if (d1 <= 0) low.push(v)
      if (d1 >= 0) high.push(v)
      prev = v
    }
    split(low, axis + 1)
    split(high, axis)
  }
  const read = (i: number) => [
    position.getX(i),
    position.getY(i),
    position.getZ(i),
    normal.getX(i),
    normal.getY(i),
    normal.getZ(i),
    color.getX(i),
    color.getY(i),
    color.getZ(i),
  ]
  for (let i = 0; i < position.count; i += 3) {
    const a = read(i),
      b = read(i + 1),
      d = read(i + 2)
    // Both layers of a livery stripe need matching cuts above the tyres,
    // including the long, thin triangles spanning the wheel-arch aperture.
    const belt =
      Math.abs(a[2]) > 1.13 && Math.min(a[1], b[1], d[1]) < 1.38 && Math.max(a[1], b[1], d[1]) > 1
    const outer = !belt && (Math.min(a[0], b[0], d[0]) > 2.42 || Math.max(a[0], b[0], d[0]) < -2.42)
    slices = outer || Math.max(a[1], b[1], d[1]) < 0.51 ? plain : grids
    const limit = outer ? 0.23 : 0.103
    let small = true
    for (let axis = 0; axis < 3; axis++)
      if (Math.max(a[axis], b[axis], d[axis]) - Math.min(a[axis], b[axis], d[axis]) > limit)
        small = false
    if (small) {
      emit(a)
      emit(b)
      emit(d)
    } else split([a, b, d], 0)
  }
  g.setIndex(index)
  g.setAttribute('position', new BufferAttribute(Float32Array.from(p), 3))
  g.setAttribute('normal', new BufferAttribute(Float32Array.from(n), 3))
  g.setAttribute('color', new BufferAttribute(Float32Array.from(c), 3))
}

function cell(axis: number[], v: number) {
  let i = 0
  while (i < axis.length - 2 && v > axis[i + 1]) i++
  return i
}
const offsets = [
  0,
  1,
  xs.length,
  xs.length + 1,
  xs.length * ys.length,
  xs.length * ys.length + 1,
  xs.length * (ys.length + 1),
  xs.length * (ys.length + 1) + 1,
].map((n) => n * 3)
const ridge = (x: number, w: number) => Math.max(0, 1 - Math.abs(x) / w)

// A material point is bound to the eight mass nodes of its cell. Coordinates
// may run just beyond the shell at the mirrors, wheel arches or trim.
export class Mount {
  readonly a: number
  readonly weights: number[]
  readonly foldY: number
  readonly foldZ: number
  readonly seam: number
  readonly out = new Vector3()
  strain = 0
  constructor(
    readonly x: number,
    readonly y: number,
    readonly z: number,
  ) {
    const i = cell(xs, x),
      j = cell(ys, y),
      k = cell(zs, z)
    this.a = station(i, j, k) * 3
    const u = (x - xs[i]) / (xs[i + 1] - xs[i]),
      v = (y - ys[j]) / (ys[j + 1] - ys[j]),
      w = (z - zs[k]) / (zs[k + 1] - zs[k])
    this.weights = [
      (1 - u) * (1 - v) * (1 - w),
      u * (1 - v) * (1 - w),
      (1 - u) * v * (1 - w),
      u * v * (1 - w),
      (1 - u) * (1 - v) * w,
      u * (1 - v) * w,
      (1 - u) * v * w,
      u * v * w,
    ]
    // Corrugation follows the stamped material, with a bias across the roof.
    // The deformation below only unlocks these short folds under compression.
    const centre = 1 - ease(Math.abs(x + 0.18), 1.27, 3.37)
    const upper = ease(y, 2.38, 2.87) * centre
    const flank = ease(Math.abs(z), 0.78, 1.14) * centre
    const d = x + 0.23 + 0.31 * z + 0.071 * Math.sin(3.71 * z + 1.52 * x)
    const press =
      ridge(d + 0.85, 0.19) -
      0.76 * ridge(d + 0.625, 0.18) +
      0.853 * ridge(d + 0.38, 0.17) -
      0.959 * ridge(d + 0.137, 0.173) +
      0.52 * ridge(d - 0.245, 0.16) -
      0.71 * ridge(d - 0.426, 0.165) +
      ridge(d - 0.66, 0.195) -
      0.74 * ridge(d - 0.914, 0.177) +
      0.621 * ridge(d - 1.11, 0.173)
    const pleat = y + 0.098 * Math.sin(3.12 * x + z) + 0.12 * x
    const lip =
      ridge(pleat - 0.588, 0.129) -
      0.931 * ridge(pleat - 0.816, 0.166) +
      0.59 * ridge(pleat - 1.13, 0.14) -
      0.69 * ridge(pleat - 1.373, 0.154) +
      0.671 * ridge(pleat - 2.332, 0.138) -
      0.717 * ridge(pleat - 2.609, 0.156)
    this.foldY =
      upper * (0.143 * press + 0.037 * Math.sin(11.9 * z + 4.91 * x)) +
      flank * 0.072 * press * ease(y, 0.34, 0.982)
    this.foldZ =
      Math.sign(z) * flank * (0.126 * lip + 0.072 * press + 0.036 * Math.sin(x * 11.41 + y * 4.74))
    this.seam = clamp(Math.abs(upper * press) + Math.abs(flank * (lip + 0.5 * press)))
  }
  evaluate(field: Float32Array) {
    let dx = 0,
      dy = 0,
      dz = 0
    for (let l = 0; l < 8; l++) {
      const a = this.a + offsets[l],
        w = this.weights[l]
      dx += w * field[a]
      dy += w * field[a + 1]
      dz += w * field[a + 2]
    }
    const crush = clamp(-dy * 0.83 + Math.abs(dz) * 0.74)
    this.strain = crush
    return this.out.set(this.x + dx, this.y + dy + this.foldY * crush, this.z + dz + this.foldZ * crush)
  }
}

function skin(mesh: Mesh, get: (x: number, y: number, z: number) => Mount) {
  const g = mesh.geometry
  const p = g.attributes.position as BufferAttribute
  p.setUsage(DynamicDrawUsage)
  const points = Array.from({ length: p.count }, (_, i) => get(p.getX(i), p.getY(i), p.getZ(i)))
  if (mesh.material instanceof MeshStandardMaterial) {
    const rest = new Float32Array(p.count * 4)
    for (let i = 0; i < points.length; i++) {
      const m = points[i]
      rest[i * 4] = m.x
      rest[i * 4 + 1] = m.y
      rest[i * 4 + 2] = m.z
      rest[i * 4 + 3] = m.seam
    }
    g.setAttribute('panel', new BufferAttribute(rest, 4))
  }
  return () => {
    const dst = p.array
    for (let i = 0; i < points.length; i++) {
      const v = points[i].out
      dst[3 * i] = v.x
      dst[3 * i + 1] = v.y
      dst[3 * i + 2] = v.z
    }
    p.needsUpdate = true
    g.boundingSphere = g.boundingBox = null
  }
}

// A wheel moves with its axle, not the overlying sheet metal. The hub remains
// circular and the tyre stays in contact with the street.
function axle(wheel: Group) {
  const x = wheel.name.startsWith('Front') ? 3.02 : -3.23
  const z = wheel.name.includes('curb') ? 1.065 : -1.065
  const mount = new Mount(x, 0.34, z)
  return (field: Float32Array) => {
    const p = mount.evaluate(field)
    wheel.position.set(p.x - x, 0, p.z - z)
  }
}

function hinge(node: Group) {
  const { x, z } = node.position
  const lo = new Mount(x, 0.433, z),
    hi = new Mount(x, 2.534, z)
  const dir = new Vector3(),
    centre = new Vector3()
  const offset = new Vector3()
  return (field: Float32Array) => {
    const lower = lo.evaluate(field),
      upper = hi.evaluate(field)
    dir.subVectors(upper, lower).normalize()
    centre.lerpVectors(lower, upper, 0.5)
    const yieldAngle = clamp((2.101 - lower.distanceTo(upper)) / 0.94)
    const sign = x < -1.1 || (x > 3 && x < 4) ? -1 : 1
    const angle = node.rotation.y + sign * yieldAngle * 0.362
    node.quaternion.setFromAxisAngle(dir, angle)
    node.position.copy(centre).add(offset.set(x, 0, z).sub(centre).applyQuaternion(node.quaternion))
  }
}

// A damaged motor tries to park one wiper twice. Keep the pivot on the
// actual glass even while the headboard tips in reaction to the impact.
function blade(node: Group) {
  const pivot = new Mount(5.254, 1.307, 0.783)
  const top = new Mount(5.254, 2.4, 0.783),
    side = new Mount(5.254, 1.307, 1.022)
  const axis = new Vector3()
  return (field: Float32Array, amount: number) => {
    const p = pivot.evaluate(field)
    const first = ease(amount, 0.129, 0.229) - ease(amount, 0.259, 0.414)
    const stall = ease(amount, 0.436, 0.481) - ease(amount, 0.487, 0.572)
    const last = ease(amount, 0.604, 0.649) - ease(amount, 0.659, 0.733)
    const angle = 0.437 * first + 0.135 * stall + 0.055 * last + 0.077 * ease(amount, 0.126, 0.381)
    axis.crossVectors(top.evaluate(field).sub(p), side.evaluate(field).sub(p)).normalize()
    node.quaternion.setFromAxisAngle(axis, angle)
    node.position.copy(p).applyQuaternion(node.quaternion).negate().add(p)
  }
}

export function skinBus(body: Group) {
  const bake = bakeFrame()
  const field = new Float32Array(bake.frames[0].length)
  const vertices = new Map<number, Mount>()
  const bind = (x: number, y: number, z: number) => {
    const key =
      (Math.round((x + 6) * 16384) * 65536 + Math.round(y * 16384)) * 65536 + Math.round((z + 2) * 16384)
    let anchor = vertices.get(key)
    if (!anchor) vertices.set(key, (anchor = new Mount(x, y, z)))
    return anchor
  }
  const draw: (() => void)[] = [],
    rolling: ((field: Float32Array) => void)[] = [],
    hinges: ((field: Float32Array) => void)[] = []
  let wiper: ReturnType<typeof blade> | undefined
  body.traverse((node) => {
    if (node instanceof Group && node.name === 'Stalled wiper') wiper = blade(node)
    if (node instanceof Group && node.name.endsWith(' wheel')) rolling.push(axle(node))
    if (node instanceof Group && node.name === 'Door hinge') hinges.push(hinge(node))
    if (!(node instanceof Mesh) || node.userData.loose) return
    if (node.parent!.name.endsWith(' wheel')) {
      const p = node.geometry.attributes.position
      const panel = new BufferAttribute(new Float32Array(p.count * 4), 4)
      for (let i = 0; i < p.count; i++) panel.setXYZW(i, p.getX(i), p.getY(i), p.getZ(i), 0)
      node.geometry.setAttribute('panel', panel)
      return
    }
    subdivide(node.geometry)
    draw.push(skin(node, bind))
  })
  const mounts = Array.from(vertices.values())
  vertices.clear()
  let last = -1
  const sample = (amount: number) => {
    if (last !== amount) {
      seekFrame(bake, amount, field)
      for (const pin of mounts) pin.evaluate(field)
      for (const paint of draw) paint()
      for (const wheel of rolling) wheel(field)
      last = amount
    }
    for (const move of hinges) move(field)
    wiper?.(field, amount)
  }
  return { sample, bake }
}
