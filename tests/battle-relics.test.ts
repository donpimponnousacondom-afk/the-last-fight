import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Group, Mesh, type BufferGeometry, type ShaderMaterial } from 'three'
import { makeRelic, relics } from '../src/battle/relics'

test('every live ID has its own 640-pixel square RGBA sticker', async () => {
  const png = new Set<string>()
  for (const { id } of relics) {
    const data = await readFile(new URL('../public/gear/' + id + '.png', import.meta.url))
    assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', id)
    assert.equal(data.readUInt32BE(16), 640, id)
    assert.equal(data.readUInt32BE(20), 640, id)
    assert.equal(data[24], 8, id)
    assert.equal(data[25], 6, id)
    png.add(createHash('sha256').update(data).digest('hex'))
  }
  assert.equal(png.size, relics.length)
})

function instance(id: string) {
  const prop = makeRelic(id)
  const [ink] = prop.body.children
  assert.ok(ink instanceof Mesh)
  assert.equal(prop.body.children.length, 1)
  const { geometry, material } = ink as Mesh<BufferGeometry, ShaderMaterial>
  const positions = geometry.getAttribute('position').array as Float32Array
  const colors = geometry.getAttribute('color').array as Uint8Array
  const save = () => ({ positions: positions.slice(), colors: colors.slice() })
  return { ...prop, positions, colors, geometry, material, save }
}

test('the twelve animated emblems cover all four waves and use a single draw per owner', () => {
  assert.equal(relics.length, 12)
  assert.equal(new Set(relics.map((d) => d.id)).size, 12)
  for (const name of ['white', 'yellow', 'blue', 'red']) {
    assert.equal(relics.filter((d) => d.wave === name).length, 3)
  }
  for (const { id, socket, period } of relics) {
    const p = instance(id)
    assert.equal(p.body.userData.socket, socket)
    assert.ok(Number.isInteger(period * 60))
    assert.ok(p.geometry.index!.count > 0 && p.geometry.index!.count % 3 === 0)
    assert.ok(p.geometry.index!.array.every((i) => i < p.positions.length / 3))
    assert.equal(p.positions.length, p.colors.length)
    const layers = p.geometry.getAttribute('printLayer')
    assert.equal(layers.count, p.positions.length / 3)
    assert.equal(layers.itemSize, 2)
    assert.ok(layers.array.every(Number.isFinite))
    // A previous studio factory still returned the floating route sign.
    // No production ID may carry a mirrored label in its pigment layer.
    assert.equal(
      layers.array.some((value, j) => j % 2 === 1 && value !== 0),
      false,
      id,
    )
    assert.ok(p.material.toneMapped === false && p.material.vertexColors)
    assert.ok(!p.material.transparent)
    p.dispose()
  }
  assert.throws(() => makeRelic('missing'), RangeError)
})

test('absolute time, reverse seeks, whole cycles and remounts reproduce the same geometry and pigments', () => {
  for (const { id, period } of relics) {
    const p = instance(id)
    const s = period * 0.3726
    p.animate(s, 0.47)
    const saved = p.save()
    p.animate(0.42 + s, 1)
    assert.notDeepEqual(p.save(), saved, id)
    for (const seconds of [s, s + period, s - period, s + period * 113]) {
      p.animate(seconds, 0.47)
      assert.deepEqual(p.save(), saved, id)
    }
    const a = new Group(),
      b = new Group()
    a.add(p.body)
    p.body.position.set(0.13, -0.11, 0.32)
    p.body.scale.set(-1.3, 1.3, 1.3)
    p.body.rotation.set(0.05, 0.4, 0.27)
    p.body.updateMatrix()
    const base = p.body.matrix.clone()
    b.add(p.body)
    p.animate(s, 0.47)
    p.body.updateMatrix()
    assert.equal(a.children.length, 0)
    assert.equal(p.body.parent, b)
    assert.deepEqual(base, p.body.matrix)
    assert.deepEqual(p.save(), saved)
    p.animate(s, -1)
    const rest = p.save()
    p.animate(s, 0)
    assert.deepEqual(p.save(), rest)
    p.animate(s, 1)
    assert.notDeepEqual(p.save(), rest, id)
    assert.throws(() => p.animate(NaN), RangeError)
    assert.throws(() => p.animate(0.26, Infinity), RangeError)
    let releases = 0
    p.geometry.addEventListener('dispose', () => releases++)
    p.material.addEventListener('dispose', () => releases++)
    p.dispose()
    p.dispose()
    assert.equal(b.children.length, 0)
    assert.equal(releases, 2)
  }
})

test('continuous loops stay inside the culling volume including both sides of the seam', () => {
  for (const { id, period } of relics) {
    const p = instance(id)
    // The animation clock moves the enamel. Test the shape with the
    // driven wrist cycle that the actor supplies during performance.
    const seek = (u: number) => {
      p.setMotion(0.42 * Math.sin(Math.PI * 2 * u), 0.56 * Math.sin(Math.PI * 2 * u - 0.73))
      p.animate(period * u, 1)
    }
    seek(0)
    const previous = p.positions.slice()
    const r2 = p.geometry.boundingSphere!.radius ** 2
    let largestSquared = 0,
      motionSquared = 0
    for (let i = 1; i <= 180; i++) {
      seek(i / 180)
      for (let j = 0; j < p.positions.length; j += 3) {
        const x = p.positions[j],
          y = p.positions[j + 1],
          z = p.positions[j + 2]
        largestSquared = Math.max(largestSquared, x * x + y * y + z * z)
        motionSquared = Math.max(
          motionSquared,
          (x - previous[j]) ** 2 + (y - previous[j + 1]) ** 2 + (z - previous[j + 2]) ** 2,
        )
      }
      previous.set(p.positions)
    }
    assert.ok(largestSquared < r2, id + ' left the culling volume')
    assert.ok(motionSquared < 0.1 ** 2 && motionSquared > 0, id + ' jumped or froze')
    p.dispose()
  }
})
