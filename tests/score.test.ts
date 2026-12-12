import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { drawing } from '../src/action/motion'
import { beats } from '../src/action/review'
import { crossingHit, duelHits, heelsAt, touchdown } from '../src/action/rival-duel'
import { crownHit } from '../src/action/rival-motion'
import { meetCount } from '../src/action/rival-air'
import { burstAt, firstPulse, lastPulse, catchAt, skyPane } from '../src/action/sky-motion'
import { relayGap } from '../src/action/avenue-duet'
import { stationPasses } from '../src/action/rail-passes'
import { expressClash, rushBeat } from '../src/action/street-motion'
import { lastHits, lastTap } from '../src/action/home'
import { returnAt, touchBus } from '../src/action/bounds'
import { exitRoute, firstStep, lastStep, platformContacts, platformKick } from '../src/action/ascent'
import { clashTimes } from '../src/action/intercepts'
import { catchTimes } from '../src/action/street-gear'
import { checkAt, echoContact } from '../src/action/last-echo'
import { turnStart, turnEnd } from '../src/action/orbit'
import { braceAt, heelReturnAt } from '../src/action/circle-motion'
import { silverMarks } from '../src/action/silver'
import {
  awning,
  fireEscape,
  windowArrival,
  blueArrival,
  echoCounter,
  echoParry,
  palmOnSteel,
} from '../src/battle/landings'
import { footprint, implosion, outward, ricochet } from '../src/battle/motor'
import { fps, length } from '../src/battle/story'

const rate = 48000
const score: { event: string; frame: number; sample: number }[] = JSON.parse(
  readFileSync(new URL('../public/sound/cues.json', import.meta.url), 'utf8'),
)
function mark(name: string, t: number) {
  const entries = score.filter((s) => s.event === name)
  assert.equal(entries.length, 1, name + ' missing or duplicated')
  const cue = entries[0]
  assert.equal(cue.frame, Math.ceil(t * fps - 1e-7), name + ' shows the wrong exposure')
  assert.ok(Math.abs(cue.sample - t * rate) <= 0.500001, name + ' is out of sync')
}
test('Sound cues stay on the collision, release, and final contact frames', () => {
  let last = -1
  for (const { frame, sample } of score) {
    assert.ok(frame >= 0 && frame < length && Number.isInteger(frame))
    assert.ok(Number.isInteger(sample) && sample >= 0 && sample >= last)
    const gap = (frame * rate) / fps - sample
    assert.ok(gap >= 0 && gap <= rate / fps, 'sound outside its first exposure')
    last = sample
  }
  platformContacts.forEach((s, i) => mark('Platform contact ' + (i + 1), s))
  mark('First tread', firstStep)
  mark('Back on the street', lastStep)
  clashTimes.forEach((s, i) => mark('Street contact ' + (i + 1), s))
  catchTimes.forEach((s, i) => mark('Catch ' + ['Daybreak', 'Sundown', 'Afterburn'][i], s))
  mark('Shop canopy', awning)
  mark('Fire escape', fireEscape)
  mark('At the window', windowArrival)
  mark('Blue lands', blueArrival)
  silverMarks.forEach(([s], i) => mark('Mercury ' + (i + 1), turnStart + s))
  mark('Blue wrist lock', turnEnd + checkAt)
  mark('Pressure at the hem', turnEnd + echoContact)
  for (let i = 0; i < 5; i++) {
    mark(i === 4 ? 'Stuck spring' : 'Taxi roof ' + (i + 1), footprint(i))
    mark('Taxi recoil ' + (i + 1), ricochet(i))
  }
  mark('Back on the curb', returnAt)
  mark('Foot on the M6', touchBus)
  mark('M6 folds', implosion)
  mark('The white edge breaks free', outward)
  duelHits.forEach((s, i) => mark('Reflection ' + (i + 1), s))
  const finale = [
    'Red lands',
    'Slip',
    'Return',
    'First bounce',
    'Red counters',
    'Back to the edge',
    'Second bounce',
    'Ring out',
    'Skip',
    'Over the rim',
    'Crown snaps',
  ]
  assert.equal(finale.length, lastHits.length)
  lastHits.forEach((s, i) => mark(finale[i], 107 + s))
  mark('Title', 116.8)
})

test('The held drawings delay Yellow’s rebounds but leave the independent grating clock alone', () => {
  mark('Platform kick', platformKick)
  stationPasses.forEach(([, t], i) => mark('Platform catch ' + (i + 1), t))
  for (let i = 1; i <= 3; i++) {
    const cue = score.filter((s) => s.event === 'Relay recoil ' + i)
    assert.equal(cue.length, 1)
    const f = cue[0].frame
    const contact = expressClash + i * relayGap
    // Resolve the relay on the pose clock, including the first 70 ms
    // of hitstop. The marker must open on the first exposed reaction.
    assert.ok(rushBeat((f - 1) / fps) <= contact && rushBeat(f / fps) >= contact)
    assert.ok(Math.abs(rushBeat(cue[0].sample / rate) - contact) < 0.000022)
  }
  mark('Sparks through the grating', echoParry)
  mark('Grating splits 1', echoCounter + 0.107)
  mark('Grating splits 2', echoCounter + 0.194)
})

test('The hand seal stays clear, and Blue’s near miss precedes two weighted landings', () => {
  mark('Palm on steel', palmOnSteel)
  mark('Hand on the road', turnStart + braceAt)
  mark('Heel after the orbit', turnStart + heelReturnAt)
  mark('Fingers cross', 64.417)
  assert.deepEqual(
    score.filter((s) => s.frame >= 64 * fps && s.frame < outward * fps).map((s) => s.event),
    ['Fingers cross'],
  )
  mark('Gravity returns', 66.852)
  mark('Blue passing heel', 71.59)
  mark('Blue bounce 1', turnEnd + echoContact + 0.531)
  mark('Blue bounce 2', turnEnd + echoContact + 0.814)
  mark('Lift Blue', 74.126)
})

test('The sky answers follow all twelve pulses and Pip taps the caught pane', () => {
  mark('The crosswalk lets go', crossingHit)
  mark('Both land underground', touchdown)
  mark('Ink crown', crownHit)
  mark('The edge of the picture breaks', burstAt)
  const beat = (lastPulse - firstPulse) / 12
  for (let i = 0; i < 12; i++) {
    mark('Transfer ' + (i + 1), firstPulse + i * beat)
    if (i % 3 === 0) mark('Sky answer ' + (1 + i / 3), firstPulse + (i + meetCount) * beat)
  }
  const last = beats.find((b) => b.name === 'Sky · last pulse')
  assert.ok(last)
  mark('Transfer 12', last.time)
  mark('Pane comes loose', 103.494)
  mark('Catch the window', catchAt)
  assert.equal(skyPane(104.892).tap, 1)
  mark('Pip answers', 104.892)
  mark('Crown splits', 107 + lastHits[7] + 0.016)
  mark('Last tap', 107 + lastTap)
  assert.ok(lastTap - lastHits[10] > 0.38, 'Pip needs a clear beat after the crown')
})

test('The foley extractor follows actual shoes, holds and moving stereo sources', () => {
  type Step = [time: number, foot: 0 | 1]
  const source = fileURLToPath(new URL('../scripts/score/contacts.mjs', import.meta.url))
  const fx: { shoes: Step[]; duetSteps: Step[][]; relays: number[]; silverPaths: number[][] } =
    JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', source], { encoding: 'utf8' }))
  const ankle = (t: number, i: number) => drawing(exitRoute(t).key).legs[i].ankle.y - 0.064
  function grounded(events: Step[], lift: (t: number, i: number) => number) {
    assert.ok(events.length > 0)
    for (const [t, i] of events) {
      assert.ok(lift(t, i) < 1e-5, 'foot still off floor at ' + t)
      assert.ok(lift(t - 1 / fps, i) > 1e-5, 'duplicate footstep at ' + t)
    }
  }
  grounded(fx.shoes, ankle)
  assert.ok(
    fx.shoes.every(([t]) => t < 25.607 || t > 25.985),
    'step in midair over the scout',
  )
  for (const [i, role] of (['hero', 'red'] as const).entries()) {
    grounded(fx.duetSteps[i], (t, j) => heelsAt(t, role)[j].y)
  }
  fx.relays.forEach((s, i) =>
    assert.ok(Math.abs(rushBeat(s) - expressClash - (i + 1) * relayGap) < 1e-8),
  )
  assert.equal(fx.silverPaths.length, silverMarks.length)
  for (const path of fx.silverPaths) {
    assert.ok(path.every((v) => Number.isFinite(v) && Math.abs(v) <= 1))
    assert.ok(Math.max(...path) - Math.min(...path) > 0.5)
  }
})
