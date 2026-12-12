import {
  blueArrival,
  echoCounter,
  echoParry,
  palmOnSteel,
  awning,
  fireEscape,
  windowArrival,
} from '../battle/landings'
import { firstKick, footprint, implosion } from '../battle/motor'
import { atFrame, cues, fps, length } from '../battle/story'
import { firstStep, lastStep, platformContacts, platformKick, yellowContacts } from './ascent'
import { returnAt, touchBus } from './bounds'
import { lastHits, lastTap } from './home'
import { checkAt, echoContact } from './last-echo'
import { braceAt, heelReturnAt } from './circle-motion'
import { release, turnEnd, turnStart } from './orbit'
import { crossingHit, duelHits, touchdown } from './rival-duel'
import { crownHit } from './rival-motion'
import { burstAt, catchAt, firstPulse, lastPulse } from './sky-motion'
import { catchTimes } from './street-gear'
import { expressClash, roofClash } from './street-motion'

// These are the boundaries where a new pool of actors is constructed.
// All 36 picture marks share a single timeline. Scrubbing, shutter and
// chronophotography are allowed to sample both sides of any boundary.
export const pools = [1, 6, 12, 19, 25, 29, 34] as const
export const poolFor = (number: number) => pools.findLast((p) => p <= number) ?? 1
export const poolStarts = pools.map((p) => cues[p - 1].start)
export function crossingInto(from: number, until: number) {
  return from < 0 ? undefined : poolStarts.find((f) => from < f && f <= until)
}

// Mark the first exposed frame of a hold. Rounding down to the closest
// whole frame would often show the hand just before it arrives.
function mark(time: number, name: string) {
  return { frame: Math.ceil(time * fps - 1e-7), time, name }
}
export const beats = [
  mark(platformContacts[0], 'White · first block'),
  mark(platformContacts[1], 'White · first transfer'),
  mark(platformContacts[2], 'White · second transfer'),
  mark(platformKick, 'White · platform kick'),
  mark(platformContacts[3], 'White · break the circle'),
  mark(firstStep, 'Stairs · first tread'),
  mark(lastStep, 'Stairs · street level'),
  mark(yellowContacts[0], 'Yellow · intercept'),
  mark(yellowContacts[1], 'Yellow · counter'),
  mark(yellowContacts[2], 'Yellow · vault'),
  ...Array.from({ length: 5 }, (_, i) => mark(footprint(i), 'Taxi roof ' + (i + 1))),
  mark(roofClash, 'Yellow · roof clash'),
  mark(firstKick, 'Taxi · recoil'),
  mark(catchTimes[0], 'Catch · Daybreak'),
  mark(touchBus, 'M6 · roof landing'),
  mark(returnAt, 'M6 · curb landing'),
  mark(implosion, 'M6 · crush'),
  mark(catchTimes[1], 'Catch · Sundown'),
  mark(expressClash, 'Yellow · last charge'),
  mark(catchTimes[2], 'Catch · Afterburn'),
  mark(awning, 'Canopy · landing'),
  mark(fireEscape, 'Fire escape · landing'),
  mark(windowArrival, 'Pip · fourth floor'),
  mark(blueArrival, 'Blue · arrives'),
  mark(echoParry, 'Blue · window block'),
  mark(palmOnSteel, 'Fire escape · palm on steel'),
  mark(echoCounter, 'Blue · window counter'),
  mark(turnStart + 0.413, 'Blue · street landing'),
  mark(turnStart + 1.837, 'Blue · dodge'),
  mark(turnStart + braceAt, 'Orbit · palm in the puddle'),
  mark(turnStart + heelReturnAt, 'Orbit · heel down'),
  mark(64.8, 'Domain · hand seal'),
  mark(turnStart + release, 'Domain · release'),
  mark(turnEnd + checkAt, 'Blue · wrist lock'),
  mark(turnEnd + echoContact, 'Blue · body contact'),
  mark(76, 'Red · entrance'),
  mark(crossingHit, 'Red · street clash'),
  mark(touchdown, 'Red · station landing'),
  ...duelHits.map((t, i) => mark(t, 'Red · exchange ' + (i + 1))),
  mark(crownHit, 'Red · crown flare'),
  mark(burstAt, 'Six tails · release'),
  mark(firstPulse, 'Sky · first pulse'),
  // lastPulse is the end of count twelve. Its onset is one count earlier.
  mark(lastPulse - (lastPulse - firstPulse) / 12, 'Sky · last pulse'),
  mark(catchAt, 'Sky · catch'),
  ...lastHits.map((t, i) =>
    mark(
      107 + t,
      [
        'Table · landing',
        'Table · duck under Red',
        'Table · first contact',
        'Table · skid',
        'Table · Red counters',
        'Table · reversal',
        'Table · rebound',
        'Table · ring out',
        'Table · first bounce',
        'Table · last bounce',
        'Crown · breaks',
      ][i],
    ),
  ),
  mark(107 + lastTap, 'Pip · last tap'),
]
export function nearestBeat(frame: number) {
  return beats.reduce((best, cue) =>
    Math.abs(cue.frame - frame) < Math.abs(best.frame - frame) ? cue : best,
  )
}
export function adjacentBeat(frame: number, step: -1 | 1) {
  return step === 1 ? beats.find((c) => c.frame > frame) : beats.findLast((c) => c.frame < frame)
}
export function contactRange(frame: number) {
  return { start: Math.max(0, frame - 36), end: Math.min(length, frame + 54) }
}
export function reviewStart(requested: number, contact: number) {
  const centre = beats.find((b) => b.frame === contact)?.frame
  const frame = Math.max(0, Math.min(length - 1, Math.round(Number.isFinite(requested) ? requested : 0)))
  if (centre === undefined) return { frame, centre }
  const { start, end } = contactRange(centre)
  return { frame: frame >= start && frame < end ? frame : start, centre }
}
export function playbackRange(frame: number, loop: boolean, contact: number | undefined) {
  if (contact !== undefined) return contactRange(contact)
  return loop ? atFrame(frame) : undefined
}
