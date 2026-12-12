import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
} from 'three'
import { seededRandom } from '../diorama/construction.js'
import type { Stress } from './platform-damage'

type Tile = { a: number; b: number; y: number; h: number; at: number }
const { sin, cos, PI } = Math
const bed = 5.163

// The original glaze sits 22 mm proud of the continuous concrete wall.
// Keep the cut faces within that space. Each exposed tile bed has comb
// ridges, small skips in the adhesive and darker broken stone beneath it.
function substrate(tiles: Tile[]) {
  const random = seededRandom(406896)
  const p: number[] = [],
    c: number[] = [],
    index: number[] = []
  const tint = new Color()
  const nx = 22,
    ny = 10
  for (const tile of tiles) {
    const start = p.length / 3,
      shade = 0.88 + 0.16 * random()
    const [span, rise] = [tile.b - tile.a, tile.h - tile.y]
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const u = (i + (!i || i === nx ? 0 : 0.57 * (random() - 0.5))) / nx
        const v = (j + (!j || j === ny ? 0 : 0.57 * (random() - 0.5))) / ny
        const x = tile.a + span * u,
          y = tile.y + rise * v
        const seam = i === 0 || j === 0 || j === ny || i === nx
        const comb = 0.5 + 0.5 * sin(88 * x + 37 * y + 0.724 * sin(x * 17))
        const stone =
          0.5 + 0.21 * sin(11 * x + 9 * y) + 0.19 * cos(18 * y - 13 * x) + 0.12 * sin(88.31 * y - 41 * x)
        const splinter = random() - 0.27
        const relief = Math.max(0, Math.min(1, 0.412 * comb + 0.51 * stone + 0.41 * splinter))
        const z = seam ? 0.00191 : 0.0124 * relief
        p.push(x, y, bed + z)
        const brightness = seam ? 0.374 : (0.257 + 0.69 * relief + 0.31 * random()) * shade
        tint.set(stone > 0.459 ? 0x625e56 : 0x55575c).multiplyScalar(brightness)
        c.push(tint.r, tint.g, tint.b)
        if (!i || !j) continue
        const q = start + j * (nx + 1) + i
        if ((i + j) % 2) index.push(q - nx - 2, q - nx - 1, q, q - nx - 2, q, q - 1)
        else index.push(q - nx - 2, q - nx - 1, q - 1, q - 1, q - nx - 1, q)
      }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(p, 3))
  geo.setAttribute('color', new Float32BufferAttribute(c, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  const mesh = new Mesh(
    geo,
    new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.977,
      metalness: 0.019,
      envMapIntensity: 0.35,
    }),
  )
  mesh.name = 'Scored setting bed'
  mesh.receiveShadow = true
  function reveal(n: number) {
    geo.setDrawRange(0, 6 * nx * ny * n)
  }
  return { mesh, reveal }
}

function crazing(shocks: Stress[]) {
  const random = seededRandom(23877)
  type Segment = { at: number; points: number[] }
  const segments: Segment[] = []
  const color = new Color()
  for (const s of shocks) {
    const branches = 9 + Math.floor(random() * 6)
    for (let i = 0; i < branches; i++) {
      const direction = (2 * PI * (i + random() * 0.78)) / branches
      const count = 11 + Math.floor(random() * 7)
      const reach = 1.154 + random() * 0.692
      let x = s.x + 0.43 * s.rx * cos(direction),
        y = s.y + 0.43 * s.ry * sin(direction)
      const half = 0.00287 + random() * 0.007
      let dx = -sin(direction) * half,
        dy = cos(direction) * half
      for (let j = 0; j < count; j++) {
        const a = direction + (0.5 - random()) * 0.927
        const step = reach / count
        const b = x + s.rx * cos(a) * step,
          h = y + s.ry * sin(a) * step
        if (h > -1.21 || h < -5.19) break
        const w = half * (1 - (j + 1) / count)
        const du = -sin(a) * w,
          dv = cos(a) * w
        const at = s.at + 0.016 + (0.049 * j) / count
        const p: number[] = []
        function line(x: number, y: number, tone: number) {
          color.set(tone)
          p.push(x, y, 5.1836, color.r, color.g, color.b)
        }
        const dark = 0x323132,
          lip = 0xb3a38b
        line(x - dx, y - dy, dark)
        line(x + dx, y + dy, dark)
        line(b + du, h + dv, dark)
        line(x - dx, y - dy, dark)
        line(b + du, h + dv, dark)
        line(b - du, h - dv, dark)
        line(x + dx, y + dy, lip)
        line(x + dx * 1.41, y + dy * 1.41, lip)
        line(b + du, h + dv, lip)
        segments.push({ at, points: p })
        x = b
        y = h
        dx = du
        dy = dv
      }
    }
  }
  segments.sort((a, b) => a.at - b.at)
  const p: number[] = [],
    c: number[] = []
  for (const { points } of segments) {
    for (let j = 0; j < points.length; j += 6) {
      p.push(points[j], points[j + 1], points[j + 2])
      c.push(points[j + 3], points[j + 4], points[j + 5])
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(p, 3))
  geo.setAttribute('color', new Float32BufferAttribute(c, 3))
  const mesh = new Mesh(geo, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }))
  mesh.name = 'Hairline cracks'
  function pose(t: number) {
    let i = 0
    while (i < segments.length && segments[i].at < t) i++
    geo.setDrawRange(0, i * 9)
  }
  return { mesh, pose }
}

export function mortar(tiles: Tile[], shocks: Stress[]) {
  const backing = substrate(tiles)
  const cracks = crazing(shocks)
  const root = new Group()
  root.add(backing.mesh, cracks.mesh)
  function pose(t: number, n: number) {
    backing.reveal(n)
    cracks.pose(t)
  }
  function dispose() {
    for (const a of [backing.mesh, cracks.mesh]) {
      a.geometry.dispose()
      a.material.dispose()
    }
  }
  return { root, pose, dispose }
}
