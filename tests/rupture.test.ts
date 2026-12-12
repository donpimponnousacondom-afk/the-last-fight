import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
  Texture,
  Vector3,
  type BufferAttribute,
} from 'three'
import { rupture } from '../src/action/rupture'
import { release, stopZ } from '../src/action/orbit'
import { road, type Stage } from '../src/action/stage'

function fixture() {
  const temp = new Group()
  const block = new Group(),
    foundation = new Group()
  const source = new MeshStandardMaterial()
  const map = new Texture()
  map.image = { width: 2048, height: 1280 }
  source.map = map
  foundation.name = 'Cutaway and asphalt'
  foundation.add(new Mesh(new BoxGeometry(), source))
  block.add(foundation)
  const cleanup: (() => void)[] = []
  const sample = rupture({
    temp,
    m: { stage: { block } },
    ends: (fn: () => void) => cleanup.push(fn),
  } as unknown as Stage)
  const root = temp.children[0]
  const paint = root.getObjectByName('Heaved pavement') as Mesh
  const walls = root.getObjectByName('Exposed aggregate') as Mesh
  const stones = root.getObjectByName('Street fragments') as InstancedMesh
  const sparks = root.getObjectByName('Mineral sparks') as InstancedMesh
  const cracks = root.getObjectByName('Faults and underlayment') as Mesh
  const dispose = () => cleanup.forEach((fn) => fn())
  return { sample, dispose, root, temp, paint, walls, cracks, stones, sparks, map, source }
}

function picture(f: ReturnType<typeof fixture>, t: number) {
  f.sample(t)
  const hash = createHash('sha256')
  f.root.traverseVisible((mesh) => {
    if (!(mesh instanceof Mesh)) return
    const p = mesh.geometry.getAttribute('position') as BufferAttribute
    hash.update(p.array.subarray(0, mesh.geometry.drawRange.count * 3))
    if (mesh instanceof InstancedMesh)
      hash.update(mesh.instanceMatrix.array.subarray(0, mesh.count * 16))
    if (mesh.material instanceof ShaderMaterial) hash.update(String(mesh.material.uniforms.age.value))
  })
  return hash.digest('hex')
}

test('the first seven metres follow the same shock front as the cast, with persistent cracks afterwards', () => {
  const f = fixture()
  assert.deepEqual(f.root.position.toArray(), [0, road, stopZ])
  f.sample(release - 1 / 60)
  assert.equal(f.root.visible, false)
  f.sample(release)
  assert.equal(f.paint.geometry.drawRange.count, 0)
  const p = f.cracks.geometry.getAttribute('position')
  const data = f.cracks.geometry.getAttribute('lineData')
  let outer = 0
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i)),
      delay = data.getW(i)
    outer = Math.max(outer, r)
    if (r < 7) assert.ok(Math.abs(r / 13 - delay) < 0.00001)
    else assert.ok(delay >= r / 13 - 0.00001)
  }
  assert.ok(outer > 15)
  f.sample(release + 0.175)
  const early = f.paint.geometry.drawRange.count
  assert.ok(early > 0)
  f.sample(release + 1.6)
  const full = f.paint.geometry.drawRange.count
  assert.ok(full > early * 2)
  assert.ok(f.stones.count > 300 && f.sparks.count > 100)
  f.sample(15.5)
  assert.equal(f.paint.geometry.drawRange.count, full)
  assert.equal(f.sparks.count, 0)
  assert.ok(f.cracks.visible && f.stones.count > 0)
  f.dispose()
})

test('rigid slabs clear the central metre, hang overhead and land with their original length', () => {
  const f = fixture()
  const a = new Vector3(),
    b = new Vector3(),
    m = new Matrix4()
  let original: number | undefined
  let high = 0,
    last = 0
  for (let frame = 0; frame <= 285; frame += 5) {
    f.sample(release + frame / 60)
    for (const mesh of [f.paint, f.walls]) {
      const p = mesh.geometry.getAttribute('position')
      for (let i = 0; i < mesh.geometry.drawRange.count; i++) {
        const d = Math.hypot(p.getX(i), p.getZ(i))
        assert.ok(d >= 1)
        high = Math.max(high, p.getY(i))
        if (frame === 285) last = Math.max(last, p.getY(i))
      }
      if (mesh === f.paint && mesh.geometry.drawRange.count > 0) {
        const edge = a.fromBufferAttribute(p, 0).distanceTo(b.fromBufferAttribute(p, 1))
        original ??= edge
        assert.ok(Math.abs(original - edge) < 0.00001)
      }
    }
    for (const mesh of [f.stones, f.sparks]) {
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m)
        a.setFromMatrixPosition(m)
        assert.ok(m.elements.every(Number.isFinite))
        assert.ok(Math.hypot(a.x, a.z) > 1)
      }
    }
  }
  assert.ok(high > 3.5 && high < 6)
  assert.ok(last > 0.14 && last < 0.62)
  f.dispose()
})

test('repeated seeks reproduce every visible vertex and reuse the stage paint without disposing it', () => {
  const f = fixture()
  const allocations = f.root.children.map((node) => (node as Mesh).geometry)
  const samples = [7.26, 10.857, 11.27, 12.31, 13.43, 15.5]
  const frames = samples.map((t) => picture(f, t))
  assert.equal(new Set(frames).size, samples.length)
  for (const i of [4, 2, 0, 1, 5, 3]) assert.equal(picture(f, samples[i]), frames[i])
  const paint = f.paint.material
  assert.ok(paint instanceof MeshStandardMaterial)
  assert.notEqual(paint, f.source)
  assert.equal(paint.map, f.map)
  let released = 0
  f.root.children.forEach((child, i) => {
    assert.ok(child instanceof Mesh)
    assert.equal(child.geometry, allocations[i])
    child.geometry.addEventListener('dispose', () => released++)
    child.material.addEventListener('dispose', () => released++)
    if (child instanceof InstancedMesh) child.addEventListener('dispose', () => released++)
  })
  f.source.addEventListener('dispose', () => assert.fail('stage material was released'))
  f.map.addEventListener('dispose', () => assert.fail('stage map was released'))
  f.dispose()
  assert.equal(released, allocations.length * 2 + 2)
  assert.equal(f.temp.children.length, 0)
})
