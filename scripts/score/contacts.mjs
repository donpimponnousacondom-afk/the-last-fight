import { readFile } from 'node:fs/promises'
import { Group, Mesh, PlaneGeometry, MeshStandardMaterial } from 'three'
import { platformDamage } from '../../src/action/platform-damage.ts'
import { duelHits, contacts, crossingHit, touchdown, heelsAt } from '../../src/action/rival-duel.ts'
import { crownHit } from '../../src/action/rival-motion.ts'
import { burstAt, firstPulse, lastPulse, skyBeat, catchAt } from '../../src/action/sky-motion.ts'
import { meetCount } from '../../src/action/rival-air.ts'
import {
  stepTime,
  platformContacts,
  platformKick,
  exitRoute,
  firstStep,
  lastStep,
} from '../../src/action/ascent.ts'
import { stationPasses } from '../../src/action/rail-passes.ts'
import { drawing } from '../../src/action/motion.ts'
import { rushBeat, expressClash } from '../../src/action/street-motion.ts'
import { relayGap } from '../../src/action/avenue-duet.ts'
import { clashTimes } from '../../src/action/intercepts.ts'
import { catchTimes } from '../../src/action/street-gear.ts'
import {
  awning,
  fireEscape,
  windowArrival,
  blueArrival,
  palmOnSteel,
} from '../../src/battle/landings.ts'
import { braceAt, heelReturnAt } from '../../src/action/circle-motion.ts'
import { silverMarks, silverAt } from '../../src/action/silver.ts'
import { turnStart, turnEnd, orbitAt, stopZ } from '../../src/action/orbit.ts'
import { echoContact, checkAt } from '../../src/action/last-echo.ts'
import { lastHits, lastTap } from '../../src/action/home.ts'
import { touchBus, throwAt, toeOff, returnAt } from '../../src/action/bounds.ts'
import {
  footprint,
  implosion,
  outward,
  ricochet,
  readMotor,
  unseat,
  loose,
} from '../../src/battle/motor.ts'

// Contact cues belong on the projection clock. Invert the animation clock
// only for responses delayed inside a hold or its recovery ramp.
function projectionTime(beat, target) {
  let lo = target,
    hi = lo + 0.4
  for (let i = 0; i < 36; i++) {
    const mid = (lo + hi) / 2
    if (beat(mid) < target) lo = mid
    else hi = mid
  }
  return hi
}
const relays = [1, 2, 3].map((i) => projectionTime(rushBeat, expressClash + i * relayGap))

// The stride varies with distance, and an entire stride can be spent in
// the air. Arm each sole after lift-off, then locate its return to the
// floor in the animated drawing. Stairs have their own inclined marks.
function footfalls(start, end, heights) {
  const events = [],
    raised = [false, false]
  for (let f = start * 120; f <= end * 120; f++) {
    const t = f / 120
    heights(t).forEach((height, foot) => {
      if (height > 0.049) raised[foot] = true
      if (!raised[foot] || height > 1e-7) return
      raised[foot] = false
      let lo = t - 1 / 120,
        hi = t
      for (let j = 0; j < 10; j++) {
        const mid = (lo + hi) / 2
        if (heights(mid)[foot] > 1e-7) lo = mid
        else hi = mid
      }
      events.push([hi, foot])
    })
  }
  return events
}
const platformFeet = (t) => drawing(exitRoute(t).key).legs.map((leg) => leg.ankle.y - 0.064)
const shoes = [
  ...footfalls(15, firstStep - 0.14, platformFeet),
  ...footfalls(lastStep + 0.16, 31.8, platformFeet),
]
const duetSteps = ['hero', 'red'].map((role) => {
  const feet = (t) => heelsAt(t, role).map((leg) => leg.y)
  return [...footfalls(76.25, 79.23, feet), ...footfalls(touchdown, duelHits.at(-1), feet)]
})
const beat = (lastPulse - firstPulse) / 12
const pulses = Array.from({ length: 12 }, (_, i) => {
  const at = firstPulse + i * beat
  return { at, peak: at + beat / 2, side: skyBeat(at + beat / 2).side }
})
const answers = Array.from({ length: 4 }, (_, i) => firstPulse + beat * (meetCount + 3 * i))

// Screen-left/right changes twice as the camera circles the frozen rain.
// Sample the visible mercury ribbons on that same orbit. The pan narrows
// at distance and saturates at the frame edge instead of reversing.
const silverPaths = silverMarks.map(([birth], i) =>
  Array.from({ length: 144 }, (_, k) => {
    const t = birth + (5.72 * k) / 143
    const p = silverAt(t, i)
    const { angle, aimX, distance, fov } = orbitAt(t)
    const cos = Math.cos(angle),
      sin = Math.sin(angle)
    const dx = p.x - aimX,
      dz = p.z - stopZ
    const width =
      (Math.max(0.4, distance - dx * sin - dz * cos) * Math.tan((fov * Math.PI) / 360) * 16) / 9
    return 0.92 * Math.tanh((dx * cos - dz * sin) / width)
  }),
)

// Feed the composer the same sub-frame time and world positions used by the
// visual simulation. No browser, simulation step or wall clock is involved.
const bytes = await readFile(new URL('../../public/shots/vehicles.bin', import.meta.url))
const { events } = readMotor(Uint8Array.from(bytes).buffer)
const cabs = Array.from({ length: 5 }, (_, i) => ({ roof: footprint(i), kick: ricochet(i) }))
const wall = new Mesh(new PlaneGeometry(45.5, 4.2), new MeshStandardMaterial())
new Group().add(wall)
const platform = platformDamage(wall, [], duelHits)
const ceramic = platform.wall.contacts()
platform.dispose()
wall.geometry.dispose()
wall.material.dispose()
console.log(
  JSON.stringify({
    duelHits,
    duel: contacts.slice(1).map(({ left, foot, point }) => ({ left, kick: !!foot, x: point[0] })),
    crossingHit,
    touchdown,
    crownHit,
    duetSteps,
    burstAt,
    pulses,
    answers,
    catchAt,
    platformContacts,
    platformKick,
    stationPasses,
    shoes,
    relays,
    steps: Array.from({ length: 11 }, (_, i) => stepTime(i)),
    clashTimes,
    catchTimes,
    ledges: [awning, fireEscape, windowArrival, blueArrival],
    silverPaths,
    silver: silverMarks.map(([t]) => turnStart + t),
    palmOnSteel,
    streetContact: turnStart + 0.413,
    palmOnRoad: turnStart + braceAt,
    heelReturn: turnStart + heelReturnAt,
    blueCheck: turnEnd + checkAt,
    blueFinish: turnEnd + echoContact,
    lastHits,
    lastTap,
    touchBus,
    throwAt,
    toeOff,
    returnAt,
    cabs,
    implosion,
    outward,
    loose: loose.map((_, i) => unseat(i)),
    events,
    ceramic,
  }),
)
