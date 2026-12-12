import assert from 'node:assert/strict'
import test from 'node:test'
import type { Vector4 } from 'three'
import { performer } from '../src/battle/company'
import { makeSign, fingerAxes, readSeal, sealDegrees } from '../src/battle/hand'
import { crossPose } from '../src/action/crossing'
import { release, turnStart } from '../src/action/orbit'

const angle = (axis: Vector4) => (Math.atan2(axis.z - axis.x, axis.w - axis.y) * 180) / Math.PI
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, a + ' and ' + b + ' differ')

test('the upright index crosses the shorter finger at 22.5 degrees', () => {
  const { front, rear, meet } = fingerAxes(1, 1)
  near(angle(front) - angle(rear), 22.5)
  assert.ok(rear.w < front.w - 0.01)
  assert.ok(front.w <= 0.24)
  for (const axis of [front, rear]) {
    const u = (meet.y - axis.y) / (axis.w - axis.y)
    assert.ok(u > 0.35 && u < 0.57, 'the cross is on both straight portions below the hooked tip')
    near(axis.x + u * (axis.z - axis.x), meet.x)
  }
  let previous = -Infinity
  for (let n = 0; n <= 120; n++) {
    const { front, rear } = fingerAxes(1, n / 120)
    const spread = angle(front) - angle(rear)
    assert.ok(spread >= previous && spread <= sealDegrees + 1e-8)
    previous = spread
  }
})

test('the hand opens, locks, sparks and leaves the wrist identically on reverse seeks', () => {
  const hero = performer('hero')
  const sign = makeSign(hero, release)
  const { hand } = sign
  const uniforms = hand.material.uniforms
  function pose(frame: number) {
    const t = frame / 60 - turnStart
    const key = crossPose(t)
    hero.body.position.fromArray(key.root!)
    hero.pose(key.clock ?? t, key.action, key.phase)
    const pt = sign.sample(t)
    assert.ok(pt.toArray().every(Number.isFinite))
    return JSON.stringify([pt, uniforms, hand.scale, hand.visible])
  }
  pose(3630)
  assert.equal(hand.visible, false)
  pose(3830)
  assert.ok(hand.visible && uniforms.open.value > 0.5 && uniforms.lock.value === 0)
  const click = pose(3866)
  assert.ok(uniforms.spark.value > 0.94)
  const hold = pose(3888)
  for (let frame = 3865; frame <= 3907; frame++) {
    pose(frame)
    assert.equal(uniforms.lock.value, 1)
    const heading = angle(uniforms.frontAxis.value) - (uniforms.tilt.value * 180) / Math.PI
    assert.ok(Math.abs(heading) < 1.3, 'front finger leans ' + heading + ' degrees on frame ' + frame)
  }
  pose(4067)
  assert.equal(hand.visible, false)
  assert.deepEqual(pose(3888), hold)
  assert.deepEqual(pose(3866), click)
  sign.dispose()
  assert.equal(hand.parent, null)
  hero.dispose()
})

test('shared angle adjustments retain the exact spark coordinate and upright front finger', () => {
  const rest = fingerAxes(1,1)
  for(const degrees of [15,20,22.5,25,30]) {
    const {front,rear,meet}=fingerAxes(1,1,degrees)
    near(angle(front)-angle(rear), degrees)
    assert.deepEqual(front,rest.front)
    assert.deepEqual(meet,rest.meet)
    const u=(meet.y-rear.y)/(rear.w-rear.y)
    near(rear.x+(rear.z-rear.x)*u,meet.x)
  }
  for(const raw of [null,NaN,'','  ','#',Infinity]) assert.equal(readSeal(raw),22.5)
  assert.deepEqual([9,'20.04',22.26,999].map(readSeal),[15,20,22.5,30])
})
