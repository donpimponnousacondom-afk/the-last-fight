import { BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Mesh, MeshBasicMaterial } from 'three'
import { seededRandom } from '../diorama/construction.js'
import type { Panel } from './taxi-topology'

// Each spider is authored in the pane's two longest axes. Side windows
// project onto XY (+/- Z); the windscreen and backlight project onto XZ.
type Web = [side: -1 | 0 | 1, x: number, yOrZ: number, reach: number]
const clusters: Web[] = [
  [0, -1.347, 0.323, 0.514],
  [1, -0.53, 1.173, 0.496],
  [0, 0.738, 0.171, 0.608],
  [-1, 0.402, 1.103, 0.476],
  [1, -0.053, 1.203, 0.538],
]

// Resolve each mark against a particular glass triangle once. Re-projecting
// every frame would slide the lines over the window as the pillars shear.
function projector(p: Panel, side: number) {
  const { rest } = p,
    index = p.geometry.index!.array
  const second = side ? 1 : 2,
    depth = side ? 2 : 1,
    winding = side || -1
  const bucket = (x: number) => Math.floor((x + 2) * 32)
  const bins: number[][] = Array.from({ length: 128 }, () => [])
  for (let i = 0; i < index.length; i += 3) {
    const a = 3 * index[i],
      b = 3 * index[i + 1],
      c = 3 * index[i + 2]
    const min = bucket(Math.min(rest[a], rest[b], rest[c])),
      max = bucket(Math.max(rest[a], rest[b], rest[c]))
    for (let n = min; n <= max; n++) bins[n]?.push(i)
  }
  return (x: number, y: number) => {
    const nearby = bins[bucket(x)]
    if (!nearby) return
    let best = 0
    let hit: [number, number, number, number, number, number] | undefined
    for (const k of nearby) {
      const a = 3 * index[k],
        b = 3 * index[k + 1],
        c = 3 * index[k + 2]
      const dx = x - rest[a],
        dy = y - rest[a + second]
      const bx = rest[b] - rest[a],
        by = rest[b + second] - rest[a + second]
      const cx = rest[c] - rest[a],
        cy = rest[c + second] - rest[a + second]
      const det = bx * cy - cx * by
      if (det * winding <= 1e-10) continue
      const v = (dx * cy - dy * cx) / det,
        w = (bx * dy - by * dx) / det
      if (v < 0 || w < 0 || v + w > 1) continue
      const u = 1 - v - w
      const d = (u * rest[a + depth] + v * rest[b + depth] + w * rest[c + depth]) * (side || 1)
      if (d > best) {
        best = d
        hit = [a, b, c, u, v, w]
      }
    }
    return hit
  }
}

type Point = [number, number]
const ice = new Color(0xe8fcff),
  blue = new Color(0x97c6d6),
  steel = new Color(0x547387)

export function taxiGlass(glass: Panel, index: number) {
  const random = seededRandom(17410 + 391 * index)
  const links: number[] = [],
    colors: number[] = [],
    births: number[] = [],
    indices: number[] = []
  const [side, x, y, size] = clusters[index]
  const bind = projector(glass, side)
  {
    const direction = side || -1
    function inside([a, b]: Point) {
      if (!side)
        return Math.abs(b) < 0.615 && (x > 0 ? a > 0.505 && a < 1.135 : a < -0.991 && a > -1.662)
      const upper = 1.339 - 0.493 * Math.max(0, a - 0.26, -a - 0.711)
      return b > 0.973 && b < upper && (x > -0.25 ? a > -0.209 && a < 0.881 : a > -1.533 && a < -0.312)
    }
    // Narrow, tapering slivers have a pale lip on one edge and a cooler
    // refracted edge on the other. The crack propagates out from the focus.
    function streak(a: Point, b: Point, width: number, birth: number, pigment: Color, alpha: number) {
      if (!inside(a) || !inside(b)) return
      const dx = b[0] - a[0],
        dy = b[1] - a[1]
      const f = (width * 0.5) / Math.max(0.0001, Math.hypot(dx, dy))
      const s = -dy * f,
        t = dx * f
      const points = [
        bind(a[0] + s, a[1] + t),
        bind(a[0] - s, a[1] - t),
        bind(b[0] + s * 0.61, b[1] + t * 0.61),
        bind(b[0] - s * 0.61, b[1] - t * 0.61),
      ]
      const start = births.length / 2
      if (points.some((p) => !p)) return
      for (const [k, p] of points.entries()) {
        links.push(...p!)
        const c = k % 2 ? pigment : blue
        colors.push(c.r, c.g, c.b, 0)
        births.push(birth + (k > 1 ? 0.023 : 0), alpha)
      }
      if (direction > 0) indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3)
      else indices.push(start, start + 2, start + 1, start + 2, start + 3, start + 1)
    }
    const paths: Point[][] = []
    const count = 9 + Math.floor(random() * 4)
    const onset = 0.082 + 0.146 * random()
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * (i + 0.89 * random())) / count
      const length = size * (0.551 + random() * 0.667)
      const points: Point[] = [[x, y]]
      const drift = (random() - 0.5) * 0.57
      for (let j = 1; j <= 14; j++) {
        const r = length * (j / 14) ** 1.63
        const theta = angle + 0.146 * (random() - 0.5) + drift * (j / 14)
        const point: Point = [x + r * Math.cos(theta), y + r * Math.sin(theta)]
        const last = points[j - 1]
        streak(
          last,
          point,
          (0.013 - 0.00064 * j) * (0.64 + 0.55 * random()),
          onset + 0.38 * r,
          ice,
          0.54 + 0.4 * random(),
        )
        if (j >= 3 && random() < 0.24) {
          const fork = theta + (random() > 0.5 ? 1 : -1) * (0.38 + 0.57 * random())
          const d = 0.019 + 0.094 * random()
          streak(
            point,
            [point[0] + d * Math.cos(fork), point[1] + d * Math.sin(fork)],
            0.0046,
            onset + 0.39 * r,
            ice,
            0.58,
          )
        }
        points.push(point)
      }
      paths.push(points)
    }
    for (const [i, path] of paths.entries()) {
      const next = paths[(i + 1) % paths.length]
      for (let j = 1; j < 11; j++) {
        if (random() > 0.895 - 0.076 * j) continue
        const point = path[j],
          target = next[Math.max(1, j + Math.round(random() * 3 - 1.3))]
        const frost = j < 4 && random() > 0.39
        streak(
          point,
          target,
          frost ? 0.023 : 0.003 + random() * 0.004,
          onset + 0.018 * j,
          frost ? steel : ice,
          0.39 + 0.45 * random(),
        )
        if (j < 5 && random() < 0.65) {
          const chip = [bind(...point), bind(...path[j + 1]), bind(...target)]
          if (!chip.every(Boolean)) continue
          const start = births.length / 2
          const tint = random() < 0.6 ? ice : steel
          for (const link of chip) {
            links.push(...link!)
            colors.push(tint.r, tint.g, tint.b, 0)
            births.push(onset + 0.017 * j, 0.07 + 0.43 * random())
          }
          if (direction > 0) indices.push(start, start + 1, start + 2)
          else indices.push(start, start + 2, start + 1)
        }
      }
    }
  }
  const geometry = new BufferGeometry()
  const count = links.length / 6
  const pos = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage)
  const color = new BufferAttribute(new Float32Array(colors), 4).setUsage(DynamicDrawUsage)
  geometry.setIndex(indices)
  geometry.setAttribute('position', pos)
  geometry.setAttribute('color', color)
  const material = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  material.clippingPlanes = (
    Array.isArray(glass.mesh.material) ? glass.mesh.material[0] : glass.mesh.material
  ).clippingPlanes
  const mesh = new Mesh(geometry, material)
  mesh.name = 'Safety glass · ' + (index + 1)
  mesh.renderOrder = 6
  mesh.frustumCulled = false
  const xyz = glass.target,
    normal = glass.geometry.getAttribute('normal').array
  function pose(progress: number) {
    mesh.visible = progress > 0.081 && glass.mesh.visible
    if (!mesh.visible) return
    for (let k = 0; k < count; k++) {
      const offset = 6 * k
      const a = links[offset],
        b = links[offset + 1],
        c = links[offset + 2]
      const u = links[offset + 3],
        v = links[offset + 4],
        w = links[offset + 5]
      for (let j = 0; j < 3; j++) {
        const n = u * normal[a + j] + v * normal[b + j] + w * normal[c + j]
        pos.array[k * 3 + j] = u * xyz[a + j] + v * xyz[b + j] + w * xyz[c + j] + 0.004 * n
      }
      color.array[4 * k + 3] =
        births[2 * k + 1] * Math.min(1, Math.max(0, (progress - births[2 * k]) / 0.05))
    }
    pos.needsUpdate = color.needsUpdate = true
    geometry.boundingBox = geometry.boundingSphere = null
  }
  function dispose() {
    mesh.removeFromParent()
    geometry.dispose()
    material.dispose()
  }
  return { mesh, pose, dispose }
}
