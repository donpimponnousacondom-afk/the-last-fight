import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Matrix4,
  Vector3,
  Sprite,
  SpriteMaterial,
} from 'three'
import { platformDamage } from '../src/action/platform-damage'
import { duelHits } from '../src/action/rival'

function build() {
  const root = new Group()
  const original = new PlaneGeometry(45.5, 4.2)
  const glazed = new Mesh(original, new MeshStandardMaterial({ emissiveIntensity: 0.54 }))
  glazed.position.set(-1.25, -3.3, 5.182)
  root.add(glazed)
  const fittings = [-15.48, -1.48, 2.02, 5.52].map((x) => {
    const pivot = new Group()
    const bulbs = new MeshBasicMaterial()
    const glow = new Sprite(new SpriteMaterial({ opacity: 0.313 }))
    return { pivot, bulbs, glow, x, z: 8.14, arm: 1.078 }
  })
  const damage = platformDamage(glazed, fittings, duelHits)
  return { original, glazed, root, fittings, ...damage }
}
test('Only struck tiles shed pieces and the original undamaged platform can be revisited', () => {
  const s = build()
  const { wall, roof, glazed, original, damaged, fittings } = s
  const snapshot = (t: number) => {
    const n = s.pose(t)
    const digest = createHash('sha256')
    for (const g of [wall.chips, roof.plaster, roof.sparks]) {
      const a = g.instanceMatrix.array
      digest.update(new Uint8Array(a.buffer, 0, g.count * 16 * 4))
    }
    for (const l of fittings)
      digest.update(JSON.stringify([l.pivot.rotation.z, l.bulbs.color, l.glow.material.opacity]))
    return { n, digest: digest.digest('hex'), area: wall.surface.drawRange.count }
  }
  const clean = snapshot(17)
  assert.equal(damaged.visible, false)
  assert.equal(glazed.geometry, original)
  assert.equal(wall.chips.count, 0)
  const white = snapshot(23.23)
  const exit = snapshot(27.1)
  const returnShot = snapshot(81.93)
  const last = snapshot(85.32)
  assert.ok(white.n > 4 && white.n < exit.n && exit.n < returnShot.n && returnShot.n < last.n)
  assert.ok(last.n <= wall.count)
  assert.equal(last.area, clean.area - 6 * last.n)
  assert.equal(wall.chips.count, 4 * last.n)
  assert.ok(roof.plaster.count > 400)
  assert.ok(glazed.material.emissiveIntensity < 0.339)
  assert.ok(fittings.some((l) => l.bulbs.color.r < 0.15))
  assert.ok(fittings.some((l) => l.pivot.rotation.z < -0.3))
  assert.equal(fittings[0].bulbs.color.r, 1)
  assert.deepEqual(snapshot(23.23), white)
  assert.deepEqual(snapshot(85.32), last)
  assert.deepEqual(snapshot(17), clean)
  assert.equal(glazed.material.emissiveIntensity, 0.54)
  assert.ok(fittings.every((l) => l.glow.material.opacity === 0.313))
  s.dispose()
  assert.equal(s.root.children.length, 1)
  assert.equal(glazed.geometry, original)
})
test('The landing solver seats the tumbling glazed fronts and edges on the platform', () => {
  const s = build()
  const m = new Matrix4(),
    p = new Vector3()
  const { chips } = s.wall
  s.pose(92)
  assert.equal(chips.count, s.wall.count * 4)
  const pos = chips.geometry.getAttribute('position')
  let settled = 0,
    teeth = 0
  for (let i = 0; i < chips.count; i++) {
    chips.getMatrixAt(i, m)
    assert.ok(m.elements.every(Number.isFinite) && m.determinant() > 0)
    let low = Infinity,
      high = -Infinity
    for (let j = 0; j < pos.count; j++) {
      p.fromBufferAttribute(pos, j).applyMatrix4(m)
      assert.ok(p.y >= -7.215)
      low = Math.min(low, p.y)
      high = Math.max(high, p.y)
    }
    if (high < -5.314) {
      settled++
      assert.ok(Math.abs(low + 5.387) < 0.003 || Math.abs(low + 7.214) < 0.003)
    } else teeth++
  }
  assert.ok(settled > 0.65 * chips.count && teeth > 0.05 * chips.count)
  s.dispose()
})
