import test from 'node:test'
import assert from 'node:assert/strict'
import type { CameraPose } from '../src/studio/tracks'
import {
  adjacentBeat,
  beats,
  contactRange,
  crossingInto,
  nearestBeat,
  playbackRange,
  poolFor,
  poolStarts,
  reviewStart,
} from '../src/action/review'
import { readFileSync } from 'node:fs'
import { readProject } from '../src/studio/project'
import { cameraAt } from '../src/studio/tracks'
import { cues, atFrame, length } from '../src/battle/story'
import { railCamera } from '../src/action/rail-camera'
import { streetCamera } from '../src/action/street-camera'
import { orbitCamera, turnStart, turnEnd } from '../src/action/orbit'
import { echoCamera } from '../src/action/last-echo'
import { rivalCamera } from '../src/action/rival-motion'
import { skyCamera } from '../src/action/sky-motion'
import { homeCamera } from '../src/action/home'
import { perform } from '../src/arrival/performance'
import { exitRoute } from '../src/action/ascent'
import { drawing, spline } from '../src/action/motion'
import { performer } from '../src/battle/company'
import { performerFrame } from '../src/battle/performer-frame'
import { Vector3 } from 'three'
const p = readProject(JSON.parse(readFileSync('public/shots/arrival.json', 'utf8')))
const rail = railCamera(p),
  street = streetCamera(p)
const directed = (s: number): CameraPose => {
  if (s < 15) return cameraAt(p.keys, Math.min(p.length - 1, s * 1.2 * p.fps)) ?? p.camera
  if (s < 30) return rail(s)
  if (s < turnStart) return street(s)
  if (s < turnEnd) return orbitCamera(s - turnStart)
  if (s < 76) return echoCamera(s - turnEnd)
  if (s < 88) return rivalCamera(s)
  if (s < 107) return skyCamera(s)
  return homeCamera(s - 107)
}

test('misordered, repeated or incomplete pose keys are caught before sampling', () => {
  for (const next of [36.453, 36.458])
    assert.throws(
      () =>
        spline([
          [36.458, 1],
          [next, 2],
        ]),
      /increase in time/,
    )
  assert.throws(
    () =>
      spline([
        [0, 0, 1],
        [1, 0],
      ]),
    /Invalid motion key/,
  )
  assert.throws(
    () =>
      spline([
        [0, 0],
        [1, NaN],
      ]),
    /Invalid motion key/,
  )
  assert.throws(() => spline([[0, 0]]), /two or more keys/)
})

const distance = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]))
const delta = (a: CameraPose, b: CameraPose) => [
  distance(a.position, b.position),
  distance(a.target, b.target),
  Math.abs(a.fov - b.fov),
  Math.abs(a.roll - b.roll),
]
test('the 36 board markers and all seven actor pools share one continuous directed lens', () => {
  for (const cue of cues.slice(1)) {
    const s = cue.start / 60
    const gaps = delta(directed(s - 1e-7), directed(s + 1e-7))
    assert.ok(Math.max(...gaps) < 0.0001, cue.name + ' breaks the lens at ' + s + ': ' + gaps)
  }
  let prev = directed(0)
  for (let n = 1; n < length; n++) {
    const pose = directed(n / 60),
      diffs = delta(prev, pose)
    for (const [i, limit] of [1, 0.55, 1.2, 0.9].entries()) {
      assert.ok(diffs[i] < limit, `F${n} has a discontinuity in lens channel ${i} (${diffs[i]})`)
    }
    prev = pose
  }
})
test('the actual camera remains continuous on both sides of each impact and landing', () => {
  for (const { time, name } of beats) {
    const eps = 1e-6
    const before = directed(time - eps),
      after = directed(time + eps),
      now = directed(time)
    for (const gap of [delta(before, now), delta(now, after)])
      assert.ok(Math.max(...gap) < 0.0001, 'camera jumped at ' + name)
  }
})

test('chapter changes do not restart playback inside a continuous cast', () => {
  assert.deepEqual(poolStarts, [0, 900, 1800, 3270, 4560, 5280, 6420])
  for (const start of poolStarts.slice(1)) {
    assert.equal(crossingInto(start - 4, start + 5), start)
    assert.equal(crossingInto(start, start + 2), undefined)
  }
  for (const c of cues.slice(1)) {
    const before = atFrame(c.start - 1)
    if (poolFor(before.index + 1) === poolFor(c.index + 1)) {
      assert.equal(crossingInto(c.start - 2, c.start + 6), undefined)
    }
  }
})
test('review marks land on an exposed frame, with both handles and reversible stepping', () => {
  assert.equal(beats.length, 65)
  assert.equal(nearestBeat(3154).name, 'Fire escape · palm on steel')
  assert.equal(nearestBeat(3412).name, 'Orbit · palm in the puddle')
  assert.equal(nearestBeat(3707).name, 'Orbit · heel down')
  assert.equal(nearestBeat(1444).name, 'White · platform kick')
  assert.equal(nearestBeat(6986).name, 'Pip · last tap')
  for (const [index, b] of beats.entries()) {
    assert.equal(nearestBeat(b.frame), b)
    assert.equal(adjacentBeat(b.frame, -1), beats[index - 1])
    assert.equal(adjacentBeat(b.frame, 1), beats[index + 1])
    assert.ok(b.frame >= b.time * 60 - 1e-6 && b.frame < b.time * 60 + 1)
    const range = contactRange(b.frame)
    assert.equal(range.start, b.frame - 36)
    assert.equal(range.end - range.start, 90)
    assert.deepEqual(playbackRange(b.frame, false, b.frame), range)
    assert.equal(playbackRange(b.frame, false, undefined), undefined)
    assert.equal(playbackRange(b.frame, true, undefined), atFrame(b.frame))
  }
  assert.equal(adjacentBeat(4269, 1)?.frame, 4320)
  assert.equal(adjacentBeat(4560, -1)?.frame, 4320)
  assert.deepEqual(contactRange(4560), { start: 4524, end: 4614 })
  assert.deepEqual(reviewStart(0, 4560), { frame: 4524, centre: 4560 })
  assert.deepEqual(reviewStart(4559, 4560), { frame: 4559, centre: 4560 })
  assert.deepEqual(reviewStart(4614, 4560), { frame: 4524, centre: 4560 })
  assert.deepEqual(reviewStart(483, 0), { frame: 483, centre: undefined })
  assert.deepEqual(reviewStart(NaN, 4320), { frame: 4284, centre: 4320 })
})

test('the opening walk hands the exact wrist, head and torso coordinates to the battle rig', (t) => {
  const end = perform((p.length - 1) / p.fps)
  const { key, x, y, z, turn } = exitRoute(15)
  const lead = performer('hero')
  t.after(() => lead.dispose())
  lead.body.position.set(x, y, z)
  lead.body.rotation.y = turn
  lead.pose(15, key.action, key.phase, 0, undefined, drawing(key))
  const { joints } = performerFrame(lead)
  const expected = {
    left: end.arms[0].wrist,
    right: end.arms[1].wrist,
    head: end.head,
    core: end.hip.clone().lerp(end.shoulder, 0.5),
  }
  for (const name of ['left', 'right', 'head', 'core'] as const) {
    const goal = expected[name].clone().add(new Vector3(x, y, z))
    const gap = goal.distanceTo(new Vector3(...joints[name]))
    assert.ok(gap < 1e-8, name + ' changed by ' + gap + 'm')
  }
  assert.deepEqual([x, y, z], [end.origin.x, end.origin.y, end.origin.z])
})
