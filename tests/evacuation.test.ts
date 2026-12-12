import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, MeshBasicMaterial } from 'three'
import { exitRoute } from '../src/action/ascent'
import { evacuationAt, paintEvacuation } from '../src/battle/evacuation'
import { buildCrowd } from '../src/diorama/crowd.js'
import { people, sampleActor, walkPlans } from '../src/studio/cast'

const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, `${a} vs ${b}`)

test('the evacuation picks up the arrival cut exactly and can be sampled in any order', () => {
  const cut = people.map((a) => sampleActor(a, 1079, 60, {}))
  assert.deepEqual(evacuationAt(15), cut)
  const during = evacuationAt(18.731)
  assert.ok(evacuationAt(27.35).every((p) => !p.visible))
  assert.deepEqual(evacuationAt(15), cut)
  assert.deepEqual(evacuationAt(18.731), during)
})

test('the evacuation uses only doors and sidewalks, with clear lanes past the hero and station pillars', () => {
  const paths = new Map<string, string>()
  let prev = evacuationAt(15)
  for (let n = 1; n <= 10 * 60; n++) {
    const t = 15 + n / 60,
      now = evacuationAt(t)
    const hero = exitRoute(t)
    for (let i = 0; i < now.length; i++) {
      const p = now[i],
        q = prev[i]
      if (!p.visible) {
        if (q.visible) {
          if (q.y < 0) {
            const door = q.x < 0 ? -21.11 : 19.65
            assert.ok(Math.abs(q.x - door) < 0.04 && q.z < 5.12)
            paths.set(q.id, 'door')
          } else {
            assert.ok(q.z < -15 || q.x < -24)
            paths.set(q.id, people[i].underground ? 'stairs' : 'pavement')
          }
        }
        continue
      }
      assert.ok(q.visible)
      assert.ok(Math.hypot(p.x - q.x, p.z - q.z, p.y - q.y) < 0.105)
      if (t >= 21) assert.ok(p.y >= 0.14)
      for (let j = 0; j < i; j++) {
        const other = now[j]
        if (other.visible) assert.ok(Math.hypot(other.x - p.x, other.y - p.y, other.z - p.z) > 0.66)
      }
      if (p.x > 21.8 && p.z >= 0 && p.z < 9.96) {
        assert.ok(p.x > 22.15 && p.x < 23.45)
        assert.ok(Math.abs(p.y - (0.14 - (p.z * 6.9) / 9.96)) < 0.0031)
      } else if (p.y < 0) {
        close(p.y, -6.757)
        assert.ok(Math.hypot(hero.x - p.x, hero.z - p.z, hero.y - p.y) > 1.1)
        // The west rank owns the lane in front of the pillars by this point.
        if (t >= 18.6 && p.x < 0) assert.ok(p.z < 8.6)
        for (let x = -19; x <= 16; x += 7) assert.ok(Math.hypot(p.x - x, p.z - 9.15) > 0.72)
        if (i < 29 || t > 17)
          for (const x of [-8.5, 5.5, 18.3]) {
            const dx = Math.max(0, Math.abs(p.x - x) - 1.45)
            const dz = Math.max(0, Math.abs(p.z - 6.55) - 0.255)
            assert.ok(Math.hypot(dx, dz) > 0.43)
          }
      } else {
        close(p.y, 0.1401)
        assert.ok((p.x < 14.9 && p.z < 6.9) || (p.x > 21.8 && p.z < 0))
        assert.ok(Math.hypot(p.x + 3, p.z - 5.51) > 0.64)
      }
    }
    prev = now
  }
  const count = (exit: string) => Array.from(paths.values()).filter((v) => v === exit).length
  assert.equal(count('door'), 14)
  assert.equal(count('stairs'), 2)
  assert.equal(count('pavement'), 17)
})

test('the two stair commuters load alternating treads and clear every next edge, even between frames', () => {
  const seen = new Map<number, Set<number>>()
  const last = new Map<string, number[]>()
  for (let n = 0; n < 240 * 4.5; n++) {
    const poses = evacuationAt(16.8 + n / 240)
    for (const [i, p] of poses.entries()) {
      if (p.x < 21.8 || p.z < -0.25 || p.z > 10.2) continue
      const size = walkPlans[i].scale
      for (const [k, f] of p.feet.entries()) {
        const x = p.x + (f.fx * Math.cos(p.yaw) + f.fz * Math.sin(p.yaw)) * size
        const z = p.z + (-f.fx * Math.sin(p.yaw) + f.fz * Math.cos(p.yaw)) * size
        const y = p.y + (f.fy - 0.086) * size
        const toeZ = z - 0.195 * size * Math.sin(p.yaw + f.yaw)
        const floor = 0.14 - 0.1725 * Math.max(0, Math.min(40, Math.ceil(toeZ / 0.249)))
        assert.ok(y + 1e-8 >= floor)
        const id = i + '-' + k
        if (!f.planted) {
          last.delete(id)
          continue
        }
        const before = last.get(id)
        if (before) {
          close(x, before[0])
          close(y, before[1])
          close(z, before[2])
        }
        last.set(id, [x, y, z])
        const step = Math.round((y + 6.76) / 0.1725)
        if (step > 0 && step < 40) {
          close(y, floor)
          close(z, 9.96 - step * 0.249 - 0.026)
          if (!seen.has(i)) seen.set(i, new Set())
          seen.get(i)!.add(step)
        }
      }
    }
  }
  assert.equal(seen.size, 2)
  for (const steps of seen.values())
    assert.deepEqual(
      [...steps],
      Array.from({ length: 19 }, (_, i) => 2 * i + 2),
    )
})

test('instanced commuters stand up, cast shadows on treads and preserve the original seated plans', () => {
  // Exercise the real procedural rig and its instance matrices without a renderer.
  const crowd = buildCrowd({ root: new Group() }, new MeshBasicMaterial())
  const original = crowd.people.slice()
  const torso = crowd.batches[6].instanceMatrix.array
  const shadows = crowd.batches[4].instanceMatrix.array
  const cut = people.map((a) => sampleActor(a, 1079, 60, {}))
  crowd.paint(cut)
  const before = torso.slice()
  paintEvacuation(crowd, 17.26)
  for (let i = 29; i < 33; i++) assert.ok(torso[16 * i + 13] > before[16 * i + 13] + 0.24)
  paintEvacuation(crowd, 18.34)
  for (const i of [27, 28]) {
    const n = i * 16
    assert.ok(Math.abs(shadows[n + 2]) <= 0.249)
    const row = Math.floor(shadows[n + 14] / 0.249)
    assert.ok(Math.abs(shadows[n + 13] - (0.14 - (row + 1) * 0.1725 + 0.016)) < 1e-5)
  }
  assert.ok(crowd.people.every((plan, i) => plan === original[i]))
  crowd.paint(cut)
  assert.deepEqual(torso, before)
})
