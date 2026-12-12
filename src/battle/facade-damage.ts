import {
  BufferGeometry,
  Group,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Vector3,
} from 'three'
import { seededRandom } from '../diorama/construction.js'
import { loosePieces } from './facade-debris'
import { courses, openRooms } from './facade-courses'
import { glazing, lights } from './facade-glass'
import { fittings } from './facade-trim'
import { pressure, type Bay, type Piecework } from './facade-surface'

type Unit = { body: Group; rest: Vector3; index: number }
type Source = Mesh<BufferGeometry, Material>

// Convert the batched model's coordinates back to metres in Spring Street
// space. At rest the layer transforms are translations. Remember them now,
// even when the first requested frame is an orbital shot after the impacts.
function shapeAt(unit: Unit, source: Source) {
  source.updateMatrix()
  const transform = new Matrix4()
    .makeTranslation(unit.rest.x, unit.rest.y, unit.rest.z)
    .multiply(source.matrix)
  const shape = source.geometry.clone().applyMatrix4(transform)
  shape.computeBoundingBox()
  return shape
}

function elevations(units: Unit[]) {
  const bays = new Map<number, Bay>()
  for (const u of units)
    for (const node of u.body.children) {
      if (!(node instanceof Mesh)) continue
      const mat = node.material
      if (!(mat instanceof MeshStandardMaterial) || !mat.map || mat.emissiveMap !== mat.map) continue
      const geo = shapeAt(u, node)
      const { min: l, max: h } = geo.boundingBox!
      if (l.z > 2.8 && h.z - l.z < 0.002 && h.y - l.y > 8 && h.x - l.x > 4)
        bays.set(u.index, {
          index: u.index,
          x: (h.x + l.x) / 2,
          width: h.x - l.x,
          front: l.z - 0.012,
          height: h.y,
        })
      geo.dispose()
    }
  return bays
}

function replace(work: Piecework) {
  const { source, shape, bay } = work
  const mat = source.material
  const { min: l, max: h } = shape.boundingBox!
  const dz = h.z - l.z,
    width = h.x - l.x,
    height = h.y - l.y
  if (h.z < bay.front - 1.339 || l.z > bay.front + 1.67) return false
  if (mat instanceof MeshStandardMaterial) {
    if (mat.map && mat.emissiveMap === mat.map && dz < 0.002 && height > 8 && width > 4)
      return courses(work)
    if (dz > 9 && height > 8 && width > 3.74 && l.z < 0 && h.y <= bay.height + 0.066)
      return openRooms(work)
    if (mat.transparent && Math.abs(mat.opacity - 0.078) < 0.001 && l.y < 0.62) return glazing(work)
  }
  if (mat instanceof MeshBasicMaterial && mat.map) {
    if (l.y > 3.611 && dz < 0.002 && Math.abs(l.z - bay.front + 0.192) < 0.004) return glazing(work)
    if (l.y < 0.253 && width > 1 && height > 2.41 && dz < 0.002) return lights(work)
  }
  return fittings(work)
}

function build(units: Unit[], body: Group) {
  const bays = elevations(units)
  const animate: ((clock: number) => void)[] = []
  const allocated = new Set<Material>()
  const own = <T extends Material>(m: T) => {
    allocated.add(m)
    return m
  }
  const random = seededRandom(68135)
  const debris = loosePieces(random)
  const layers: { group: Group; originals: Source[]; at: number }[] = []
  for (const unit of units) {
    const bay = bays.get(unit.index)
    if (!bay) continue
    debris.from(unit.body, unit.rest)
    const group = new Group()
    group.name = 'Masonry returns · ' + unit.body.name
    group.position.copy(unit.rest).negate()
    const originals: Source[] = []
    for (const node of unit.body.children) {
      if (
        !(node instanceof Mesh) ||
        !node.visible ||
        Array.isArray(node.material) ||
        !node.geometry.index
      )
        continue
      const source = node as Source
      const shape = shapeAt(unit, source)
      if (replace({ source, shape, group, bay, random, own, animate: (fn) => animate.push(fn), debris }))
        originals.push(source)
      if (!group.children.some((child) => child instanceof Mesh && child.geometry === shape))
        shape.dispose()
    }
    if (!originals.length) continue
    group.visible = false
    unit.body.add(group)
    const at = pressure(bay, bay.x, 1.77).at - 0.118
    layers.push({ group, originals, at })
  }

  const loose = debris.bake(body)
  body.traverse((node) => {
    if (node instanceof Mesh) own(node.material)
  })
  function pose(clock: number) {
    for (const { group, originals, at } of layers) {
      const on = clock > 0 && clock >= at
      if (on === group.visible) continue
      for (const original of originals) original.visible = !on
      group.visible = on
    }
    if (clock <= 0) return
    for (const set of animate) set(clock)
    loose(clock)
  }
  function dispose() {
    pose(0)
    for (const group of [body, ...layers.map((l) => l.group)]) {
      group.removeFromParent()
      group.traverse((o) => {
        if (o instanceof Mesh) {
          o.geometry.dispose()
          if ('isInstancedMesh' in o) o.dispose()
        }
      })
    }
    allocated.forEach((m) => m.dispose())
  }
  return { pose, dispose }
}

// The director drives a continuous, reversible timeline. Phases 0–.2,
// .2–.4, .4–.72 and .72–1 are 2.5, 2.5, 4 and 3.5 seconds respectively.
export function createFacadeDamage(root: Group) {
  const block = root.getObjectByName('Spring St storefronts') ?? root
  const units: Unit[] = []
  for (const child of block.children) {
    const blockNumber = /^Block ([1-6]) · layer /.exec(child.name)
    if (blockNumber && child instanceof Group)
      units.push({ body: child, rest: child.position.clone(), index: Number(blockNumber[1]) - 1 })
  }
  const body = new Group()
  body.name = 'Spalled masonry and glass'
  body.visible = false
  block.add(body)
  let rig: ReturnType<typeof build> | undefined
  let last = 0
  function prepare() {
    rig ??= build(units, body)
  }
  function pose(amount: number) {
    const clock = 12.5 * Math.min(1, Math.max(0, Number.isFinite(amount) ? amount : 0))
    if (clock === last) return
    if (clock > 0) prepare()
    body.visible = clock > 0
    rig?.pose(clock)
    last = clock
  }
  function dispose() {
    rig?.dispose()
    rig = undefined
    body.removeFromParent()
  }
  return { body, prepare, pose, dispose }
}
