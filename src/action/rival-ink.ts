import type { Vector3 } from 'three'
import { Ink, type Point } from '../battle/relic-ink'
import type { CrownWear } from '../battle/relic-red'
import { duelHits } from './rival-duel'
import { gate } from './motion'
import { frac, smooth, type Stage } from './stage'

// Six bright cuts on the way up, three deeper breaks on the table.
// The orbit freezes with the figures. While the lens comes down, the
// loose points pull back into the band, leaving the fissures in place.
export const crownRise = (s: number) => smooth(s, 85.253, 85.852)
export function crownWear(s: number, table?: readonly [number, number, number]): CrownWear {
  let fracture = 0,
    impulse = 0
  for (const time of duelHits) {
    const age = s - time
    impulse = Math.max(impulse, gate(age, 0, 0.026, 0.067, 0.228))
    fracture += smooth(age, 0, 0.087) / 9
  }
  for (const time of table ?? []) {
    const age = s - time
    impulse = Math.max(impulse, gate(age, 0, 0.023, 0.047, 0.236))
    fracture += smooth(age, 0, 0.107) / 9
  }
  const split = table ? smooth(s, table[2] + 0.016, table[2] + 0.186) : 0
  const halo = gate(s, 82.314, 82.687, 105.456, 106.717)
  const orbit = table ? gate(s, table[0], table[0] + 0.125, table[2] + 0.016, table[2] + 0.137) : halo
  return { unfurl: crownRise(s), fracture, impulse, orbit, split }
}

// Fixed material samples. Ring-out slivers start along the two outside
// tongues, the final chips at the inverted band. The two sets share a
// gravity field and take their bounces off the actual tabletop height.
type Flake = ReturnType<typeof flake>
function flake(i: number, air: boolean) {
  const rand = (n: number) => frac(Math.sin(83.511 * i + 7.884 * n + (air ? 0 : 42.211)) * 1861.361)
  const side = i % 2 ? 1 : -1
  const size = (0.083 + 0.083 * rand(1)) * (i < 9 ? 1 : 0.246 + 0.367 * rand(2))
  // Pair the high and low departures across the two sides. Random
  // velocity alone bunched several points into one opaque dot.
  const rank = ((Math.floor(i / 2) * 7) % 15) / 14
  // The heavy outer tip retains the lateral speed of the crest and
  // goes over the lip. The smaller flakes skip close to the impact.
  const speed = air ? 6.731 - 4.556 * rank + 0.563 * rand(3) : i === 17 ? 9.11 : 0.574 + 1.983 * rand(3)
  return {
    x: side * (air ? 0.184 + 0.236 * rand(4) : 0.231 * rand(4)),
    y: air ? 0.19 + 0.276 * rank + 0.035 * rand(5) : 0.103 + 0.207 * rand(5),
    z: (air ? -0.038 : 0.06) + 0.124 * (rand(6) - 0.5),
    vx: side * speed + (air ? 0.817 : 0.486),
    vy: air ? 0.985 + 4.941 * rank + 0.262 * rand(7) : 0.517 + 1.136 * rand(7),
    // The right-hand fan travels behind the rolling silhouette.
    vz: air && side > 0 ? -0.536 - 1.376 * rand(8) : (rand(8) - 0.5) * 3.073,
    spin: side * (8.55 + 12.542 * rand(9)),
    angle: 3.027 * rand(10),
    size,
    width: 0.301 + 0.198 * rand(11),
    bounce: air ? 0.213 + 0.192 * rand(12) : 0.092 + 0.123 * rand(12),
    delay: 0.056 * rand(13),
  }
}

function fly(chip: Flake, age: number, origin: Vector3, floor: number) {
  const g = 18.937
  const { size } = chip
  let { x, y, z, vx, vy, vz, angle, spin } = chip
  let dt = Math.max(0, age - chip.delay)
  const low = floor + size - origin.y
  let pitch = 0
  for (let i = 0; i < 3; i++) {
    const fall = Math.sqrt(vy * vy + 2 * g * Math.max(0, y - low))
    const contact = (vy + fall) / g
    // Once a piece has cleared the brass edge it keeps falling.
    const impact = dt >= contact && origin.x + x + vx * contact < 17
    const t = impact ? contact : dt
    x += vx * t
    z += vz * t
    angle += spin * t
    if (!impact) {
      y += t * (vy - 0.5 * g * t)
      break
    }
    dt -= t
    y = low
    vx *= 0.57
    vz *= 0.57
    vy = fall * chip.bounce
    spin *= -0.51
    if (i === 2) {
      pitch = 1.437 * smooth(dt, 0, 0.137)
      y -= size * (1 - Math.cos(pitch))
    }
  }
  return { x, y, z, angle, pitch, r: size * smooth(age - chip.delay, 0, 0.044) }
}

// Every fragment has its own dark facet, scarlet spine and torn tip.
// Build them in a single foreground ink mesh, so each piece inherits
// the same white edge and the same wet reflection as the parent crest.
export function inkFan(d: Stage, origin: Vector3, floor: number, at: number, air: boolean) {
  const flakes = Array.from({ length: air ? 29 : 21 }, (_, i) => flake(i, air))
  const ink = new Ink((pen, age) => {
    flakes.forEach((f, i) => {
      const { x, y, z, angle, pitch, r } = fly(f, age, origin, floor)
      const c = r * Math.cos(angle),
        s = r * Math.sin(angle)
      const point = (u: number, v: number): Point => {
        const w = f.width * v,
          yOffset = u * s + w * c
        return [x + u * c - w * s, y + yOffset * Math.cos(pitch), z + yOffset * Math.sin(pitch)]
      }
      const tail = point(-0.855, 0),
        tip = point(1, 0),
        crease = point(-0.118, 0.16)
      const dark = i % 4 ? 0x090519 : 0x7d062c
      pen.triangle(tail, point(-0.537, -0.93), tip, dark, 0x0d051a, dark)
      pen.triangle(tail, crease, tip, dark, 0x200722, 0x130815)
      pen.triangle(tail, point(-0.418, 0.8), crease, 0x770326, 0xff0a38, 0xc50439)
      pen.triangle(point(-0.418, 0.8), tip, crease, 0xffbf93, 0xff1235, 0xeb0931)
    })
  })
  ink.mesh.name = air ? 'Ink · crown ejection' : 'Ink · broken band'
  ink.mesh.frustumCulled = false
  ink.mesh.position.copy(origin)
  d.b.leads.add(ink.mesh)
  d.ends(() => {
    ink.mesh.removeFromParent()
    ink.dispose()
  })
  return (time: number) => {
    const age = time - at
    ink.mesh.visible = age >= 0
    if (age >= 0) ink.update(age, 1)
  }
}
