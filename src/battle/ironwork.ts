import { Matrix4, Mesh, Vector3, type Object3D } from 'three'

// The action lane is always on the street side of this facade. Collapse
// the triangle soup of the already damaged frontage to a *one-sided*
// solid. This includes the thin struts between balusters, even when a
// cloth node is travelling fast enough to skip the entire bar in a tick.
// It deliberately excludes the moving landing that supports the feet.
const left = -14,
  right = 11,
  low = 3,
  high = 17,
  step = 1 / 32
const cols = (right - left) / step + 1,
  rows = (high - low) / step + 1
const { floor, ceil, max, min } = Math

export function stairField(block: Object3D) {
  const data = new Float32Array(rows * cols)
  const wall = block.getObjectByName('Spring St storefronts') ?? block
  wall.updateWorldMatrix(true, true)
  const inverse = new Matrix4().copy(block.matrixWorld).invert(),
    matrix = new Matrix4()
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  let triangles = 0
  wall.traverseVisible((node) => {
    if (!(node instanceof Mesh) || 'isInstancedMesh' in node) return
    if (!node.material.depthWrite || !node.material.visible) return
    const { index, attributes } = node.geometry,
      p = attributes.position
    if (!p) return
    matrix.multiplyMatrices(inverse, node.matrixWorld)
    const read = (point: Vector3, i: number) =>
      point.fromBufferAttribute(p, index ? index.getX(i) : i).applyMatrix4(matrix)
    const length = index ? index.count : p.count
    for (let i = 0; i < length; i += 3) {
      read(a, i)
      read(b, i + 1)
      read(c, i + 2)
      const z = max(a.z, b.z, c.z)
      if (z < 3.36) continue
      const x0 = max(0, floor((min(a.x, b.x, c.x) - left) / step)),
        x1 = min(cols - 1, ceil((max(a.x, b.x, c.x) - left) / step))
      const y0 = max(0, floor((min(a.y, b.y, c.y) - low) / step)),
        y1 = min(rows - 1, ceil((max(a.y, b.y, c.y) - low) / step))
      if (x0 > x1 || y0 > y1) continue
      triangles++
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const j = y * cols + x
          if (z > data[j]) data[j] = z
        }
    }
  })
  // Extend the front boundary to meet a moving thread at a shallow
  // slope. This keeps it from catching on the far edge of a 19 mm rod.
  const raw = data.slice()
  const slope = 0.651
  function visit(j: number, dir: number, other: number) {
    const along = data[j + dir] - step * slope
    const up = data[j + other] - step * slope
    const diag = data[j + dir + other] - step * slope * Math.SQRT2
    data[j] = max(data[j], along, up, diag)
  }
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      for (let i = 1; i < rows; i++) {
        const row = t === 1 ? rows - 1 - i : i
        for (let j = 1; j < cols; j++) visit(row * cols + (s === 1 ? cols - 1 - j : j), s, t * cols)
      }
    }
  function depth(x: number, y: number, grid = data) {
    const u = (x - left) / step,
      v = (y - low) / step
    if (u < 0 || u >= cols - 1 || v < 0 || v >= rows - 1) return 0
    const a = floor(u),
      b = floor(v)
    const j = a + b * cols,
      p = u - a,
      q = v - b
    return (
      (grid[j] * (1 - p) + grid[j + 1] * p) * (1 - q) +
      (grid[j + cols] * (1 - p) + grid[j + cols + 1] * p) * q
    )
  }
  return { triangles, depth, steel: (x: number, y: number) => depth(x, y, raw) }
}
export type StairField = ReturnType<typeof stairField>
