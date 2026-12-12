import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Texture,
  Vector3,
} from 'three'
import { createFacadeDamage } from '../src/battle/facade-damage'
import { protectedPane } from '../src/battle/facade-surface'
import { loosePieces } from '../src/battle/facade-debris'
import { seededRandom } from '../src/diorama/construction.js'

function bakery() {
  const block = new Group(),
    row = new Group(),
    unit = new Group()
  row.name = 'Spring St storefronts'
  unit.name = 'Block 5 · layer 0 · 0'
  unit.position.set(2.45, 1.625, -4.71)
  block.add(row)
  row.add(unit)
  const x = 2.45,
    z = 3.38,
    height = 13.92
  const add = (node: Mesh, px: number, py: number, pz: number) => {
    node.position.set(px, py, pz).sub(unit.position)
    unit.add(node)
    return node
  }
  const atlas = new Texture()
  const wall = add(
    new Mesh(
      new PlaneGeometry(5.5, height - 3.6),
      new MeshStandardMaterial({
        map: atlas,
        emissiveMap: atlas,
      }),
    ),
    x,
    (height + 3.6) / 2,
    z + 0.012,
  )
  const core = add(
    new Mesh(new BoxGeometry(5.5 - 0.574, height - 3.27, z + 12.8 - 0.579), new MeshStandardMaterial()),
    x,
    (height + 3.24) / 2,
    (z - 12.8) / 2,
  )
  add(
    new Mesh(
      new PlaneGeometry(3.21, 1.902),
      new MeshStandardMaterial({ transparent: true, opacity: 0.078 }),
    ),
    x,
    1.484,
    z + 0.043,
  )
  add(
    new Mesh(new PlaneGeometry(1.031, 2.127), new MeshBasicMaterial({ map: atlas })),
    x,
    5.32,
    z - 0.192,
  )
  add(new Mesh(new BoxGeometry(5.525, 0.305, 0.412), new MeshStandardMaterial()), x, 3.456, z + 0.018)
  const cloth = new PlaneGeometry(5.31, Math.hypot(0.468, 0.293), 32, 2).rotateX(
    -Math.atan2(0.468, 0.293),
  )
  add(new Mesh(cloth, new MeshStandardMaterial({ map: atlas })), x, 3.2025, z + 0.414)
  const sources = [...unit.children]
  const rig = createFacadeDamage(block)
  return { rig, block, row, unit, wall, core, sources, atlas }
}

test('A breach replaces only the active front, follows its layer, and restores untouched originals', () => {
  const { rig, block, row, unit, wall, core, sources, atlas } = bakery()
  const initial = wall.geometry.attributes.position.array.slice()
  let removed = 0
  for (const item of [wall.geometry, core.geometry]) item.addEventListener('dispose', () => removed++)
  ;(wall.material as MeshStandardMaterial).addEventListener('dispose', () => removed++)
  atlas.addEventListener('dispose', () => removed++)
  rig.pose(0)
  assert.equal(rig.body.visible, false)
  assert.deepEqual(unit.children, sources)
  rig.pose(0.088)
  assert.equal(wall.visible, false)
  assert.equal(core.visible, false)
  const shell = unit.getObjectByName('Load-bearing shell') as Mesh
  assert.equal(shell.geometry.index?.count, 30)
  const bonded = unit.getObjectByName('Brick atlas · bonded courses') as Mesh
  assert.ok(bonded.geometry.drawRange.count < bonded.geometry.index!.count)
  assert.equal(bonded.material, wall.material)
  assert.deepEqual(wall.geometry.attributes.position.array, initial)
  const before = bonded.getWorldPosition(new Vector3())
  unit.position.y += 2.17
  const after = bonded.getWorldPosition(new Vector3())
  assert.ok(Math.abs(after.y - before.y - 2.17) < 1e-6)
  assert.equal(rig.body.getWorldPosition(new Vector3()).y, 0)
  rig.pose(0)
  assert.ok(sources.every((node) => node.visible))
  assert.equal(bonded.parent!.visible, false)
  rig.dispose()
  assert.deepEqual(unit.children, sources)
  assert.deepEqual(row.children, [unit])
  assert.equal(block.getObjectByName('Brick atlas · bonded courses'), undefined)
  assert.equal(removed, 0)
})

test('Glass, masonry and buckled fabric return to the same subframe after any seek', () => {
  const { rig, unit } = bakery()
  const snapshot = (amount: number) => {
    rig.pose(amount)
    const brick = rig.body.children[0] as InstancedMesh
    const glass = rig.body.children[2] as Mesh
    const cloth = unit.getObjectByName('Torn awning cloth') as Mesh
    const hash = createHash('sha256')
    hash.update(brick.instanceMatrix.array.subarray(0, brick.count * 16))
    hash.update(glass.geometry.attributes.position.array.subarray(0, glass.geometry.drawRange.count * 3))
    hash.update(cloth.geometry.attributes.position.array)
    assert.ok(brick.instanceMatrix.array.every(Number.isFinite))
    assert.ok(glass.geometry.attributes.position.array.every(Number.isFinite))
    return { hash: hash.digest('hex'), count: brick.count }
  }
  const first = snapshot(0.04125)
  assert.ok(first.count > 10)
  const middle = snapshot(0.538)
  const late = snapshot(1)
  assert.ok(middle.count > first.count && late.count > middle.count)
  assert.deepEqual(snapshot(0.04125), first)
  assert.deepEqual(snapshot(0.538), middle)
  rig.pose(0)
  assert.deepEqual(snapshot(1), late)
  const blocks = rig.body.children[0] as InstancedMesh
  const transform = new Matrix4()
  for (let i = 0; i < blocks.count; i++) {
    blocks.getMatrixAt(i, transform)
    const y = transform.elements[13]
    assert.ok(y > 0.03 && y < 1.46, 'Each loose piece rests on the sidewalk, street or the pile below')
  }
  rig.dispose()
})

test('The fourth-floor cat pane is isolated from the damage field', () => {
  const bay = { x: -8.425, index: 2, width: 4.85, height: 13.82, front: 3.28 }
  for (const x of [-9.36, -8.42, -7.55])
    for (const y of [10.22, 11.31, 12.41]) assert.equal(protectedPane(bay, x, y), true)
  assert.equal(protectedPane(bay, -8.42, 5.326), false)
})

test('A cornice launches from a transformed unit but its landing stays fixed in street space', () => {
  const unit = new Group(),
    street = new Group()
  const rest = new Vector3(2.45, 7.36, 3.38),
    start = new Vector3(2.87, 13.61, 3.59)
  unit.position.set(1.35, 8.314, 5.921)
  unit.rotation.set(0.16, 0.29, -0.06)
  unit.scale.setScalar(0.817)
  const pieces = loosePieces(seededRandom(81))
  pieces.from(unit, rest)
  pieces.masonry(
    { x: 2.74, y: 12.41, at: 9.33, strength: 1 },
    ...start.toArray(),
    0.374,
    0.173,
    0.284,
    new Color(0x9a6944),
  )
  const sample = pieces.bake(street)
  const mesh = street.children[0] as InstancedMesh
  const matrix = new Matrix4(),
    p = new Vector3(),
    q = new Quaternion(),
    size = new Vector3()
  sample(9.33)
  mesh.getMatrixAt(0, matrix)
  matrix.decompose(p, q, size)
  unit.updateMatrix()
  assert.ok(p.distanceTo(start.clone().sub(rest).applyMatrix4(unit.matrix)) < 1e-5)
  assert.ok(Math.abs(q.dot(unit.quaternion)) > 0.99999)
  assert.ok(Math.abs(size.x - 0.374 * 0.817) < 1e-6)
  sample(12.5)
  mesh.getMatrixAt(0, matrix)
  const grounded = matrix.clone()
  assert.ok(grounded.elements[13] < 0.3)
  sample(9.34)
  unit.position.set(-5.3, 9.85, 4.96)
  sample(12.5)
  mesh.getMatrixAt(0, matrix)
  assert.ok(matrix.equals(grounded))
})
