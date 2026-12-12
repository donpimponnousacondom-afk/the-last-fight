import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { Box3, BufferGeometry, Material, Mesh, MeshBasicMaterial, type Object3D } from 'three'
import {
  bakeFrame,
  crushSeconds,
  frameHz,
  seekFrame,
  station,
  xs,
  ys,
  zs,
} from '../src/battle/bus-frame'
import { makeBus, type Bus } from '../src/battle/miniature-bus'
import { ease } from '../src/battle/miniature-kit'

test('the M6 cage takes a permanent set, springs back and keeps its cross sections ordered', () => {
  const bake = bakeFrame()
  assert.equal(bake.frames.length, 1 + frameHz * crushSeconds)
  assert.ok(bake.yieldCount > 100)
  assert.ok(bake.permanentSet > 0.15)
  const index = (i: number, j: number, k: number) => station(i, j, k) * 3
  const roof = index(9, ys.length - 1, 3) + 1
  const tip = index(0, 0, zs.length - 1) + 1
  const samples = bake.frames
  assert.equal(samples[0][roof], 0)
  assert.ok(samples[24][roof] < -1.7)
  assert.ok(samples[53][tip] > samples[24][tip] + 0.13)
  assert.ok(samples.at(-1)![roof] < -1.5)
  for (const field of samples) {
    for (let i = 0; i < xs.length; i++)
      for (let j = 0; j < ys.length; j++)
        for (let k = 0; k < zs.length; k++) {
          const a = index(i, j, k)
          if (i) assert.ok(xs[i] + field[a] > xs[i - 1] + field[index(i - 1, j, k)])
          if (j) assert.ok(ys[j] + field[a + 1] > ys[j - 1] + field[index(i, j - 1, k) + 1])
          else assert.ok(ys[j] + field[a + 1] > 0.1)
          if (k) assert.ok(zs[k] + field[a + 2] > zs[k - 1] + field[index(i, j, k - 1) + 2])
        }
  }
  const shutter = new Float32Array(samples[0].length)
  seekFrame(bake, 24.25 / (samples.length - 1), shutter)
  assert.ok(Math.abs(shutter[roof] - (0.75 * samples[24][roof] + 0.25 * samples[25][roof])) < 1e-6)
})

function bounds(node: Object3D) {
  node.updateWorldMatrix(true, true)
  return new Box3().setFromObject(node, true)
}

function fingerprint(bus: Bus) {
  const hash = createHash('sha256')
  bus.body.updateMatrixWorld(true)
  bus.body.traverse((n) => {
    hash.update(JSON.stringify([n.name, n.visible, n.matrixWorld.elements]))
    if (n instanceof Mesh) {
      hash.update(n.material.color.getHexString())
      for (const field of ['position', 'normal', 'color']) {
        const attr = n.geometry.getAttribute(field)
        const array = attr.array
        hash.update(new Uint8Array(array.buffer, array.byteOffset, array.byteLength))
      }
    }
  })
  return hash.digest('hex')
}

test('the street bus keeps working doors, grounded wheels, broken glazing and reversible loose pieces', () => {
  const bus = makeBus('crush')
  const find = (name: string) => {
    const obj = bus.body.getObjectByName(name)
    assert.ok(obj, name)
    return obj
  }
  const slide = (u: number) => -1.362 * ease(u, 0, 0.899)
  const parts = find('Tempered glass and paint flakes')
  assert.ok(parts instanceof Mesh && parts.userData.loose)
  const positions = parts.geometry.getAttribute('position').array as Float32Array
  const alert = (find('Headboard · hazards') as Mesh).material
  assert.ok(alert instanceof MeshBasicMaterial)
  const idle = fingerprint(bus),
    lights = alert.color.getHex()
  const parked = bounds(bus.body)
  assert.ok(Math.abs(parked.min.x + 5.345) < 0.01 && Math.abs(parked.max.x - 5.345) < 0.01)
  assert.ok(Math.abs(parked.max.y - 3.142) < 0.01)
  assert.equal(parts.visible, false)
  bus.pose(0.412, 0, 1)
  assert.notEqual(alert.color.getHex(), lights)
  for (const name of ['Curb rear panel', 'Curb front panel']) {
    const panel = find(name)
    const a = panel.getObjectByName('Aft door leaf')!
    const b = panel.getObjectByName('Forward door leaf')!
    assert.ok(bounds(b).min.x - bounds(a).max.x > 1)
  }
  const time = 0.13675
  bus.pose(17.14, time, 1, slide)
  const crushed = fingerprint(bus)
  assert.ok(bounds(find('Ventilator')).min.y < 1)
  assert.ok(bounds(find('Seat frames')).max.y < 1.95)
  assert.ok(parts.visible)
  assert.ok(bounds(parts).max.y > 1)
  let failures = 0
  bus.body.traverse((n) => {
    if (n instanceof Mesh && n.material.name === 'smoked windows') {
      const cut = n.geometry.getAttribute('fracture')
      if (cut.getW(0) < time) failures++
    }
  })
  assert.ok(failures > 0)
  const tireNames = ['Front curb wheel', 'Front road wheel', 'Rear curb wheel', 'Rear road wheel']
  for (const q of [0.01, 0.055, 0.116, 0.251, 0.43, 0.634, 0.812, 1]) {
    bus.pose(4, q, 0, slide)
    for (const name of tireNames) {
      const tyre = bounds(find(name))
      assert.ok(tyre.min.y >= 0 && tyre.min.y < 0.003)
    }
    assert.ok(bounds(find('Floor and wheel wells')).min.y > 0.06)
    assert.ok(bounds(find('Roof hatches')).max.y > 2.65)
  }
  assert.ok(bounds(find('Ventilator')).min.y < 1)
  assert.ok(bounds(parts).max.y < 0.025)
  assert.ok(bounds(parts).min.y >= 0)
  // The coach is still sliding while the final fragments have already settled.
  const atRest = positions.slice()
  bus.pose(32, 0.82, 0, slide)
  for (let i = 2; i < positions.length; i += 3) {
    assert.ok(Math.abs(positions[i] + slide(0.82) - (atRest[i] + slide(1))) < 1e-6)
  }
  bus.pose(0)
  assert.equal(fingerprint(bus), idle)
  bus.pose(17.14, time, 1, slide)
  assert.equal(fingerprint(bus), crushed)
  const paints = new Set<Material>()
  let meshes = 0,
    freed = 0
  bus.body.traverse((n) => {
    if (n instanceof Mesh) {
      meshes++
      paints.add(n.material)
      n.geometry.addEventListener('dispose', () => freed++)
    }
  })
  assert.ok(meshes < 50)
  for (const paint of paints) paint.addEventListener('dispose', () => freed++)
  const visitor = new Mesh(new BufferGeometry(), new MeshBasicMaterial())
  bus.body.add(visitor)
  bus.dispose()
  bus.dispose()
  assert.equal(freed, meshes + paints.size)
  assert.deepEqual(bus.body.children, [visitor])
  visitor.geometry.dispose()
  visitor.material.dispose()
})
