import { Euler, Mesh, Vector3, type Group } from 'three'
import type { StairField } from '../battle/ironwork'
import { blueArrival, decks, deckPose, echoCounter } from '../battle/landings'
import type { Vec3 } from '../studio/tracks'
import { upperReturn } from './window-silk'

// Everything is in set metres. This is the same one-sided Z measurement
// as the solver, taken on the final subdivided and torn render geometry.
// Save the points with each frame so cached loops never read a newer
// pose or pick up the ghost meshes from a chronophotograph.
type Probe = { gap: number; point: Vec3 }
export type ClothReading = {
  scarf: Probe & { steelGap?: number }
  cape: Probe & { steelGap?: number }
  tip: Vec3
  lipHeight: number
  hook?: Probe
}

function inspect(group: Group, iron: StairField, blue: boolean) {
  const hook = blue ? upperReturn(iron) : undefined
  let gap = Infinity,
    steelGap = Infinity,
    hookGap = Infinity
  const closest = new Vector3(),
    snag = new Vector3(),
    tip = new Vector3(),
    p = new Vector3()
  group.updateWorldMatrix(true, true)
  for (const sheet of group.children) {
    if (!(sheet instanceof Mesh) || !sheet.visible) continue
    const { position, uv } = sheet.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(sheet.matrixWorld)
      // The collision surface spans the gaps between narrow bars. Use
      // the same surface as the solver so the inspector remains stable
      // when a whole sheet crosses empty space. The unpadded steel
      // reading is separately available when a bar is directly behind it.
      const steel = iron.steel(p.x, p.y)
      if (steel > 0) steelGap = Math.min(steelGap, p.z - steel)
      const depth = iron.depth(p.x, p.y)
      if (depth > 0 && p.z - depth < gap) {
        gap = p.z - depth
        closest.copy(p)
      }
      if (!blue) continue
      if (uv.getY(i) === 0 && uv.getX(i) === 1) tip.copy(p)
      if (hook && uv.getY(i) === 1) {
        const distance = (p.x - hook.x) ** 2 + (p.y - hook.y) ** 2 + (p.z - hook.z) ** 2
        if (distance < hookGap) {
          hookGap = distance
          snag.copy(p)
        }
      }
    }
  }
  if (!Number.isFinite(gap)) return
  return {
    nearest: {
      gap,
      point: closest.toArray(),
      steelGap: Number.isFinite(steelGap) ? steelGap : undefined,
    },
    tip: tip.toArray(),
    hook: hook ? { gap: Math.sqrt(hookGap), point: snag.toArray() } : undefined,
  }
}

export function clothReading(
  sec: number,
  iron: StairField,
  red?: Group,
  blue?: Group,
): ClothReading | undefined {
  if (
    sec < blueArrival - 0.444 ||
    sec > echoCounter + 0.445 ||
    !red?.parent?.visible ||
    !blue?.parent?.visible
  )
    return
  const cape = inspect(blue, iron, true),
    scarf = inspect(red, iron, false)
  if (!cape || !scarf) return
  // The balcony flexes at each landing and then rotates off its pivot.
  // Use the actual front corner of the failing bay as the height datum.
  const { w, front, back } = decks[3]
  const deck = deckPose(sec, 3)
  const edge = new Vector3(w / 2, 0, (front - back) / 2)
  edge.applyEuler(new Euler(deck.rx, deck.ry, deck.rz, 'YXZ'))
  return {
    cape: cape.nearest,
    scarf: scarf.nearest,
    tip: cape.tip,
    lipHeight: deck.y + edge.y,
    hook: cape.hook,
  }
}
