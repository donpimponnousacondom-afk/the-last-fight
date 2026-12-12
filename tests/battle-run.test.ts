import test from 'node:test'
import assert from 'node:assert/strict'
import type { Vector3 } from 'three'
import { proportions, runPhase, runStride, samplePose, type Role } from '../src/battle/cast-motion'

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`)
const climb = (bounds: number) => samplePose('hero', 'run', 0, 0, undefined, bounds)
const roles = Object.keys(proportions) as Role[]

test('both soles plant in world metres and roll onto stationary toes at every scale and facing', () => {
  assert.equal(runStride, 3.2)
  for (const role of roles)
    for (const scale of [0.71, -1.32]) {
      const size = proportions[role].scale * scale
      for (const clock of [-1, -0.5, 0, 0.5, 1]) {
        const index = Number.isInteger(clock) ? 1 : 0
        for (const u of [0, 0.02, 0.08, 0.143, 0.225, 0.242, 0.259, 0.274]) {
          const x = (clock + u) * runStride * size
          const phase = runPhase(x * Math.sign(scale), role, scale)
          const leg = samplePose(role, 'run', phase).legs[index]
          near(x + size * leg.toe.x, (clock * runStride + 0.482) * size)
          near(leg.toe.y, 0.055)
          if (u <= 0.225) {
            near(x + size * leg.ankle.x, (clock * runStride + 0.357) * size)
            near(leg.ankle.y, 0.064)
          }
          if (u === 0.274) assert.ok(leg.ankle.y > 0.13)
        }
      }
    }
})

test('the run has opposed arms, clear passes and no ankle flip or backwards drift in the air', () => {
  let last = -Infinity
  for (let i = 0; i <= 360; i++) {
    const phase = i / 360
    const p = samplePose('hero', 'run', phase)
    const { toe, ankle } = p.legs[1]
    const x = toe.x + phase * runStride
    assert.ok(x >= last - 1e-9)
    last = x
    assert.ok(toe.x - ankle.x > 0.04)
    const [far, near] = p.arms
    assert.ok(Math.hypot(far.wrist.x - near.wrist.x, far.wrist.y - near.wrist.y) > 0.14)
    if (i % 180 === 0) {
      const lead = i === 180 ? 0 : 1
      assert.ok(p.arms[lead].wrist.x < p.arms[lead].start.x - 0.3)
      assert.ok(p.arms[1 - lead].wrist.x > p.arms[1 - lead].start.x + 0.49)
    }
    if (i === 180) assert.ok(toe.y > 0.44 && ankle.y > 0.56)
  }
})

test('contact events have continuous velocities, including reverse seeks through a cycle boundary', () => {
  const dt = 1e-6
  function joints(phase: number) {
    const p = samplePose('hero', 'run', phase)
    return [p.hip, p.head, p.legs[1].ankle, p.legs[1].toe, p.legs[1].knee, p.arms[1].wrist]
  }
  for (const t of [0, 0.226, 0.274, 0.5, 0.726, 0.774, 1]) {
    const l = joints(t - dt),
      mid = joints(t),
      r = joints(t + dt)
    for (let i = 0; i < l.length; i++) {
      assert.ok(l[i].sub(mid[i]).add(r[i].sub(mid[i])).length() / dt < 0.002)
    }
  }
})

test('four-tread bounds alternate planted feet, lift the heel and fold the opposing knee high', () => {
  for (let n = 0; n <= 10; n++) {
    const lead = 1 - (n % 2)
    for (const f of n === 10 ? [0] : [0, 0.05, 0.17, 0.218, 0.26, 0.31, 0.37]) {
      const { ankle, toe } = climb(n + f).legs[lead]
      near(toe.x + 0.996 * f, 0.149)
      near(toe.y + 0.69 * f, 0.055)
      if (f <= 0.218) {
        near(ankle.x + 0.996 * f, 0.024)
        near(ankle.y + 0.69 * f, 0.064)
      }
      if (f === 0.37) assert.ok(ankle.y + 0.69 * f > 0.16)
    }
    if (n < 10) {
      const p = climb(n + 0.56),
        knee = p.legs[1 - lead].knee
      assert.ok(knee.y > p.hip.y + 0.1 && knee.x > 0.31 && p.lean > 0.48)
    }
  }
})

test('full-width limbs clear the solid stair corners between all ten landings', () => {
  // Four samples per 60 Hz frame. Each riser is the top left corner of a
  // solid quadrant. Only the supporting tread and next edge can reach us.
  for (let n = 0; n <= 480; n++) {
    const t = n / 48,
      p = climb(t)
    function capsule(a: Vector3, b: Vector3, ra: number, rb: number) {
      for (let i = 0; i <= 16; i++) {
        const f = i / 16,
          r = ra + (rb - ra) * f
        const x = 0.996 * t + a.x + (b.x - a.x) * f
        const y = 0.69 * t + a.y + (b.y - a.y) * f
        const supporting = Math.max(0, Math.min(40, 1 + Math.floor((x - 0.224) / 0.249)))
        assert.ok(y + 1e-8 >= supporting * 0.1725 + r)
        if (supporting === 40) continue
        const dx = 0.224 + supporting * 0.249 - x,
          dy = Math.max(0, y - (supporting + 1) * 0.1725)
        assert.ok(dx * dx + dy * dy >= r * r - 1e-8)
      }
    }
    for (const leg of p.legs) {
      capsule(leg.socket, leg.knee, 0.071, 0.071)
      capsule(leg.knee, leg.ankle, 0.071, 0.064)
      capsule(leg.ankle, leg.toe, 0.064, 0.055)
    }
    for (const arm of p.arms) {
      capsule(arm.start, arm.elbow, 0.061, 0.061)
      capsule(arm.elbow, arm.wrist, 0.061, 0.058)
    }
  }
})

test('stairs override only the lead run clock and blend back to level ground', () => {
  assert.deepEqual(climb(6.125), samplePose('hero', 'run', 0.78, 0, undefined, 6.125))
  assert.deepEqual(samplePose('blue', 'run', 0.38, 0, undefined, 5), samplePose('blue', 'run', 0.38))
  assert.deepEqual(samplePose('hero', 'idle', 0.38, 0, undefined, 5), samplePose('hero', 'idle', 0.38))
  const exit = (weight: number) =>
    samplePose('hero', 'run', 0, 0, { action: 'run', phase: 0.054, weight }, 10)
  assert.deepEqual(exit(1), samplePose('hero', 'run', 0.054))
  assert.deepEqual(exit(0), climb(10))
  for (const leg of exit(0.46).legs) {
    near(leg.socket.distanceTo(leg.knee), 0.45)
    near(leg.ankle.distanceTo(leg.knee), 0.45)
  }
})

test('a skid keeps the head above the hips and the leading toe just off the floor', () => {
  for (const role of roles) {
    const p = samplePose(role, 'skid', 0.48)
    assert.ok(p.head.x > p.hip.x - 0.24 && p.gaze > -0.1)
    assert.ok(p.lean > -0.45 && p.lean < -0.15)
    const rise = p.legs[0].toe.y - p.legs[0].ankle.y
    assert.ok(rise > 0 && rise < 0.035)
  }
})
