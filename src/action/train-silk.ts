import { Vector3 } from 'three'
import { perform } from '../arrival/performance'
import { ArrivalWeave } from '../arrival/fabric'
import { sampleCloth } from '../arrival/scarf'
import { rivalLead } from './rival-motion'
import { makeTake, type Take } from '../silk/solve'
import { smooth } from './stage'
import { exitRoute } from './ascent'
import { arrivalEnd, trainTime } from './arrival-walk'

// The long tail rounds the column before the turn is over. Bend its
// last span along an arc, then carry any remaining length up the steel.
// Work in the post's world frame and map only the displacement back.
function roundPost(t: number, vertices: Float32Array) {
  const { x, z, turn } = exitRoute(15 + t)
  const c = Math.cos(turn),
    s = Math.sin(turn)
  const theta = Math.PI * 0.5 * smooth(t, 1.582, 2.246)
  const nx = Math.cos(theta),
    nz = Math.sin(theta)
  const lx = nx * c - nz * s,
    lz = nx * s + nz * c
  const gap = (x - 16) * nx + (z - 9.15) * nz - (0.2 * nx + 0.253 * nz)
  const weight = smooth(t, 1.47, 1.753) * (1 - smooth(t, 2.06, 2.29))
  const radius = 0.188
  for (let k = 0; k < vertices.length; k += 3) {
    const d = radius - (gap + vertices[k] * lx + vertices[k + 2] * lz)
    if (d <= 0) continue
    const a = Math.min(d / radius, Math.PI / 2)
    const depth = weight * (d - radius * Math.sin(a))
    vertices[k] += lx * depth
    vertices[k + 1] += weight * (radius * (1 - Math.cos(a)) + d - radius * a)
    vertices[k + 2] += lz * depth
  }
}

// Carry the actual rolling hems across F900. Interpolating the two
// simulation grids loses the nicks, width and pin offsets of the source
// garment. Sweep it at the new surface resolution, releasing the knot first.
export function continueTrainSilk(take: Take): Take {
  const sources: { weave: ArrivalWeave; points: Float32Array }[] = []
  const c = Math.cos(arrivalEnd.yaw),
    s = Math.sin(arrivalEnd.yaw)
  const up = new Vector3(0, 1, 0)
  return {
    ...take,
    transfer(t, key, layer, vertices, rows, columns) {
      if (layer === 0 && t > 1.47 && t < 2.29) roundPost(t, vertices)
      if (t >= 0.834 || layer >= 2) return
      const time = trainTime(t + 15)
      const { weave, points } = (sources[layer] ??= {
        weave: new ArrivalWeave(layer, rows, columns),
        points: new Float32Array(vertices.length),
      })
      weave.sweep(sampleCloth(time)[layer], time, points)
      const knot = perform(time).knot.applyAxisAngle(up, -arrivalEnd.yaw)
      const target = key.drawing?.knot
      const offset = target ? target.clone().sub(knot) : new Vector3()
      for (let i = 0; i <= rows; i++) {
        const w = 1 - smooth(t, (0.032 * i) / rows, 0.347 + (0.487 * i) / rows)
        if (!w) continue
        for (let j = 0; j <= columns; j++) {
          const k = (i * (columns + 1) + j) * 3
          const x = c * points[k] - s * points[k + 2] + offset.x
          const z = s * points[k] + c * points[k + 2] + offset.z
          vertices[k] += (x - vertices[k]) * w
          vertices[k + 1] += (points[k + 1] + offset.y - vertices[k + 1]) * w
          vertices[k + 2] += (z - vertices[k + 2]) * w
        }
      }
    },
  }
}

// Keep the pin and wrist animation live while the dive flattens into the
// orbit. The second solver is already at its first rest shape at the seam.
export function carryIntoOrbit(take: Take): Take {
  let target: Float32Array[] | undefined
  return {
    ...take,
    read(t: number) {
      const sheets = take.read(t)
      const remain = take.duration - t
      if (remain >= 0.715) return sheets
      target ??= makeTake('hero', rivalLead, 0.5).read(0)
      return sheets.map((sheet, layer) => {
        const p = take.patterns[layer],
          mid = (p.columns * 3) / 2
        const step = 3 * (p.columns + 1)
        const other = target![layer]
        const w = smooth(remain, 0.35, 0)
        return sheet.map((v, k) => {
          const u = Math.floor(k / step) / p.rows
          const follow = smooth(remain, 0.715 - 0.221 * u, 0)
          const pin = mid + (k % 3)
          return v + (other[k] + (1 - w) * (sheet[pin] - other[pin]) - v) * follow
        })
      })
    },
  }
}
