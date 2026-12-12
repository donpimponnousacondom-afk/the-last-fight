import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh } from 'three'
import { makeArcade } from '../src/battle/arcade-gear'
import {
  deckFlex,
  decks,
  deckPose,
  awning,
  fireEscape,
  windowArrival,
  echoCounter,
  echoParry,
} from '../src/battle/landings'
import { implosion, outward } from '../src/battle/motor'
import { catchTimes, runningMark } from '../src/action/street-gear'
import { streetPosition, roofClash } from '../src/action/street-motion'
import { throwAt } from '../src/action/bounds'
import { drawing } from '../src/action/motion'
import { road } from '../src/action/stage'
import { pavingHeight } from '../src/action/aftermath'
import { splitHeight } from '../src/action/impact'

test('all five held silhouettes clear the head and support plane at 120 Hz', () => {
  for (const [id, a, b, hand] of [
    ['double-take', 30, roofClash, 'right'],
    ['third-rail', 30, throwAt, 'left'],
    ['daybreak', catchTimes[0], implosion, 'right'],
    ['express', catchTimes[1], echoCounter, 'left'],
    ['rush-hour', catchTimes[2], echoParry, 'right'],
  ] as const) {
    const g = makeArcade(id),
      mesh = g.body.children[0] as Mesh
    for (let n = Math.ceil(a * 120); n <= Math.floor(b * 120); n++) {
      const actor = streetPosition(n / 120),
        pose = drawing(actor.key)
      const wrist = pose.arms[hand === 'left' ? 0 : 1].wrist
      const [ang, bend, delay, size, yaw = 0] = runningMark(actor.t, hand)
      g.setMotion(bend, delay)
      g.animate(actor.t, 0.74)
      const xy = mesh.geometry.attributes.position.array
      let low = Infinity,
        closest = Infinity
      const c = size * Math.cos(ang),
        s = size * Math.sin(ang),
        bank = Math.cos(yaw)
      const pitch = Math.cos(actor.roll),
        tilt = Math.sin(actor.roll)
      for (let i = 0; i < xy.length; i += 3) {
        const x = wrist.x + bank * (xy[i] * c - xy[i + 1] * s)
        const y = wrist.y + xy[i] * s + xy[i + 1] * c
        low = Math.min(low, y * pitch + x * tilt)
        closest = Math.min(closest, (x - pose.head.x) ** 2 + (y - pose.head.y) ** 2)
      }
      assert.ok(closest > 0.222 ** 2, `${id} crossed the face at F ${n / 2}`)
      assert.ok(low > 0.002, `${id} extends through the floor at F ${n / 2} (height ${low})`)
    }
    g.dispose()
  }
})
test('each landing has structural support, flex and a flat rest after the release', () => {
  for (const [i, at] of [awning, fireEscape, windowArrival].entries()) {
    const footing = deckPose(at, i)
    const p = streetPosition(at)
    const base = decks[i]
    assert.ok(Math.abs(footing.x - p.x) < base.w / 2)
    assert.ok(base.back < p.z && p.z < base.front)
    assert.ok(Math.abs(footing.y - p.y) < 0.0001)
    assert.ok(deckFlex(at + 0.05, i) < -0.023)
  }
  for (let i = 0; i < decks.length; i++) {
    const still = deckPose(outward + 3.1, i)
    assert.ok(Math.abs(still.rx) < 0.16 && Math.abs(still.rz) < 0.05)
    assert.ok(still.y < 0.59)
    for (let j = 0; j < 20; j++) deckPose(56 + j, i)
    assert.deepEqual(deckPose(outward + 3.1, i), still)
  }
  assert.ok(pavingHeight - road - splitHeight > 0.004)
})

test('both bounds on the curb clear the road without elbows popping through the frame', () => {
  // Eight samples per exposure catch a bent joint flipping around its
  // wrist axis, even if neither neighbouring output frame shows the flip.
  const rate = 480
  const p = (n: number) => drawing(streetPosition(n / rate).key)
  const start = Math.ceil(31.73 * rate)
  let previous = p(start)
  for (let n = start + 1; n <= 32.842 * rate; n++) {
    const pose = p(n)
    for (const i of [0, 1]) {
      const knee = pose.legs[i].knee.distanceTo(previous.legs[i].knee)
      const elbow = pose.arms[i].elbow.distanceTo(previous.arms[i].elbow)
      assert.ok(Math.max(knee, elbow) < 0.058, 'joint flip at ' + n / rate)
      assert.ok(pose.arms[i].wrist.distanceTo(pose.arms[i].start) < 0.666)
    }
    assert.ok(pose.head.distanceTo(previous.head) < 0.023)
    previous = pose
  }
  for (const s of [32.188, 32.641]) {
    const { y, key } = streetPosition(s)
    const p = drawing(key)
    assert.ok(y > road + 0.1 && p.legs.every((leg) => leg.toe.y > 0.065))
  }
})
