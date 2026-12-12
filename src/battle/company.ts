import { Group, Object3D, Vector3, type PerspectiveCamera } from 'three'
import { makeFighter, type Action, type Role } from './cast'
import { relics } from './relics'
import { makeArcade } from './arcade-gear'
import { makeAura } from './aura'
import { clamp, type Blend, type RigPose } from './cast-motion'

export const roles: Role[] = ['hero', 'white', 'yellow', 'blue', 'red']
export const actions: Action[] = [
  'idle',
  'run',
  'leap',
  'dodge',
  'brace',
  'land',
  'surge',
  'ascend',
  'sway',
  'sit',
  'fall',
  'rise',
  'spin',
  'snap',
  'skid',
  'rebound',
]
export const cycle: Record<Action, number> = {
  idle: 3.3,
  run: 0.94,
  leap: 1.55,
  dodge: 1.48,
  brace: 1.48,
  land: 1.24,
  surge: 1.42,
  ascend: 3.45,
  sway: 2.4,
  sit: 3.6,
  fall: 1.55,
  rise: 1.45,
  spin: 1.38,
  snap: 0.88,
  skid: 1.48,
  rebound: 1.26,
}
export const profiles = {
  hero: {
    name: 'Red Scarf',
    rank: 'Lead',
    detail: 'Two tails follow each turn. Overdrive tears them into six rising ribbons of light.',
    color: '#ff655a',
    tempo: 1,
    count: 1,
    action: 'run',
  },
  white: {
    name: 'The Inspectors',
    rank: 'Wave 01',
    detail: 'Twin white ties trail each scout. Their linked black and ivory sticks unfold in the air.',
    color: '#e4e9f2',
    tempo: 1.07,
    count: 12,
    action: 'brace',
  },
  yellow: {
    name: 'The Express',
    rank: 'Wave 02',
    detail: 'Gold bands flash on the offbeat. One rush becomes three staggered rows.',
    color: '#ffcf2b',
    tempo: 1.26,
    count: 24,
    action: 'leap',
  },
  blue: {
    name: 'The Echoes',
    rank: 'Wave 03',
    detail: 'A great cobalt cape catches the wave. Its hem keeps moving after the body stops.',
    color: '#53b9ff',
    tempo: 1.44,
    count: 36,
    action: 'dodge',
  },
  red: {
    name: 'Black Crown',
    rank: 'Final rival',
    detail: 'One heavy silhouette moves faster than a crowd. The ink scarf eats the frame.',
    color: '#ff475a',
    tempo: 1.71,
    count: 1,
    action: 'ascend',
  },
} satisfies Record<
  Role,
  {
    name: string
    rank: string
    detail: string
    color: string
    tempo: number
    count: number
    action: Action
  }
>
export type RelicId = (typeof relics)[number]['id']
export type Socket = (typeof relics)[number]['socket']
type Held = ReturnType<typeof makeArcade>
export type Performer = ReturnType<typeof performer>

// Relics use the owner's socket only as a transform. The same geometry,
// clock and dynamic mesh survive a transfer between completely different rigs.
export function performer(role: Role) {
  const rig = makeFighter(role)
  const aura = role === 'hero' || role === 'red' ? makeAura(role === 'hero') : undefined
  const held = new Map<Socket, Held>()
  let strength = 0,
    clock = 0
  type Wrist = 'left' | 'right'
  type Mark = { angle: number; bend: number; follow: number }
  const marks: Record<Wrist, Mark> = {
    left: { angle: 3, bend: 0, follow: 0 },
    right: { angle: 0, bend: 0, follow: 0 },
  }
  function present(hand: Wrist, angle: number, bend = 0, follow = bend, amount = 1) {
    const mount = rig.sockets[hand]
    mount.rotation.z = angle
    marks[hand] = { angle, bend, follow }
    const prop = held.get(hand)
    if (!prop) return
    prop.body.scale.setScalar(Math.max(0.0001, amount))
    prop.body.visible = amount > 0.001
    prop.setMotion(bend, follow)
    prop.animate(clock, strength)
  }
  function align(hand: Socket, prop: Held) {
    if (hand === 'head') return
    const { angle, bend, follow } = marks[hand]
    rig.sockets[hand].rotation.z = angle
    prop.setMotion(bend, follow)
  }
  function equip(id: RelicId, item?: Held) {
    const { socket } = relics.find((def) => def.id === id)!
    const current = held.get(socket)
    if (current?.body.userData.relic === id && (!item || item === current)) return current
    current?.dispose()
    const prop = item ?? makeArcade(id)
    prop.body.position.set(0, 0, 0)
    prop.body.rotation.set(0, 0, 0)
    prop.body.scale.setScalar(1)
    prop.mount()
    rig.sockets[socket].add(prop.body)
    held.set(socket, prop)
    align(socket, prop)
    return prop
  }
  const wardrobe = (ids: readonly RelicId[]) => {
    for (const [socket, s] of held) {
      if (!ids.includes(s.body.userData.relic)) {
        s.dispose()
        held.delete(socket)
      }
    }
    for (const id of ids) equip(id)
  }
  function pose(
    time: number,
    action: Action,
    phase: number,
    power = 0,
    blend?: Blend,
    drawing?: RigPose,
  ) {
    strength = clamp(power)
    rig.pose(time, action, phase, strength, blend, drawing)
    clock = time
    const cycle = phase * Math.PI * 2
    const run = action === 'run',
      leaping = action === 'leap'
    const flick = action === 'snap' ? Math.sin(cycle - 0.74) : 0
    const bank = run ? 0.21 * Math.sin(cycle) : 0.133 * Math.sin(cycle)
    // Both hands carry a continuously oriented socket, even while empty.
    // That makes the facing and articulation at the ends of a pass stable.
    for (const hand of ['right', 'left'] as const) {
      const fore = hand === 'right',
        side = fore ? 1 : -1
      const angle = fore
        ? (run ? 0.403 : leaping ? 0.721 : action === 'brace' ? 0.845 : 0.515) + bank - 0.643 * flick
        : -3.256 + bank + (run ? -0.147 : 0.027) + 0.211 * flick
      const lag = leaping ? 0.577 : run ? 0.371 : 0.217
      present(
        hand,
        angle,
        side * (-0.289 + lag * Math.sin(cycle - 0.889)),
        side * (-0.423 + lag * Math.sin(cycle - 1.742)),
      )
    }
    held.get('head')?.animate(time, strength)
  }
  function light(camera: PerspectiveCamera, time: number) {
    if (!aura) return
    rig.sockets.core.getWorldPosition(aura.mesh.position)
    aura.mesh.position.y += role === 'hero' ? 0.06 : 0
    aura.mesh.scale.setScalar(Math.abs(rig.body.getWorldScale(new Vector3()).y))
    aura.update(camera, time, rig.body.visible ? strength : 0)
  }
  function dispose() {
    aura?.dispose()
    wardrobe([])
    rig.dispose()
  }
  return {
    role,
    body: rig.body,
    sockets: rig.sockets,
    anchors: rig.anchors,
    costume: rig.costume,
    grip: rig.grip,
    armOrigin: rig.armOrigin,
    elbow: rig.elbow,
    toe: rig.toe,
    finish: rig.finish,
    floorAt: rig.floorAt,
    held,
    equip,
    present,
    pose,
    wardrobe,
    dispose,
    light,
    aura,
  }
}

// A continuous world-space arc. Landing is an ownership change, so the
// caller can also seek backwards across a handoff without losing the item.
export function relay(id: RelicId, from: Performer, to: Performer, space: Group) {
  const { socket } = relics.find((def) => def.id === id)!
  const item = from.equip(id)
  const start = new Vector3(),
    end = new Vector3()
  const point = (node: Object3D, out: Vector3) => space.worldToLocal(node.getWorldPosition(out))
  function sample(fraction: number, seconds: number) {
    if (from.held.get(socket) === item) from.held.delete(socket)
    if (to.held.get(socket) === item) to.held.delete(socket)
    if (fraction <= 0) from.equip(id, item)
    else if (fraction >= 1) to.equip(id, item)
    else {
      const u = fraction * fraction * (3 - 2 * fraction)
      const lift = Math.sin(u * Math.PI)
      space.add(item.body)
      point(from.sockets[socket], start)
      point(to.sockets[socket], end)
      item.body.position.lerpVectors(start, end, u)
      item.body.position.y += 0.88 * lift
      // Aim along the actual projected hand axes. A mirrored receiver
      // has a different bearing even if the two local poses match.
      const yaw = (owner: Performer) => {
        const wrist = owner.sockets[socket]
        const head = space.worldToLocal(wrist.localToWorld(new Vector3(1, 0, 0)))
        head.sub(owner === from ? start : end)
        return Math.atan2(head.y, head.x)
      }
      const a = yaw(from),
        b = yaw(to)
      const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a))
      item.body.rotation.set(0, 0, a + (delta + Math.PI * 2) * u)
      item.mount(false)
      item.setMotion(-0.79 * lift, 0.63 * lift)
      item.body.scale.setScalar(1 - 0.24 * lift)
    }
    item.animate(seconds, 0.47 + 0.51 * Math.sin(Math.PI * clamp(fraction)))
  }
  function dispose() {
    for (const p of [from, to]) if (p.held.get(socket) === item) p.held.delete(socket)
    item.dispose()
  }
  return { item, sample, dispose }
}
