import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 } from 'three'
import { flight, paving } from '../src/battle/facade-flight'

const yAxis = new Vector3(0, 1, 0)
const brick = {
  origin: new Vector3(2, 7, 3.8),
  velocity: new Vector3(1, 1.3, 1.8),
  omega: new Vector3(4, 8, -3),
  half: new Vector3(0.13, 0.06, 0.11),
}
test('An unconstrained brick follows a ballistic arc and spins about its launch axis', () => {
  const arc = flight(brick)
  const p = new Vector3(),
    q = new Quaternion()
  for (const t of [0, 0.121, 0.734, 0.919]) {
    arc.at(t, p, q)
    const expected = brick.origin.clone().addScaledVector(brick.velocity, t)
    expected.y -= 9.81 * 0.5 * t * t
    const turn = new Quaternion().setFromAxisAngle(
      brick.omega.clone().normalize(),
      brick.omega.length() * t,
    )
    assert.ok(expected.distanceTo(p) < 1e-10)
    assert.ok(Math.abs(turn.dot(q)) > 1 - 1e-10)
  }
  assert.ok(arc.contacts >= 2)
})

test('Glass and brick land on the sidewalk, step and road with no submerged corner, in either direction', () => {
  const p = new Vector3(),
    q = new Quaternion()
  for (const [z, glass] of [
    [4.13, false],
    [6.91, true],
    [7.451, false],
    [8.65, true],
  ] as const) {
    const half = glass ? new Vector3(0.231, 0.184, 0.007) : brick.half
    const arc = flight({
      ...brick,
      origin: new Vector3(-3.8, 4.611, z),
      velocity: new Vector3(0.415, 0.295, 0),
      glass,
      half,
    })
    for (let i = 381; i >= 0; i--) {
      arc.at(i / 120, p, q)
      const n = yAxis.clone().applyQuaternion(q.clone().invert())
      const low = p.y - Math.abs(n.x) * half.x - Math.abs(n.y) * half.y - Math.abs(n.z) * half.z
      assert.ok(low >= paving(p.x, p.z) - 1e-7)
      if (i / 120 >= arc.finish) {
        assert.ok(p.distanceTo(arc.end) < 1e-10)
        assert.ok(Math.abs(low - paving(p.x, p.z)) < 1e-7)
      }
    }
    arc.at(0.39, p, q)
    const state = [...p.toArray(), ...q.toArray()]
    arc.at(12, p, q)
    arc.at(0.39, p, q)
    assert.deepEqual([...p.toArray(), ...q.toArray()], state)
  }
})
