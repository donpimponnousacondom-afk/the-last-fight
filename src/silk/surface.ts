import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, Mesh } from 'three'
import { clamp, ease } from '../battle/cast-motion'
import type { Performer } from '../battle/company'
import { dye } from './dye'
import { cuts, tornWeave } from './fray'
import { displaySize, type Key, type Pattern } from './patterns'
import type { Take } from './solve'
import { fabricSamples, ribbonColumns, ribbonRows } from './sampling'

function sheet(p: Pattern) {
  const cape = p.role === 'blue',
    short = p.role === 'white' || p.role === 'yellow'
  const strip = p.role === 'red' || p.role === 'hero'
  const rows = short ? 46 : cape ? 84 : ribbonRows,
    width = short ? 10 : cape ? 64 : ribbonColumns,
    columns = cape ? width + cuts : width
  const tears = cape ? tornWeave(rows, width) : undefined
  const n = (rows + 1) * (columns + 1)
  const g = new BufferGeometry()
  const vertices = new Float32Array(3 * n)
  const position = new BufferAttribute(vertices, 3).setUsage(DynamicDrawUsage)
  const uv = new BufferAttribute(new Float32Array(2 * n), 2)
  const indices: number[] = []
  const samples = fabricSamples(p, n)
  const taper = new Float32Array(n)
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= columns; j++) {
      const k = i * (columns + 1) + j,
        next = k + columns + 1
      const u = i / rows,
        v = tears?.v(k, j, u) ?? j / columns
      samples.bind(k, u, v)
      taper[k] = strip ? ease(0.431, 1, u) : 0
      if (i < rows && j < columns && !tears?.seam(j)) indices.push(k, next, k + 1, next, next + 1, k + 1)
      uv.setXY(k, u, v)
    }
  g.setIndex(indices)
  g.setAttribute('position', position)
  g.setAttribute('uv', uv)
  if (tears) g.setAttribute('fray', tears.edge)
  const material = dye(p)
  const mesh = new Mesh(g, material)
  mesh.name = p.role + (cape ? ' great cape' : ' silk ' + (p.layer + 1))
  mesh.frustumCulled = false
  function pose(points: Float32Array, key: Key, elapsed: number, transfer?: Take['transfer']) {
    const { roll = 0, damage = 0, passage = 0, barrier } = key
    const power = clamp(key.power ?? 0)
    const t = key.clock ?? elapsed
    const rootY = (key.root?.[1] ?? 0) - (key.allowance ?? 0)
    const show = displaySize(p, power)
    mesh.visible = show > 0.004
    if (!mesh.visible) return
    material.uniforms.power.value = power
    material.uniforms.clock.value = t
    const c = Math.cos(roll),
      s = Math.sin(roll)
    samples.write(points, vertices, roll, rootY, key.overhang)
    transfer?.(elapsed, key, p.layer, vertices, rows, columns)
    tears?.separate(vertices, damage, t, roll, rootY, key.overhang)
    if (passage > 0) {
      // The near hand is in front of the fabric and the iron rail is
      // behind. A soft depth limit keeps folds from piercing either.
      for (let i = 0; i < n; i++) {
        const a = i * 3 + 2
        const z = vertices[a]
        const room = z < 0 ? 0.146 : 1.04
        const mix = passage * ease(0.026, 0.145, uv.getX(i))
        vertices[a] += mix * (room * Math.tanh(z / room) - z)
      }
    }
    if (key.limbDepth)
      for (let j = 0; j < n; j++) {
        const i = 3 * j
        const d = key.limbDepth(vertices[i], vertices[i + 1], vertices[i + 2])
        vertices[i + 2] -= d * ease(0.018, 0.126, uv.getX(j))
      }
    // Bicubic interpolation and the free lips of a tear can overshoot
    // the coarse constraint. Resolve those points against the same steel.
    if (barrier)
      for (let j = 0; j < vertices.length; j += 3) {
        const x = vertices[j],
          y = vertices[j + 1]
        const d = barrier.depth(c * x - s * y, s * x + c * y, vertices[j + 2])
        vertices[j] += c * d * barrier.x
        vertices[j + 1] -= s * d * barrier.x
        vertices[j + 2] += d * barrier.z
      }
    if (p.role === 'hero' && power > 0) {
      const offset = columns / 2
      for (let i = 0; i < n; i++) {
        const a = i * 3,
          b = (Math.floor(i / (columns + 1)) * (columns + 1) + offset) * 3
        const pinch = 0.811 * taper[i] * power
        for (let j = 0; j < 3; j++) vertices[a + j] += pinch * (vertices[b + j] - vertices[a + j])
      }
    }
    const mid = Math.floor(p.columns / 2) * 3
    mesh.position.fromArray(points, mid).multiplyScalar(1 - show)
    mesh.scale.setScalar(show)
    position.needsUpdate = true
    g.computeVertexNormals()
    if (tears) tears.closeNormals(g.getAttribute('normal').array, damage)
    g.boundingSphere = null
  }
  return {
    mesh,
    pose,
    dispose() {
      mesh.removeFromParent()
      g.dispose()
      material.dispose()
    },
  }
}

export function dress(actor: Performer, take: Take) {
  if (take.role !== actor.role) throw Error('Cloth pattern and role differ')
  const group = new Group()
  group.name = 'Wind simulation'
  const sheets = take.patterns.map(sheet)
  const fast = actor.costume.children.filter((c) => c.name.includes(' streamer '))
  const visibility = fast.map((c) => c.visible)
  group.add(...sheets.map((s) => s.mesh))
  actor.body.add(group)
  function seek(seconds: number) {
    const t = Math.min(take.duration, Math.max(0, seconds))
    const key = take.at(t)
    const power = clamp(key.power ?? 0),
      clock = key.clock ?? t
    actor.pose(clock, key.action, key.phase, power, key.blend, key.drawing)
    for (const node of fast) node.visible = false
    const frames = take.read(t)
    sheets.forEach(({ pose }, i) => pose(frames[i], key, t, take.transfer))
    return key
  }
  function dispose() {
    for (const s of sheets) s.dispose()
    group.removeFromParent()
    fast.forEach((s, i) => (s.visible = visibility[i]))
  }
  return { group, seek, dispose }
}
