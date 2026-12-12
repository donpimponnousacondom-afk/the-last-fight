import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  Box3,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Raycaster,
  Triangle,
  Vector3,
} from 'three'
import { makeTaxiDamage } from '../src/battle/taxi-damage'
import { batchMeshes, createKit } from '../src/diorama/construction.js'
import { makeCarFactory, makeContactShadow, wheelGeometry } from '../src/diorama/cars.js'
import { halfTrack, halfWheelbase, tireRadius } from '../src/diorama/paths.js'

// Use the original batched traffic sedan, including its trims, curved glass
// and decals. Only 2D texture painting is omitted from the CPU rehearsal.
function original() {
  const doc = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const gradient = () => ({ addColorStop() {} })
  const context = {
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    fillRect() {},
    fillText() {},
    arc() {},
    beginPath() {},
    fill() {},
  }
  const value = { createElement: () => ({ getContext: () => context }) }
  Object.defineProperty(globalThis, 'document', { configurable: true, value })
  try {
    const kit = createKit(new Group())
    const model = makeCarFactory(kit, makeContactShadow())(0xffad03)
    batchMeshes(kit.root)
    return model.root as Group
  } finally {
    if (doc) Object.defineProperty(globalThis, 'document', doc)
    else Reflect.deleteProperty(globalThis, 'document')
  }
}

function meshes(root: Group) {
  const result: Mesh[] = []
  root.traverse((n) => {
    if (n instanceof Mesh) result.push(n)
  })
  return result
}
function snapshot(root: Group) {
  const hash = createHash('sha256')
  root.updateMatrixWorld(true)
  for (const node of meshes(root)) {
    const g = node.geometry
    hash.update(JSON.stringify([node.name, node.visible, node.matrixWorld.elements, g.drawRange]))
    for (const a of Object.values(g.attributes)) hash.update(a.array)
    if (g.index) hash.update(g.index.array)
  }
  return hash.digest('hex')
}

function checkGlass(cab: Group, index: number) {
  const pane = meshes(cab).find(
    (n) => n.material instanceof MeshStandardMaterial && n.material.transparent,
  )!
  const web = cab.getObjectByName('Safety glass · ' + (index + 1))
  assert.ok(web instanceof Mesh && web.parent === pane.parent)
  const pos = web.geometry.getAttribute('position'),
    ix = pane.geometry.index!.array
  const surface = pane.geometry.getAttribute('position')
  assert.ok(pos.count > 180)
  assert.ok(
    web.geometry.getAttribute('color').array.some((c: number, j: number) => j % 4 === 3 && c > 0.4),
  )
  const tri = new Triangle(),
    sample = new Vector3(),
    nearest = new Vector3()
  for (let n = 0; n < pos.count; n += Math.ceil(pos.count / 9)) {
    sample.fromBufferAttribute(pos, n)
    let gap = Infinity
    for (let k = 0; k < ix.length; k += 3) {
      tri.a.fromBufferAttribute(surface, ix[k])
      tri.b.fromBufferAttribute(surface, ix[k + 1])
      tri.c.fromBufferAttribute(surface, ix[k + 2])
      gap = Math.min(gap, sample.distanceTo(tri.closestPointToPoint(sample, nearest)))
    }
    assert.ok(gap < 0.0041, 'fracture detached from glazing by ' + gap + ' m')
  }
}

test('all five collisions bend unique portions of the original taxi and return the shared model intact', () => {
  const traffic = original(),
    source = snapshot(traffic)
  const tyre = new Mesh(wheelGeometry(), new MeshStandardMaterial({ vertexColors: true }))
  const contacts = new Set<string>()
  for (let i = 0; i < 5; i++) {
    const cab = traffic.clone(true)
    const wheels = Array.from({ length: 4 }, (_, j) => {
      const wheel = tyre.clone()
      wheel.userData.wheelIndex = j
      wheel.rotation.y = j % 2 ? 0 : Math.PI
      wheel.position.set(
        j > 1 ? halfWheelbase : -halfWheelbase,
        tireRadius,
        j % 2 ? halfTrack : -halfTrack,
      )
      cab.add(wheel)
      return wheel
    })
    const base = meshes(cab).map((m) => ({ mesh: m, geometry: m.geometry, material: m.material }))
    const paint = base.find((m) => m.material instanceof MeshPhysicalMaterial)!
    const rest = paint.geometry.getAttribute('position')
    const before = snapshot(cab)
    const rig = makeTaxiDamage(cab, i)
    assert.equal(snapshot(cab), before)
    assert.throws(() => rig.pose(NaN), RangeError)
    const ray = new Raycaster(new Vector3(0, 2, 0.43), new Vector3(0, -1, 0))
    const p = new Vector3(),
      q = new Vector3()
    let peak = 0
    for (const amount of [0, 0.125, 0.25, 0.476, 0.794, 1]) {
      const height = rig.roof(amount)
      rig.pose(amount)
      cab.updateMatrixWorld(true)
      const actual = ray.intersectObject(paint.mesh, false)[0]
      assert.ok(actual && Math.abs(actual.point.y - height) < 1e-5, 'foot support at ' + amount)
      if (!amount) continue
      const live = paint.mesh.geometry.getAttribute('position')
      assert.ok(live.count > rest.count)
      let displacement = 0,
        where = 0
      for (let j = 0; j < rest.count; j++) {
        const d = p.fromBufferAttribute(rest, j).distanceTo(q.fromBufferAttribute(live, j))
        if (d > displacement) {
          displacement = d
          where = j
        }
      }
      if (i < 4 && amount === 0.25) {
        assert.ok(height < 1.38 && height > 1.24)
        assert.ok(displacement < 0.18)
        assert.equal(cab.getObjectByName('Safety glass · ' + (i + 1)), undefined)
      }
      if (amount === 0.794) peak = displacement
      if (amount === 1) {
        assert.ok(displacement > 0.36 && displacement < peak - 0.042, 'yield and rebound')
        p.fromBufferAttribute(rest, where)
        contacts.add(
          p
            .toArray()
            .map((n) => n.toFixed(1))
            .join(','),
        )
        if (i === 4) assert.ok(height < 1.1)
        if (i === 0 || i === 2)
          assert.ok(cab.getObjectByName(i === 0 ? 'Twisted trunk lid' : 'Buckled bonnet'))
        checkGlass(cab, i)
      }
    }
    assert.ok(wheels.some((w) => Math.abs(w.rotation.x) > 0.1))
    for (const wheel of wheels) {
      assert.equal(wheel.geometry, tyre.geometry)
      assert.ok(new Box3().setFromObject(wheel, true).min.y > -0.005)
    }
    const owned = new Set(meshes(cab).map((m) => m.geometry))
    for (const { mesh, material, geometry } of base) {
      assert.equal(mesh.material, material)
      owned.delete(geometry)
      if (!wheels.includes(mesh as typeof tyre) && mesh.parent !== cab)
        assert.notEqual(mesh.geometry, geometry)
    }
    let freed = 0
    for (const g of owned) {
      g.addEventListener('dispose', () => freed++)
      for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite))
    }
    const wreck = snapshot(cab)
    rig.pose(0)
    assert.equal(snapshot(cab), before)
    rig.pose(1)
    assert.equal(snapshot(cab), wreck)
    rig.pose(0.614)
    const mid = snapshot(cab)
    rig.roof(0.079)
    assert.equal(snapshot(cab), mid)
    rig.pose(0.1)
    rig.pose(0.614)
    assert.equal(snapshot(cab), mid)
    rig.pose(2)
    assert.equal(snapshot(cab), wreck)
    wheels[0].visible = false
    cab.position.set(6, 7, 9)
    cab.rotation.set(0.3, -0.17, 0.29)
    cab.scale.set(1, 0.93, 1)
    cab.updateMatrix()
    const layout = cab.matrix.clone()
    rig.pose(0.811)
    rig.dispose()
    rig.dispose()
    assert.equal(freed, owned.size)
    cab.updateMatrix()
    assert.ok(cab.matrix.equals(layout))
    assert.equal(wheels[0].visible, false)
    for (const { mesh, geometry } of base) assert.equal(mesh.geometry, geometry)
    assert.equal(snapshot(traffic), source)
  }
  assert.equal(contacts.size, 5)
})
