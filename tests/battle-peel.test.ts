import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { Box3, InstancedMesh, Mesh, Vector3, Group, MeshStandardMaterial, type Material } from 'three'
import { makePeel } from '../src/battle/peel'

function named(body: Group, name: string) {
  const found = body.getObjectByName(name)
  assert.ok(found, name)
  return found
}

function renderedState(body: Group) {
  body.updateMatrixWorld(true)
  const hash = createHash('sha256')
  body.traverseVisible((node) => {
    if (!(node instanceof Mesh)) return
    hash.update(node.name).update(JSON.stringify(node.matrixWorld.elements))
    hash.update(JSON.stringify(node.geometry.drawRange))
    for (const attr of ['position', 'normal', 'color']) {
      const data: Float32Array | undefined = node.geometry.getAttribute(attr)?.array
      if (data) {
        assert.ok(data.every(Number.isFinite))
        hash.update(data)
      }
    }
    if (node instanceof InstancedMesh) hash.update(node.instanceMatrix.array)
  })
  return hash.digest('hex')
}

test('the crossing can be placed and scrubbed in either direction without changing the quiet street', () => {
  const { body, pose, dispose } = makePeel()
  body.position.set(0.56, -1.62, 1.96)
  body.rotation.y = 1.214
  body.updateMatrix()
  const original = body.matrix.clone()
  const blank = renderedState(body)
  assert.equal(blank, createHash('sha256').digest('hex'))
  const samples = [
    [4.19, 0.31, 0],
    [6.02, 1, 0],
    [47.83, 1, 0.51],
    [82.4, 1, 1],
    [96.7, 0, 0.136],
  ] as const
  const states = samples.map(([time, open, roll]) => {
    pose(time, open, roll)
    return renderedState(body)
  })
  assert.equal(new Set(states).size, samples.length)
  for (let i = samples.length - 1; i >= 0; i--) {
    const [time, open, roll] = samples[i]
    pose(time, open, roll)
    assert.equal(renderedState(body), states[i])
  }
  pose(9, -0.31, -8.1)
  assert.equal(renderedState(body), blank)
  assert.ok(original.equals(body.matrix))
  dispose()
})

test('the opening reaches the front cutaway and leaves a clear central path past both half stripes', () => {
  const { body, pose, dispose } = makePeel()
  pose(0, 0.14, 0)
  assert.ok(named(body, 'Half stripe 1 L').visible)
  assert.equal(named(body, 'Half stripe 6 R').visible, false)
  pose(0, 1, 0)
  body.updateMatrixWorld(true)
  const opening = new Box3().setFromObject(named(body, 'Tunnel ribs'))
  assert.ok(Math.abs(opening.getCenter(new Vector3()).x - 1.5) < 0.01)
  assert.ok(opening.max.x - opening.min.x > 6 && opening.max.x - opening.min.x < 6.7)
  assert.ok(opening.min.z < 10 && opening.max.z > 13.83)
  assert.ok(opening.min.y > 0.03 && opening.max.y < 0.05)
  const cut = new Box3().setFromObject(named(body, 'Tunnel'))
  assert.ok(cut.min.y < -1.17 && cut.max.z < 13.93)
  let flaps = 0,
    pipes = 0
  body.traverseVisible((node) => {
    if (!(node instanceof Group)) return
    if (node.name.startsWith('Half stripe')) flaps++
    else if (node.name.startsWith('Service pipe')) pipes++
    else return
    const box = new Box3().setFromObject(node)
    assert.ok(box.max.x < 0.4 || box.min.x > 2.6, node.name + ' obstructs the plunge')
  })
  assert.equal(flaps, 12)
  assert.equal(pipes, 6)
  dispose()
})

test('the wave starts on the left, takes 36 metres of lane paint into the sky and preserves arc length', () => {
  const { body, pose, dispose } = makePeel()
  pose(2, 0, 0.02)
  const first = named(body, 'Flying lane 1') as Mesh
  const initial = new Box3().setFromObject(first)
  assert.ok(initial.min.x < -17.9 && initial.max.x < -17)
  pose(3, 0, 0.44)
  const midway = new Box3().setFromObject(first)
  assert.ok(midway.min.x > -10 && midway.max.x > 0 && midway.max.y > 9)
  pose(5, 0, 1)
  const all = new Box3()
  for (let i = 1; i <= 6; i++) {
    const lane = named(body, 'Flying lane ' + i) as Mesh
    all.expandByObject(lane)
    const p = lane.geometry.getAttribute('position')
    const uv = lane.geometry.getAttribute('uv')
    const prev = new Vector3()
    let length = 0
    // Each top face uses the first two vertices of a cross-section.
    for (let k = 0; k < p.count; k += 14) {
      const midpoint = new Vector3()
        .fromBufferAttribute(p, k)
        .lerp(new Vector3().fromBufferAttribute(p, k + 1), 0.5)
      if (k) length += prev.distanceTo(midpoint)
      prev.copy(midpoint)
    }
    assert.ok(Math.abs(length - 36) < 0.005, 'lane ' + i + ' stretched to ' + length)
    assert.equal(uv.getX(0), 1)
    assert.equal(uv.getX(p.count - 14), 0)
  }
  assert.ok(all.min.y > 1.5 && all.max.y > 16 && all.max.y < 22)
  assert.ok(all.max.x > 16)
  dispose()
})

test('the peel releases its asphalt map, instances and geometry once and keeps external props alive', () => {
  const { body, pose, dispose } = makePeel()
  pose(0, 0.91, 0.44)
  const resources = new Set<Material>()
  let meshes = 0,
    released = 0
  const count = () => released++
  body.traverse((node) => {
    if (!(node instanceof Mesh)) return
    node.geometry.addEventListener('dispose', count)
    resources.add(node.material)
    meshes++
  })
  for (const mat of resources) mat.addEventListener('dispose', count)
  const material = (named(body, 'Flying lane 1') as Mesh).material
  assert.ok(material instanceof MeshStandardMaterial && material.map)
  material.map.addEventListener('dispose', count)
  const chips = named(body, 'Road chips') as InstancedMesh
  chips.addEventListener('dispose', count)
  const visitor = new Mesh()
  visitor.geometry.addEventListener('dispose', () => assert.fail('foreign resource'))
  body.add(visitor)
  dispose()
  dispose()
  assert.equal(released, meshes + resources.size + 2)
})
