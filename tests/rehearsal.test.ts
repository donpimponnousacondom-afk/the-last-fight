import test from 'node:test'
import assert from 'node:assert/strict'
import type { FramebufferTexture, WebGLRenderer } from 'three'
import type { RecordFrame } from '../src/action/show'
import { fps, length } from '../src/battle/story'
import { beats, contactRange } from '../src/action/review'
import {
  cacheMiB,
  exposureCount,
  rehearsalRange,
  stepWithin,
  Rehearsal,
  RehearsalClock,
} from '../src/action/rehearsal'

test('Rehearsal fits one bounded 1080p span across any marker or endpoint', () => {
  assert.equal(cacheMiB, 712)
  assert.equal(exposureCount / fps, 1.5)
  for (const { frame } of beats) assert.deepEqual(rehearsalRange(frame), contactRange(frame))
  for (let i = 0; i < length; i++) {
    const { start, end } = rehearsalRange(i)
    assert.ok(start >= 0 && start <= i && i < end && end <= length)
    assert.equal(end - start, 90)
  }
  assert.deepEqual(rehearsalRange(0), { start: 0, end: 90 })
  assert.deepEqual(rehearsalRange(length - 1), { start: length - 90, end: length })
})

test('Forward, backward and ten-frame steps wrap inside the prepared beat', () => {
  const { start, end } = rehearsalRange(4560)
  assert.equal(stepWithin(start, 4559, 1), 4560)
  assert.equal(stepWithin(start, end - 1, 1), start)
  assert.equal(stepWithin(start, start, -1), end - 1)
  for (let i = start; i < end; i++)
    for (const delta of [-181, -90, -10, -1, 0, 1, 10, 90, 181]) {
      const next = stepWithin(start, i, delta)
      assert.ok(next >= start && next < end)
      assert.equal(stepWithin(start, next, -delta), i)
    }
})

test('At normal or slow speed the cached clock shows every drawing, including on high-refresh displays', () => {
  for (const rate of [0.1, 0.25, 0.5, 1]) {
    for (const refresh of [60, 90, 120, 144, 240]) {
      const clock = new RehearsalClock()
      let count = 0
      for (let i = 0; i <= refresh * 10; i++) {
        const stamp = 123456.78 + (i * 1000) / refresh
        const n = clock.advance(stamp, rate)
        assert.ok(n === 0 || n === 1)
        count += n
      }
      assert.equal(count, rate * 10 * fps, 'speed ' + rate + ' display ' + refresh)
    }
  }
})

test('Delayed callbacks, speed changes and pauses cannot skip a held contact', () => {
  const c = new RehearsalClock()
  assert.equal(c.advance(0, 1), 0)
  for (let i = 1; i <= 180; i++) {
    const now = (i * 1000) / 60 + 0.179 * Math.sin(i)
    assert.equal(c.advance(now, 1), 1)
  }
  assert.equal(c.advance(50000, 1), 1)
  c.reset()
  assert.equal(c.advance(98000, 0.25), 0)
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 7, 8].map((i) => c.advance(98000 + (i * 1000) / 60, 0.25)),
    [0, 0, 0, 1, 0, 0, 0, 1],
  )
  c.reset()
  assert.equal(c.advance(99999, 1), 0)
  assert.equal(c.advance(99999, 1), 0)
})

test('Cancel, failed allocation and exit each release every owned exposure once', () => {
  // Pure counters stand in for the copy fence. No canvas or GPU is created.
  let made = 0,
    released = 0,
    error = 0
  const counters = {
    getContext: () => ({
      drawingBufferWidth: 1920,
      drawingBufferHeight: 1080,
      NO_ERROR: 0,
      getError: () => error,
    }),
    copyFramebufferToTexture(image: FramebufferTexture) {
      made++
      image.addEventListener('dispose', () => released++)
    },
  } as unknown as WebGLRenderer
  const pose: RecordFrame = {
    shot: { position: [1, 2, 3], target: [0, 0, 0], fov: 28, roll: 0 },
    blur: 29,
    focus: 1,
    actors: [],
  }
  const short = new Rehearsal(4560)
  assert.equal(made, 0)
  assert.throws(() => short.capture(counters, short.next + 1, pose))
  assert.equal(made, 0)
  for (let i = 0; i < 5; i++) short.capture(counters, short.next, pose)
  assert.throws(() => short.begin())
  short.dispose()
  short.dispose()
  assert.equal(short.prepared, 0)
  assert.equal(released, 5)
  assert.throws(() => short.capture(counters, short.next, pose))

  const fail = new Rehearsal(0)
  fail.capture(counters, fail.next, pose)
  error = 1
  assert.throws(() => fail.capture(counters, fail.next, pose))
  assert.equal(fail.prepared, 1)
  assert.equal(released, 6)
  fail.dispose()
  assert.equal(released, made)

  error = 0
  const full = new Rehearsal(4284, 4320)
  assert.equal(full.range.start, 4284)
  for (let i = 0; i < exposureCount; i++) full.capture(counters, full.next, pose)
  assert.throws(() => full.capture(counters, full.next, pose))
  full.begin()
  assert.equal(full.ready, true)
  assert.equal(full.prepared, exposureCount)
  full.dispose()
  assert.equal(released, made)
})
