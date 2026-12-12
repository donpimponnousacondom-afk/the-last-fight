import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, InstancedMesh, Matrix4, Mesh, type BufferGeometry, type ShaderMaterial } from 'three'
import { makePressure, pressureSpeed } from '../src/battle/pressure'

function wave(seed = 501) {
  const pulse = makePressure(0xffaa27, seed)
  const find = (prefix: string) => {
    const mesh = pulse.body.children.find((layer) => layer.name.startsWith(prefix))
    assert.ok(mesh instanceof Mesh, prefix)
    return mesh as Mesh<BufferGeometry, ShaderMaterial>
  }
  const chips = pulse.body.children.find((layer) => layer.name.startsWith('Set dressing'))
  const dust = pulse.body.children.find((layer) => layer.name.startsWith('Wake'))
  assert.ok(chips instanceof InstancedMesh && dust instanceof InstancedMesh)
  return {
    ...pulse,
    chips,
    dust,
    ink: find('Two frames'),
    flash: find('White gold'),
    air: find('Air'),
    ground: find('Pavement'),
  }
}

test('two ink frames, a short white-gold flare and a fading ring share one absolute clock', () => {
  const p = wave()
  assert.equal(p.body.visible, false)
  for (const [age, power] of [
    [-0.001, 1],
    [0.12, 0],
    [0.12, -1],
  ]) {
    p.sample(age, power)
    assert.equal(p.body.visible, false)
  }
  assert.throws(() => p.sample(NaN), RangeError)
  assert.throws(() => p.sample(0.01, Infinity), RangeError)
  p.sample(0, 7)
  assert.equal(p.ground.material.uniforms.gain.value, 1)
  assert.ok(p.body.visible && p.ink.visible && p.flash.visible && p.ground.visible)
  const first = p.ink.geometry.attributes.position.array.slice()
  p.sample(1 / 60)
  assert.ok(p.ink.visible)
  assert.notDeepEqual(first, p.ink.geometry.attributes.position.array)
  p.sample(2 / 60)
  assert.ok(!p.ink.visible && p.flash.visible)
  p.sample(0.16)
  assert.ok(!p.flash.visible && p.ground.visible && p.air.visible)
  p.sample(0.9)
  assert.ok(!p.dust.visible && !p.air.visible && !p.ground.visible && p.chips.visible)
  p.dispose()
})

test('the luminous spine crosses both sides at the same time as the pavement', () => {
  const p = wave()
  assert.equal(pressureSpeed, 11)
  for (const x of [2.3, 4.6]) {
    p.sample(x / 11)
    assert.ok(Math.abs(p.ground.material.uniforms.front.value - x) < 1e-6)
    const { position, pigment } = p.air.geometry.attributes
    let left = 0,
      right = 0
    // Each ribbon pair straddles the crest. The hottest continuous band
    // is the pale spine, with its brightest point around waist height.
    for (let i = 0; i < position.count; i += 2) {
      if (pigment.getX(i) !== Math.fround(3.8)) continue
      const center = (position.getX(i) + position.getX(i + 1)) * 0.5
      left = Math.min(left, center)
      right = Math.max(right, center)
    }
    assert.ok(Math.abs(right - x) < 0.002 && Math.abs(left + x) < 0.002)
  }
  p.dispose()
})

test('seek, remount and independent construction preserve all drawn samples for a given seed', () => {
  function snapshot(p: ReturnType<typeof wave>) {
    p.sample(0.307, 0.84)
    const { geometry: g } = p.air
    const index = g.index!.array.slice()
    const n = Math.max(...index) + 1
    assert.ok(n <= g.attributes.position.count && index.length % 3 === 0)
    return {
      index,
      positions: g.attributes.position.array.slice(),
      colors: g.attributes.pigment.array.slice(),
      dust: p.dust.instanceMatrix.array.slice(),
      billows: p.dust.geometry.attributes.details.array.slice(),
      pavers: p.chips.instanceMatrix.array.slice(),
      reflections: p.chips.instanceColor!.array.slice(),
    }
  }
  const p = wave(),
    same = wave(),
    other = wave(32)
  const frame = snapshot(p)
  for (const values of Object.values(frame)) assert.ok(values.length && values.every(Number.isFinite))
  p.body.position.set(-5.4, 0.15, 3.8)
  p.body.rotation.set(0.03, -0.21, 0.007)
  p.body.scale.set(-1.1, 1.1, 1.1)
  p.body.updateMatrix()
  const transform = p.body.matrix.clone()
  for (const t of [0.6, 1.51, -3, 0, 0.81, 0.107]) p.sample(t, 0.37)
  assert.deepEqual(frame, snapshot(p))
  assert.deepEqual(frame, snapshot(same))
  assert.notDeepEqual(frame.pavers, snapshot(other).pavers)
  p.body.updateMatrix()
  assert.deepEqual(p.body.matrix, transform)
  for (const piece of [p, same, other]) piece.dispose()
})

test('tilting fragments follow ballistic arcs, never sink through the street and finally stay put', () => {
  const p = wave()
  const m = new Matrix4()
  const v = p.chips.geometry.getAttribute('position')
  let highest = 0
  for (let f = 0; f <= 186; f++) {
    p.sample(f / 120)
    for (let i = 0; i < p.chips.count; i++) {
      p.chips.getMatrixAt(i, m)
      const e = m.elements
      let lowest = Infinity
      for (let j = 0; j < v.count; j++) {
        lowest = Math.min(lowest, e[1] * v.getX(j) + e[5] * v.getY(j) + e[9] * v.getZ(j) + e[13])
      }
      assert.ok(Number.isFinite(lowest) && lowest >= -1e-6)
      highest = Math.max(highest, lowest)
      if (f === 186) assert.ok(Math.abs(lowest) < 1e-6)
    }
  }
  assert.ok(highest > 0.38 && highest < 1.2)
  const rest = p.chips.instanceMatrix.array.slice()
  p.sample(9)
  assert.deepEqual(rest, p.chips.instanceMatrix.array)
  p.dispose()
})

test('all seven passes release their geometry, material and instance buffers exactly once', () => {
  const p = wave()
  const scene = new Group()
  scene.add(p.body)
  let count = 0
  const disposed = () => count++
  for (const layer of p.body.children) {
    assert.ok(layer instanceof Mesh)
    layer.geometry.addEventListener('dispose', disposed)
    layer.material.addEventListener('dispose', disposed)
    if (layer instanceof InstancedMesh) layer.addEventListener('dispose', disposed)
  }
  p.dispose()
  p.dispose()
  assert.equal(count, 7 * 2 + 3)
  assert.equal(p.body.children.length, 0)
  assert.equal(scene.children.length, 0)
})
