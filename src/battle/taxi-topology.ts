import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Matrix4, type Mesh, Vector3 } from 'three'

// The original car is a mixture of very dense wheel arches and sparse swept
// profiles. Give long spans (especially the windscreen triangles and the
// roof) enough vertices to follow the cage without splitting the trim seams.
// Both sides of an edge use the same midpoint. Existing UV and colour seams
// have separate indices in the model and remain separate here.
function subdivide(source: BufferGeometry, limit: number, decal: boolean) {
  const attributes = Object.entries(source.attributes).map(([name, attr]) => ({
    name,
    width: attr.itemSize,
    a: Array.from(attr.array),
  }))
  const xyz = attributes.find(({ name }) => name === 'position')!.a
  let triangles = source.index
    ? Array.from(source.index.array)
    : Array.from({ length: xyz.length / 3 }, (_, i) => i)
  const halves = new Map<number, number>()
  function midpoint(i: number, j: number) {
    const key = Math.min(i, j) * 0x100000 + Math.max(i, j)
    const found = halves.get(key)
    if (found !== undefined) return found
    const k = xyz.length / 3
    for (const { a, width } of attributes) {
      for (let d = 0; d < width; d++) a.push(0.5 * (a[width * i + d] + a[width * j + d]))
    }
    halves.set(key, k)
    return k
  }
  function measure(i: number, j: number) {
    const dx = xyz[3 * i] - xyz[3 * j],
      dy = xyz[3 * i + 1] - xyz[3 * j + 1],
      dz = xyz[3 * i + 2] - xyz[3 * j + 2]
    // The undertray and dashboard are not painted outer sheet metal.
    const span =
      !decal && Math.max(xyz[3 * i + 1], xyz[3 * j + 1]) < (limit < 0.1 ? 0.93 : 0.42) ? 0.35 : limit
    return (dx * dx + dy * dy + dz * dz) / (span * span)
  }
  for (let pass = 0; pass < 12; pass++) {
    const next: number[] = []
    let split = false
    for (let n = 0; n < triangles.length; n += 3) {
      const a = triangles[n],
        b = triangles[n + 1],
        c = triangles[n + 2]
      const x = measure(a, b),
        y = measure(b, c),
        z = measure(c, a)
      const longest = Math.max(x, y, z)
      if (longest <= 1) {
        next.push(a, b, c)
        continue
      }
      const i = longest === x ? a : longest === y ? b : c
      const j = longest === x ? b : longest === y ? c : a
      const k = longest === x ? c : longest === y ? a : b
      const m = midpoint(i, j)
      next.push(i, m, k, m, j, k)
      split = true
    }
    triangles = next
    if (!split) break
  }
  const g = new BufferGeometry()
  for (const { a, name, width } of attributes)
    g.setAttribute(name, new BufferAttribute(Float32Array.from(a), width))
  g.setIndex(triangles)
  return g
}

// Accumulate area-weighted normals from the actual deformed panels. All
// scratch space is reused, including when seeking directly to a prior pose.
export function updateNormals(geometry: BufferGeometry) {
  const vertex = geometry.getAttribute('position'),
    normal = geometry.getAttribute('normal')
  const p = vertex.array,
    n = normal.array,
    ix = geometry.index!.array
  n.fill(0)
  for (let k = 0; k < ix.length; k += 3) {
    const a = 3 * ix[k],
      b = 3 * ix[k + 1],
      c = 3 * ix[k + 2]
    const bx = p[b] - p[a],
      by = p[b + 1] - p[a + 1],
      bz = p[b + 2] - p[a + 2]
    const cx = p[c] - p[a],
      cy = p[c + 1] - p[a + 1],
      cz = p[c + 2] - p[a + 2]
    const nx = by * cz - bz * cy,
      ny = bz * cx - bx * cz,
      nz = bx * cy - by * cx
    n[a] += nx
    n[a + 1] += ny
    n[a + 2] += nz
    n[b] += nx
    n[b + 1] += ny
    n[b + 2] += nz
    n[c] += nx
    n[c + 1] += ny
    n[c + 2] += nz
  }
  for (let k = 0; k < n.length; k += 3) {
    const x = n[k],
      y = n[k + 1],
      z = n[k + 2]
    const inv = 1 / Math.sqrt(x * x + y * y + z * z + 1e-32)
    n[k] = x * inv
    n[k + 1] = y * inv
    n[k + 2] = z * inv
  }
  vertex.needsUpdate = normal.needsUpdate = true
  geometry.boundingSphere = null
  geometry.boundingBox = null
}

// The fleet shares one undamaged topology. Cache its refinement but never
// bind that template to a Mesh, so each GPU buffer still has a single owner.
const refinements = new WeakMap<BufferGeometry, Map<number, BufferGeometry>>()

export function panel(mesh: Mesh, transform: Matrix4, precision: number, decal: boolean) {
  const original = mesh.geometry
  let variants = refinements.get(original)
  if (!variants) refinements.set(original, (variants = new Map()))
  const key = decal ? -precision : precision
  let template = variants.get(key)
  if (!template) {
    template = subdivide(original, precision, decal)
    variants.set(key, template)
  }
  const geometry = template.clone()
  const target = geometry.getAttribute('position') as BufferAttribute
  const rest = target.array.slice() as Float32Array
  const local = new Matrix4().copy(transform).invert()
  const identity = transform.equals(new Matrix4())
  if (!identity) {
    const v = new Vector3()
    for (let k = 0; k < rest.length; k += 3)
      v.fromArray(rest, k).applyMatrix4(transform).toArray(rest, k)
  }
  target.setUsage(DynamicDrawUsage)
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
  ;(geometry.getAttribute('normal') as BufferAttribute).setUsage(DynamicDrawUsage)
  return {
    mesh,
    original,
    geometry,
    rest,
    target: target.array as Float32Array,
    local: identity ? null : local,
  }
}

export type Panel = ReturnType<typeof panel>
