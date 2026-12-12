import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Material, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three'
import { makeBus, makeMailbox, makeWindowCat, type Miniature } from '../src/battle/miniatures'

function named(model: Miniature, label: string) {
  const node = model.body.getObjectByName(label)
  assert.ok(node, label)
  return node
}

function bounds(obj: Object3D) {
  obj.updateWorldMatrix(true, true)
  return new Box3().setFromObject(obj, true)
}

function snapshot(model: Miniature) {
  const rows: unknown[] = []
  model.body.updateMatrixWorld(true)
  model.body.traverse((node) => {
    rows.push([node.name, node.visible, node.matrixWorld.toArray()])
    if (node instanceof Mesh) rows.push([node.material.opacity, node.material.color.getHex()])
  })
  return rows
}

test('set pieces support random access, preserve parent blocking and release their own buffers once', () => {
  for (const create of [makeBus, makeWindowCat, makeMailbox]) {
    const prop = create()
    prop.body.position.set(-5.43, 4, 21)
    prop.body.rotation.y = 0.773
    prop.body.scale.setScalar(0.23)
    prop.body.updateMatrix()
    const placement = prop.body.matrix.clone()
    prop.pose(0.827, 0.321, 0.62)
    const saved = snapshot(prop)
    prop.pose(52, 1, 1)
    prop.pose(0, 0, 0)
    prop.pose(0.827, 0.321, 0.62)
    assert.deepEqual(snapshot(prop), saved)
    assert.ok(prop.body.matrix.equals(placement))
    const surfaces = new Set<Material>()
    let releases = 0,
      meshes = 0
    prop.body.traverse((node) => {
      if (node instanceof Mesh) {
        meshes++
        node.geometry.addEventListener('dispose', () => releases++)
        surfaces.add(node.material)
        for (const attribute of ['position', 'normal', 'color']) {
          assert.ok(node.geometry.getAttribute(attribute).array.every(Number.isFinite))
        }
      }
    })
    assert.ok(meshes < 50, 'fixed details must stay batched')
    for (const material of surfaces) material.addEventListener('dispose', () => releases++)
    const visitor = new Mesh()
    prop.body.add(visitor)
    visitor.geometry.addEventListener('dispose', () => assert.fail('actor belongs to the director'))
    prop.dispose()
    prop.dispose()
    assert.equal(releases, meshes + surfaces.size)
  }
})

test('the M6 boards through two clear doorways, flashes, hovers its seats and separates into grounded pieces', () => {
  const bus = makeBus()
  const parked = bounds(bus.body)
  assert.ok(Math.abs(parked.min.x + 5.345) < 0.01)
  assert.ok(Math.abs(parked.max.x - 5.345) < 0.01)
  assert.ok(Math.abs(parked.max.y - 3.142) < 0.01)
  const lights: MeshBasicMaterial[] = []
  bus.body.traverse((n) => {
    if (n instanceof Mesh && n.material.name === 'hazards') lights.push(n.material)
  })
  assert.ok(lights.length >= 4)
  assert.equal(new Set(lights).size, 1)
  const lit = lights[0].color.getHex()
  bus.pose(0.412, 0, 1)
  assert.notEqual(lights[0].color.getHex(), lit)
  for (const label of ['Curb front panel', 'Curb rear panel']) {
    const panel = named(bus, label)
    const aft = bounds(panel.getObjectByName('Aft door leaf')!)
    const front = bounds(panel.getObjectByName('Forward door leaf')!)
    assert.ok(front.min.x - aft.max.x > 1, 'open leaves leave a metre free')
  }
  bus.pose(63.3, 0.54)
  const seats = bounds(named(bus, 'Floating seats'))
  assert.ok(seats.min.y > 2)
  assert.ok(seats.max.y + 1 < bounds(named(bus, 'Ventilator')).min.y)
  assert.ok(seats.min.y > 1 + bounds(named(bus, 'Curb front panel')).max.y)
  bus.pose(66, 1)
  const pieces = bus.body.children.filter(
    (n) => !['Floor and wheel wells', 'Floating seats'].includes(n.name),
  )
  for (const [i, piece] of pieces.entries()) {
    const box = bounds(piece)
    assert.ok(box.min.y >= -1e-5, piece.name)
    for (const other of pieces.slice(i + 1)) {
      assert.equal(box.intersectsBox(bounds(other)), false, piece.name + ' and ' + other.name)
    }
  }
  bus.dispose()
})

test('the cat taps twice, carries the sill and lets the surrounding bricks recede', () => {
  const window = makeWindowCat()
  const sill = named(window, 'Floating window')
  const paw = named(window, 'Paw tap')
  const bricks = named(window, 'Fourth floor · brick surround')
  assert.equal(bricks.visible, true)
  assert.equal(bounds(window.body).max.y, 3)
  for (const [seconds, raised] of [
    [0.13, false],
    [0.9, true],
    [1.231, false],
    [1.55, true],
    [2.43, false],
  ] as const) {
    window.pose(seconds)
    assert.equal(paw.rotation.z < 1, raised)
  }
  window.pose(153, 1, 1)
  assert.equal(bricks.visible, false)
  assert.ok(sill.position.z > 0.17)
  assert.ok(bounds(sill).min.y > 0.035)
  assert.ok(paw.rotation.z < 1)
  assert.ok(sill.getObjectByName('Ears'))
  window.dispose()
})

test('the blue mailbox rocks and falls without passing through the tabletop', () => {
  const mailbox = makeMailbox()
  const scout = named(mailbox, 'One more wave')
  assert.equal(scout.visible, false)
  const dimensions = bounds(mailbox.body).getSize(new Vector3())
  assert.ok(dimensions.y > 1.16 && dimensions.y < 1.19)
  for (let i = 0; i <= 60; i++) {
    mailbox.pose(162 + i / 60, i / 60)
    const ground = bounds(mailbox.body).min.y
    assert.ok(ground >= -1e-5 && ground < 0.03, 'contact at frame ' + i)
  }
  assert.ok(bounds(mailbox.body).max.x > 1.55)
  assert.equal(scout.visible, true)
  mailbox.pose(163, 1, 0)
  assert.equal(scout.visible, false)
  mailbox.dispose()
})
