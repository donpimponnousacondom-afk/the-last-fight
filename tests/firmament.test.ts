import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, ShaderMaterial, Vector3, type Object3D } from 'three'
import { firmament } from '../src/action/firmament'
import { release, stopZ } from '../src/action/orbit'
import type { Stage } from '../src/action/stage'

function setup() {
  const body = new Group()
  const ends: (() => void)[] = []
  const sample = firmament({
    group: (...items: Object3D[]) => body.add(...items),
    ends: (done: () => void) => ends.push(done),
  } as Stage)
  const [dial, network] = body.children
  assert.ok(dial instanceof Mesh && network instanceof Mesh)
  assert.ok(network.material instanceof ShaderMaterial)
  const u = network.material.uniforms
  const frame = (t: number) => {
    sample(t)
    body.updateMatrixWorld(true)
    return {
      matrix: dial.matrixWorld.toArray(),
      state: Object.values(u).map((v) => v.value),
    }
  }
  return { body, dial, network, sample, frame, u, dispose: () => ends.forEach((end) => end()) }
}

test('the alignment is anchored on the street and reproduces exactly on reverse seeks', () => {
  const f = setup()
  for (const t of [0, 6.3, 14.8, 15.5]) {
    f.sample(t)
    assert.equal(f.body.visible, false)
  }
  const hold = f.frame(10.21)
  assert.equal(f.body.visible, true)
  assert.equal(f.body.position.z, stopZ)
  assert.ok(f.dial.getWorldPosition(new Vector3()).z < stopZ)
  assert.equal(f.u.align.value, 1)
  assert.equal(f.u.opening.value, 0)
  const open = f.frame(12.96)
  assert.notDeepEqual(open, hold)
  assert.ok(f.dial.getWorldDirection(new Vector3()).y > 0.999)
  assert.equal(f.u.opening.value, 1)
  assert.equal(f.u.fade.value, 0)
  f.sample(14.09)
  assert.ok(f.u.fade.value > 0 && f.u.fade.value < 1)
  assert.deepEqual(f.frame(10.21), hold)
  assert.deepEqual(f.frame(12.96), open)
  f.dispose()
})

test('the spherical front advances at 13 metres per second before easing into its perimeter', () => {
  const f = setup()
  f.sample(release)
  const origin = f.u.distanceOut.value
  for (const x of [2.3, 4.6, 13]) {
    f.sample(release + x / 13)
    assert.ok(Math.abs(f.u.distanceOut.value - origin - x) < 1e-8)
  }
  let previous = origin
  for (let k = 1; k <= 235; k++) {
    const { matrix, state } = f.frame(release + k / 60)
    assert.ok(matrix.every(Number.isFinite) && state.every(Number.isFinite))
    const r = f.u.distanceOut.value
    assert.ok(r >= previous && r - previous <= 13 / 60 + 1e-8)
    previous = r
  }
  assert.ok(previous > 24 && previous < 28)
  f.dispose()
})

test('all route strips and stop quads share the unit sphere in two unlit HDR draws', () => {
  const f = setup()
  const { position, track } = f.network.geometry.attributes
  const point = new Vector3()
  let stations = 0
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i)
    assert.ok(Math.abs(point.length() - 1) < 1e-6)
    if (track.getW(i) > 0) stations++
  }
  assert.ok(stations > 4 * 64 && stations % 4 === 0)
  assert.ok(f.network.geometry.index!.array.every((i: number) => i < position.count))
  assert.equal(f.body.children.length, 2)
  let released = 0
  for (const layer of [f.network, f.dial]) {
    assert.ok(layer.material.transparent && !layer.material.depthWrite)
    layer.geometry.addEventListener('dispose', () => released++)
    layer.material.addEventListener('dispose', () => released++)
  }
  f.dispose()
  assert.equal(released, 4)
})
