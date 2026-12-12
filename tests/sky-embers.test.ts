import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { Group, Mesh, Vector3 } from 'three'
import { stage } from '../src/action/stage'
import { skyActor } from '../src/action/sky-silk'
import { emberWake, hotHems } from '../src/action/sky-embers'
import { performer } from '../src/battle/company'
import type { Board } from '../src/battle/panel-renderer'
import { cues } from '../src/battle/story'

test('all six wakes follow the pinched hems, release into the air and survive a reverse seek', () => {
  const board = {
    model: { tower: new Group() },
    scene: new Group(),
    lights: new Group(),
  } as unknown as Board
  const d = stage(board, cues[28])
  const hero = performer('hero')
  const lead = skyActor(d, hero, 'hero')
  const wake = emberWake(d, lead.cloth, hero)
  const batch = d.temp.getObjectByName('Six tails · flying embers') as Mesh
  const lines = board.lights.getObjectByName('Six tails · hot threads') as Mesh
  const g = batch.geometry
  assert.equal(lines.geometry, g)
  const edge = g.getAttribute('edge'),
    points = g.getAttribute('position'),
    fuel = g.getAttribute('fuel')
  let disposed = 0
  g.addEventListener('dispose', () => disposed++)
  for (const mesh of [batch, lines]) {
    assert.ok(!Array.isArray(mesh.material))
    mesh.material.addEventListener('dispose', () => disposed++)
  }
  const digest = () => {
    const hash = createHash('sha256')
    hash.update(String(g.drawRange.count))
    for (const a of [g.index!, ...Object.values(g.attributes)])
      hash.update(new Uint8Array(a.array.buffer))
    return hash.digest('hex')
  }
  const seek = (s: number) => {
    lead(s)
    wake(s)
    assert.equal(lines.visible, batch.visible)
    const strokes: Vector3[] = []
    const sparks = new Map<number, { at: Vector3; heat: number }>()
    for (let i = 0; i < points.count; i += 2) {
      if (edge.getX(i) >= 0) continue
      const at = new Vector3().fromBufferAttribute(points, i)
      assert.ok(Number.isFinite(at.lengthSq()))
      if (edge.getZ(i) === 0 && edge.getY(i) === 0) strokes.push(at)
      if (edge.getZ(i) === 1 && edge.getY(i) === 1) sparks.set(edge.getW(i), { at, heat: fuel.getX(i) })
    }
    return { strokes, sparks }
  }
  try {
    // Land on a fractional shutter time first. Compare against the actual
    // rendered corner, including solver interpolation and cloth taper.
    const s = 93.33917
    const first = seek(s)
    const saved = digest()
    assert.equal(first.strokes.length, 6)
    const after = seek(s + 0.111)
    let detached = 0
    for (const [id, p] of first.sparks) {
      const later = after.sparks.get(id)
      if (!later) continue
      assert.ok(later.heat <= p.heat)
      if (p.at.distanceTo(later.at) > 0.14) detached++
    }
    assert.ok(detached > 16, 'embers should outlive their launching exposure')
    const sheets = hero.body.getObjectByName('Wind simulation')!.children as Mesh[]
    for (const time of [92.37, 92.7415, 92.954, 93.067, 93.181, 93.36, 94.08, 95.448]) {
      const { strokes } = seek(time)
      const actual = sheets
        .filter((m) => m.visible && m.scale.y > 0.43)
        .map((m) => {
          const uv = m.geometry.getAttribute('uv')
          for (let i = 0; i < uv.count; i++) {
            if (uv.getX(i) === 1 && uv.getY(i) === 0)
              return m.localToWorld(
                new Vector3().fromBufferAttribute(m.geometry.getAttribute('position'), i),
              )
          }
          throw new Error('missing fork in scarf')
        })
      const hot = hotHems(time)
      assert.equal(hot.length, actual.length)
      actual.forEach((v, i) => {
        assert.ok(v.distanceTo(hot[i]) < 0.000002)
        assert.ok(strokes.some((p) => p.distanceTo(v) < 0.000003))
      })
      hot[0].setScalar(-50)
      assert.ok(hotHems(time)[0].distanceTo(actual[0]) < 0.000002)
    }
    assert.equal(seek(92.558).strokes.length, 2)
    assert.equal(seek(94.116).strokes.length, 6)
    // Crossing a cached simulation tick must not re-seed the spray or
    // change the direction of the luminous root on a subframe exposure.
    const left = seek(93.2 - 1e-6),
      right = seek(93.2 + 1e-6)
    left.strokes.forEach((v, i) => assert.ok(v.distanceTo(right.strokes[i]) < 0.00008))
    for (const [id, p] of left.sparks) {
      const other = right.sparks.get(id)
      if (other) assert.ok(p.at.distanceTo(other.at) < 0.00008)
    }
    const settled = seek(95.227)
    assert.ok(settled.sparks.size < first.sparks.size * 0.45)
    for (const t of [96, 91.917]) {
      seek(t)
      assert.equal(batch.visible, false)
      assert.equal(g.drawRange.count, 0)
      assert.deepEqual(hotHems(t), [])
    }
    seek(s)
    assert.equal(digest(), saved)
  } finally {
    d.dispose()
    hero.dispose()
  }
  assert.equal(disposed, 3)
  assert.equal(batch.parent, null)
  assert.equal(lines.parent, null)
  assert.deepEqual(hotHems(93.318), [])
})
