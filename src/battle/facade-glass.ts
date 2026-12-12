import { Color, DoubleSide, Mesh, MeshBasicMaterial } from 'three'
import {
  Surface,
  breach,
  corners,
  phase,
  pressure,
  protectedPane,
  type Piecework,
} from './facade-surface'
import type { XY } from './facade-debris'

// The rings share rays. An irregular polygon peels free with exactly the
// outline that has just been cut out of its original window-atlas patch.
export function glazing(work: Piecework) {
  const { bay, source, shape, random, debris } = work
  const p = shape.attributes.position,
    uv = shape.attributes.uv
  const panes = new Surface(),
    silver = new Surface()
  const keep: number[] = []
  for (let i = 0; i < p.count; i += 4) {
    const { l, r, b, t, z } = corners(shape, i)
    const w = r - l,
      h = t - b,
      x = 0.5 * (l + r),
      y = 0.5 * (b + t)
    if (
      w < 0.09 ||
      h < 0.26 ||
      Math.abs(z - bay.front) > 0.43 ||
      protectedPane(bay, x, y) ||
      Math.abs(p.getZ(i + 3) - z) > 0.01
    ) {
      for (let j = 0; j < 6; j++) keep.push(shape.index!.getX(i * 1.5 + j))
      continue
    }
    const direct = breach(bay, x, y, 0.221)
    if (y > 3.4 && !direct && random() < 0.293) {
      for (let j = 0; j < 6; j++) keep.push(shape.index!.getX(i * 1.5 + j))
      continue
    }
    const hit = direct ?? breach(bay, x, y, 0.642) ?? pressure(bay, x, y)
    const base = hit.at + random() * 0.043
    const u0 = uv.getX(i),
      v0 = uv.getY(i)
    const sx = (uv.getX(i + 1) - u0) / (p.getX(i + 1) - p.getX(i))
    const sy = (uv.getY(i + 2) - v0) / (p.getY(i + 2) - p.getY(i))
    const map = (a: number, c: number): XY => [u0 + sx * (a - p.getX(i)), v0 + sy * (c - p.getY(i))]
    const cx = x + w * (random() - 0.5) * 0.613,
      cy = y + h * (random() - 0.5) * 0.643
    const edge: XY[] = []
    function side(a: number, c: number, d: number, f: number) {
      const n = Math.max(2, Math.round(Math.hypot(d, f) / 0.364))
      for (let k = 0; k < n; k++) {
        const s = (k + (k ? 0.62 * random() - 0.31 : 0)) / n
        edge.push([a + d * s, c + f * s])
      }
    }
    side(l, b, w, 0)
    side(r, b, 0, h)
    side(r, t, -w, 0)
    side(l, t, 0, -h)
    const radial = edge.map(([a, c]) => {
      const dx = a - cx,
        dy = c - cy
      const step = (ratio: number): XY => [cx + dx * ratio, cy + dy * ratio]
      return [
        [cx, cy] as XY,
        step(0.132 + 0.135 * random()),
        step(0.412 + 0.411 * random()),
        [a, c] as XY,
      ]
    })
    for (let k = 0; k < radial.length; k++) {
      const a = radial[k],
        c = radial[(k + 1) % radial.length]
      for (let ring = 0; ring < 3; ring++) {
        const ex = (a[3][0] + c[3][0]) * 0.5,
          ey = (a[3][1] + c[3][1]) * 0.5
        const supported =
          y < 3.41
            ? Math.abs(ey - b) < 0.016 || Math.abs(ex - hit.x) > 1.226
            : !direct && !breach(bay, ex, ey, 0.37)
        const stay = ring === 2 && supported && random() < (y < 3.41 ? 0.471 : 0.726)
        const release = base + 0.016 + ring * 0.033 + random() * 0.061
        const polygon = ring === 0 ? [a[0], a[1], c[1]] : [a[ring], a[ring + 1], c[ring + 1], c[ring]]
        panes.poly(
          stay ? Infinity : release,
          polygon.map(([u, v]) => [u, v, z]),
          undefined,
          map,
        )
        if (!stay) debris.pane({ ...hit, at: release }, polygon, z)
        if (stay) {
          const tint = new Color(random() < 0.19 ? 0xffdea7 : 0xb2d9ec).multiplyScalar(
            0.243 + random() * 0.533,
          )
          for (const [f, g] of [
            [a[2], c[2]],
            [a[2], a[3]],
          ]) {
            const [u, v] = f,
              [s, q] = g
            const scale = (0.002 + 0.004 * random()) / Math.hypot(s - u, q - v)
            const du = (v - q) * scale,
              dv = (s - u) * scale,
              rim = z + 0.004
            silver.poly(
              base,
              [
                [u - du, v - dv, rim],
                [s - du, q - dv, rim],
                [s + du, q + dv, rim],
                [u + du, v + dv, rim],
              ],
              tint,
            )
          }
        }
      }
    }
  }
  if (panes.empty) return false
  if (keep.length) {
    shape.setIndex(keep)
    const rest = new Mesh(shape, source.material)
    rest.name = 'Unbroken glazing'
    work.group.add(rest)
  }
  panes.bake(work, source.material, 'Scalloped glazing · intact atlas')
  silver.bake(
    work,
    work.own(new MeshBasicMaterial({ side: DoubleSide, vertexColors: true })),
    'Splintered pane edges',
    true,
  )
  return true
}

export function lights(work: Piecework) {
  const { bay, source, shape, random } = work
  const { l, r } = corners(shape, 0)
  const hit = pressure(bay, (l + r) / 2, 1.71)
  const mat = work.own(source.material.clone() as MeshBasicMaterial)
  const rest = mat.color.clone()
  const shop = new Mesh(shape, mat)
  shop.name = 'Recessed shop · failing light'
  work.group.add(shop)
  const residual = 0.125 + 0.242 * random(),
    delay = 0.092 + random() * 0.098
  work.animate((clock) => {
    const age = Math.max(0, clock - hit.at - delay)
    const pulse = 0.651 * Math.exp(-age * 3.1) * Math.sin(31 * age) ** 4
    mat.color.copy(rest).multiplyScalar(1 - (1 - residual) * phase(age, 0, 0.108) + pulse)
  })
  return true
}
