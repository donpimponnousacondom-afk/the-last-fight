import { Euler, Matrix4, Vector3 } from 'three'
import type { Performer } from '../battle/company'
import { proportions } from '../battle/cast-motion'
import { clothRate, makeTake, type Take } from '../silk/solve'
import { displaySize, type Track } from '../silk/patterns'
import { turnStart } from './orbit'
import { rivalLead } from './rival-motion'
import { homeLead, rivalTrack } from './home'
import type { Rival } from './rival-duel'
import { skyCamera, skyPose } from './sky-motion'
import { drawing, gate } from './motion'
import { smooth, type Stage } from './stage'

// The first two tails inherit the launch all the way from the domain
// through the underground. The four folded sheets solve independently.
// Named tracks allow the stage to reuse every baked tick on a reverse seek.
const origin = { hero: turnStart, red: 76 }
const tracks: Record<Rival, Track> = {
  hero(t) {
    if (t <= 88 - turnStart) return rivalLead(t)
    const key = skyPose(turnStart + t, 'hero').key
    return { ...key, gusts: key.gusts?.map((e) => ({ ...e, start: e.start + 76 - turnStart })) }
  },
  red: (t) => skyPose(76 + t, 'red').key,
}

// Heads are flat circles normal to the lens. During the spin a free hem
// could pass the physical neck yet still pierce that circle. Wrap the silk
// behind it along the viewing ray, retaining its on-screen sweep.
export function behindFace(s: number, head: Vector3, size: number, local?: Matrix4) {
  const camera = skyCamera(s)
  const eye = new Vector3(...camera.position)
  const axis = eye
    .clone()
    .sub(new Vector3(...camera.target))
    .normalize()
  if (local) {
    eye.applyMatrix4(local)
    axis.transformDirection(local)
  }
  const ray = eye.sub(head)
  ray.divideScalar(ray.dot(axis))
  const v = new Vector3()
  return (point: Vector3, weight: number) => {
    v.subVectors(point, head)
    const depth = v.dot(axis)
    const delta = depth + 0.051 * size
    if (delta <= 0) return
    const radius2 = v.addScaledVector(ray, -depth).lengthSq() / (size * size)
    const shoulder = 1 - smooth(radius2, 0.218 ** 2, 0.518 ** 2)
    point.addScaledVector(ray, -weight * shoulder * delta)
  }
}

// Work on the sampled grid, including the growing and retreating ends.
// The spark emitter reads this same surface. Leave the pinned edge and
// the solver's cached integer ticks untouched on every seek.
function drape(actor: Take, role: Rival, t: number, sheets: Float32Array[]) {
  const s = origin[role] + t
  const weight = gate(s, 92.26, 92.734, 106.153, 106.628)
  if (!weight) return sheets
  const pose = skyPose(s, role)
  const scale = proportions[role].scale
  const head = drawing(pose.key, role).head.clone().multiplyScalar(scale)
  const local = new Matrix4()
    .makeRotationFromEuler(new Euler(0, pose.turn, pose.roll, 'YXZ'))
    .scale(new Vector3(pose.face * pose.scale, pose.scale, pose.scale))
    .setPosition(...pose.position)
    .invert()
  const clear = behindFace(s, head, scale, local)
  const knot = new Vector3(),
    point = new Vector3()
  return sheets.map((src, i) => {
    const cut = actor.patterns[i]
    const show = displaySize(cut, pose.key.power ?? 0)
    if (show <= 0.01) return src
    const gain = weight * smooth(show, 0.01, 0.067)
    knot.fromArray(src, 3 * Math.floor(cut.columns / 2))
    const out = src.slice()
    for (let row = 1; row <= cut.rows; row++) {
      const release = gain * smooth(row / cut.rows, 0, 0.04)
      for (let col = 0; col <= cut.columns; col++) {
        const k = 3 * (row * (cut.columns + 1) + col)
        point.fromArray(src, k).lerp(knot, 1 - show)
        clear(point, release)
        point
          .sub(knot)
          .multiplyScalar(1 / show)
          .add(knot)
          .toArray(out, k)
      }
    }
    return out
  })
}

function join(actor: Take, role: Rival): Take {
  const endTime = actor.duration
  const home = makeTake(role, role === 'hero' ? homeLead : rivalTrack, 1 / clothRate)
  // The next sequence starts its own cloth cache. Match its first positions
  // and tangents over the last fraction of the landing, in the knot frame.
  // Never write into a cached array, including on exact integer ticks.
  function read(t: number) {
    const sheets = drape(actor, role, t, actor.read(t))
    const blend = smooth(t, endTime - 0.361, endTime)
    if (!blend) return sheets
    const end = home.read(0),
      next = home.read(1 / clothRate)
    const dt = 0.096 * Math.tanh((Math.min(t, endTime) - endTime) / 0.096) * clothRate
    return sheets.map((src, i) => {
      if (!end[i]) return src
      if (t >= endTime) return end[i]
      const dst = new Float32Array(src.length)
      const mid = 3 * Math.floor(actor.patterns[i].columns / 2)
      const target = (j: number) => end[i][j] + dt * (next[i][j] - end[i][j])
      for (let axis = 0; axis < 3; axis++) {
        const align = src[mid + axis] - target(mid + axis)
        for (let j = axis; j < src.length; j += 3) dst[j] = src[j] + blend * (target(j) + align - src[j])
      }
      return dst
    })
  }
  return { ...actor, read }
}

export function skyActor(d: Stage, f: Performer, role: Rival) {
  const start = origin[role]
  let cloth!: Take
  const act = d.tailor(f, tracks[role], role === 'hero', 107 - start, (actor) => {
    cloth = join(actor, role)
    return cloth
  })
  const sample = (s: number) => {
    const p = skyPose(s, role)
    // The tiny shadow is already on the wood as it rises through the
    // rubble. Keep it on that surface until the last landing frame.
    const table = d.m.tower.parent
    const floor = table?.visible ? table.position.y + 0.018 : undefined
    act(s - start, ...p.position, { ...p, floor })
    return p
  }
  return Object.assign(sample, { cloth })
}
