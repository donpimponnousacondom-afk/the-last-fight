import { Group, Vector3, type Object3D } from 'three'
import { clamp, ease, type RigPose, type Blend, type Role, type Action } from '../battle/cast-motion'
import type { Performer, RelicId } from '../battle/company'
import { makePressure } from '../battle/pressure'
import type { Board } from '../battle/panel-renderer'
import type { Vec3 } from '../studio/tracks'
import { cues, type Cue } from '../battle/story'
import { makeTake, type Take } from '../silk/solve'
import type { Track } from '../silk/patterns'
import { dress } from '../silk/surface'

// Reuse a named long take across cast lifetimes. Short closures capture
// shot-local props and are collected when the owning stage is disposed.
const takeBank = new WeakMap<Board, WeakMap<Track, Take>>()
function spool(b: Board, role: Role, at: Track, duration: number, extra: boolean) {
  let map = takeBank.get(b)
  if (!map) takeBank.set(b, (map = new WeakMap()))
  const cached = map.get(at)
  if (
    cached &&
    cached.role === role &&
    cached.duration === duration &&
    (role !== 'hero' || cached.patterns.length > 2 === extra)
  )
    return cached
  const fresh = makeTake(role, at, duration, extra)
  map.set(at, fresh)
  return fresh
}

export const road = 0.031,
  platform = -6.757
export const amber = 0xffac20,
  ruby = 0xff1523,
  cyan = 0x40dbff
export const home: Vec3 = [-8.42, 10.22, 3.54]
export const tween = (a: number, b: number, u: number) => a + (b - a) * u
export const wave = (u: number) => Math.sin(Math.PI * clamp(u))
export const peak = (x: number, mid: number, r: number) => Math.exp(-((x - mid) ** 2) / (r * r))
export const frac = (v: number) => v - Math.floor(v)
export const span = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
export const smooth = (t: number, a: number, b: number) => ease(a, b, t)
export const arc = (t: number) => 4 * clamp(t) * (1 - clamp(t))
export type Play = (t: number, u: number, seconds: number) => void
export type Exposure = {
  role: Role
  action: Action
  phase: number
  power: number
  time: number
  transform: number[]
}
export type Stage = ReturnType<typeof stage>
type Options = {
  drawing?: RigPose
  blend?: Blend
  scale?: number
  face?: number
  roll?: number
  turn?: number
  pitch?: number
  floor?: number
  power?: number
  visible?: boolean
  wear?: number
  flash?: number
  gear?: readonly RelicId[]
}
export function stage(b: Board, cue: Cue) {
  const { model: m, aim, place, marks: k, scene } = b
  const n = cue.index + 1
  const seconds = cue.start / 60
  const duration = (cue.end - cue.start) / 60
  const temp = new Group()
  const cleanup: (() => void)[] = []
  scene.add(temp)
  const ends = (cb: () => void) => cleanup.push(cb)
  function dispose() {
    for (const cb of cleanup) cb()
    temp.removeFromParent()
  }
  function cast(role: Role, opts: Parameters<typeof place>[4] = {}) {
    const f = place(role, 0, 0, 0, { floor: false, ...opts })
    return f
  }
  const shadows = new Map<Performer, ReturnType<typeof k.shade>>()
  const poses = new Map<Performer, Omit<Exposure, 'transform'>>()
  let time = 0
  // A hidden performer may skip act() entirely on the way back across a
  // rescue. A fresh exposure can only contain shadows placed this frame.
  function begin(at: number) {
    time = at
    for (const shadow of shadows.values()) shadow.visible = false
  }
  function animate(at: number) {
    time = at
  }
  function locate(f: Performer, x: number, y: number, z: number, o: Options = {}) {
    const s = o.scale ?? 1
    const body = f.body
    f.floorAt?.(o.floor)
    f.finish(o.wear ?? 0, b.finish?.exposure === false ? 0 : (o.flash ?? 0))
    body.position.set(x, y, z)
    body.rotation.set(o.pitch ?? 0, o.turn ?? 0, o.roll ?? 0, 'YXZ')
    body.scale.set((o.face ?? 1) * s, s, s)
    body.visible = (o.visible ?? true) && s > 0.0009
    if (o.gear !== undefined) f.wardrobe(o.gear)
    if (o.floor !== undefined && body.visible) {
      if (!shadows.has(f)) shadows.set(f, k.shade(x, o.floor, z))
      const mark = shadows.get(f)!
      mark.visible = true
      mark.position.set(x, o.floor + 0.018, z)
      const distance = Math.max(0, y - o.floor)
      const extent = s / (1 + 0.53 * distance)
      mark.scale.set(1.43 * extent, 0.682 * extent, 1)
    } else if (shadows.has(f)) shadows.get(f)!.visible = false
  }
  function act(
    f: Performer,
    x: number,
    y: number,
    z: number,
    action: Action,
    phase: number,
    o: Options = {},
  ) {
    locate(f, x, y, z, o)
    if (!f.body.visible) return
    f.pose(time, action, phase, o.power ?? 0, o.blend, o.drawing)
    poses.set(f, { role: f.role, action, phase, power: o.power ?? 0, time })
  }
  const textiles = new Map<Role, Group>()
  function tailor(
    f: Performer,
    at: Track,
    extra = false,
    takeLength = duration,
    carry?: (take: Take) => Take,
  ) {
    const take = spool(b, f.role, at, takeLength, extra)
    const cloth = dress(f, carry ? carry(take) : take)
    if (f.role === 'blue' || f.role === 'hero') textiles.set(f.role, cloth.group)
    ends(cloth.dispose)
    return (t: number, x: number, y: number, z: number, o: Options = {}) => {
      locate(f, x, y, z, o)
      const key = cloth.seek(t)
      poses.set(f, {
        role: f.role,
        action: key.action,
        phase: key.phase,
        power: key.power ?? 0,
        time: key.clock ?? t,
      })
    }
  }
  function snapshots() {
    return [...poses]
      .filter(([a]) => a.body.visible)
      .map(([a, key]) => {
        a.body.updateMatrix()
        return { ...key, transform: a.body.matrix.toArray() }
      })
  }
  function effect(
    x: number,
    y: number,
    z: number,
    tint: number = amber,
    seed = 291 + n * 13 + cleanup.length,
  ) {
    const p = makePressure(tint, seed)
    p.body.position.set(x, y, z)
    temp.add(p.body)
    ends(p.dispose)
    return (age: number, gain = 1) => {
      p.sample(age, gain)
      return p.body
    }
  }
  function hide(...names: string[]) {
    for (const node of m.stage.block.children) if (names.includes(node.name)) node.visible = false
  }
  function group(...objects: Object3D[]) {
    const parent = new Group()
    temp.add(parent)
    for (const o of objects) parent.add(o)
    return parent
  }
  function orbit(
    x: number,
    y: number,
    z: number,
    rad: number,
    ry: number,
    width: number,
    color = amber,
    angle = 0,
    from = 0,
    to = Math.PI * 2,
  ) {
    return k.ring([x, y, z], rad, ry, width, color, 2.4, angle, from, to)
  }
  function spark(point: Vec3, size: number, tint = amber, count = 28) {
    const i = k.group.children.length
    k.flare([0, 0, 0], size, tint, count, 198 + n)
    const body = group(...k.group.children.slice(i))
    body.position.set(...point)
    ends(() => {
      for (const child of [...body.children]) k.group.add(child)
    })
    return (age: number, d = 0.537) => {
      const u = clamp(age / d)
      body.visible = age >= 0 && age < d
      body.scale.setScalar((0.19 + 0.871 * ease(0, 0.281, u)) * (1 - ease(0.292, 0.99, u)))
      body.rotation.z = 0.247 * u
      return body
    }
  }
  return {
    b,
    m,
    n,
    k,
    cue,
    duration,
    seconds,
    group,
    ends,
    temp,
    dispose,
    cast,
    act,
    tailor,
    locate,
    begin,
    animate,
    snapshots,
    textiles,
    effect,
    dolly: aim,
    hide,
    orbit,
    spark,
  }
}
