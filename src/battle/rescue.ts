import { Vector3 } from 'three'
import { ease, proportions, clamp, type Blend, type Role, type Action } from './cast-motion'
import type { Performer } from './company'

// Enter from outside the composition, go low, take the weight, and run.
// The fallen partner pivots around the trailing toe. There is only one
// position track beyond pickup, so their two velocities cannot separate.
export interface Retreat {
  role: Exclude<Role, 'hero' | 'red'>
  x: number
  floor: number
  z: number
  exit: number
  arrival: number
  lift: number
  move: number
  clear: number
  front?: 1 | -1
}
export type Stance = {
  x: number
  y: number
  z: number
  roll: number
  face: number
  action: Action
  phase: number
  blend?: Blend
}
export function recover(c: Retreat, t: number) {
  const sign = Math.sign(c.exit - c.x)
  const approach = ease(c.arrival, c.lift, t)
  const stoop = ease(c.lift - 0.29, c.lift + 0.117, t) * (1 - ease(c.lift + 0.129, c.move, t))
  const hold = ease(c.lift - 0.024, c.lift + 0.171, t)
  const raise = ease(c.lift + 0.067, c.move + 0.046, t)
  const run = clamp((t - c.move) / (c.clear - c.move))
  const distance = Math.abs(c.exit - c.x)
  const travel = distance * run * run * (1.71 - 0.71 * run)
  const root = c.x + sign * travel
  const pace = travel / 3.2
  const bob = Math.sin(pace * 4 * Math.PI)
  const scale = proportions[c.role].scale
  const angle = (0.691 + run * 0.082 + 0.054 * bob) * raise
  const foot = 0.696 * scale
  const dropped: Stance = {
    x: root + sign * (Math.cos(angle) - 1) * foot,
    y: c.floor + foot * Math.sin(angle) + 0.035 * raise,
    z: c.z,
    roll: sign * angle,
    face: -sign,
    action: 'fall',
    phase: 1,
  }
  // The runner starts turned toward their companion. Turn around the
  // planted foot during the crouch. Feet then move with the travelled arc.
  const turn = ease(c.lift + 0.018, c.lift + 0.211, t)
  const enterX = c.exit + (c.x + sign * 1.331 - c.exit) * approach
  const gripOffset = 1.309 - 0.427 * raise + 0.054 * bob * raise
  const carrier: Stance = {
    x: enterX + sign * travel + sign * (gripOffset - 1.331) * approach,
    y: c.floor,
    z: c.z + (c.front ?? -1) * 0.231,
    face: sign,
    roll: sign * 0.094 * stoop,
    action: 'run',
    phase: t < c.lift ? ((1 - approach) * distance) / 3.2 : pace,
    blend: {
      action: 'land',
      phase: t < c.lift + 0.13 ? 0.207 * stoop : 1 - 0.793 * stoop,
      weight: ease(c.lift - 0.367, c.lift - 0.117, t) * (1 - ease(c.move - 0.15, c.move + 0.128, t)),
    },
  }
  return { dropped, carrier, grip: hold, twist: Math.PI * (1 - turn), travel, raise }
}

// One shared IK goal lies inside both arm spans. Clamp to the intersection
// of their reach spheres before drawing either arm. A second hand supports
// the actual forearm, sliding closer to the clasp as the runner turns.
export function holdOn(carrier: Performer, down: Performer, amount: number, underarm = 0) {
  if (amount <= 0) return
  const c = carrier.armOrigin(1),
    d = down.armOrigin(0)
  const r = proportions[carrier.role].scale * 0.6614 * Math.abs(carrier.body.scale.x)
  const s = proportions[down.role].scale * 0.6614 * Math.abs(down.body.scale.x)
  const target = c.clone().lerp(d, r / (r + s))
  const room = Math.max(0, Math.min(r - c.distanceTo(target), s - d.distanceTo(target)))
  // A low pickup leaves the partner's lifted chin clear of both hands.
  target.y += Math.min(0.177 + 0.058 * underarm, room * (0.81 + 0.095 * underarm)) * (1 - 2 * underarm)
  const support = carrier.armOrigin(0)
  if (underarm > 0) {
    // During a pivot the second shoulder can be farther from the grip
    // than the first. Keep both hands within reach of the same forearm.
    const radius2 = r * r - (support.x - target.x) ** 2 - (support.z - target.z) ** 2
    const low = support.y - Math.sqrt(Math.max(0, radius2))
    target.y += Math.max(0, low - target.y) * underarm
  }
  carrier.grip(1, target, amount)
  down.grip(0, target, amount)
  const reach = Math.max(0, r - support.distanceTo(target))
  const forearm = down.elbow(0).sub(target)
  const u = Math.min(0.397 - 0.078 * underarm, (reach * 0.971) / Math.max(0.0001, forearm.length()))
  carrier.grip(0, forearm.multiplyScalar(u).add(target), amount)
  return target
}

export function linkContact(a: Performer, b: Performer, weight: number, side: 0 | 1 = 1) {
  const target = b.sockets.core.getWorldPosition(new Vector3())
  target.z += 0.287
  target.y += 0.037
  a.grip(side, target, weight)
  return target
}

export function dressRelief(relief: Performer) {
  if (relief.role !== 'blue') return
  // The captain alone has the great cape. Keep the runner's collar
  // and halo, and reuse its ice-blue clasp to mark the supporting hand.
  for (const strip of relief.costume.children) {
    if (strip.name.includes(' streamer ')) strip.visible = false
    if (strip.name.startsWith('Echo ')) strip.scale.setScalar(0.68)
  }
  const glove = relief.costume.getObjectByName('Knot')!.clone()
  glove.name = 'Ice cuff'
  glove.position.set(0, 0, 0.043)
  glove.scale.setScalar(0.088)
  relief.sockets.right.add(glove)
}
