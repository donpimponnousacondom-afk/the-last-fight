import { Vector3 } from 'three'
import { clasp, curbGuard, poseForContact } from './intercepts'
import { streetPosition } from './street-motion'
import type { Performer } from '../battle/company'
import type { Vec3 } from '../studio/tracks'
import { yellowContacts } from './ascent'
import { guardAngle } from './curb-duet'
import { arc, smooth, span, type Stage } from './stage'

// Continue the same three objects after the impulse, even on a seek
// directly into the tumble. Only the landing mark, arc and spin are drawn.
// Sample each actual wrist once after solving the contact, so revising
// a key drawing cannot open a gap between the grip and its release.
const routes: [Vec3, number, number][] = [
  [[9.071, 0.078, 13.252], 1.511, 0],
  [[3.283, 0.072, 13.414], 2.373, Math.PI],
  [[-5.655, 0.076, 13.201], 0.231, -Math.PI * 2],
]
export function curbDebris(d: Stage, hero: Performer, guards: Performer[]) {
  const items = guards.map((g, i) => {
    const side = i === 2 ? 'left' : 'right'
    const ink = g.held.get(side)!
    const node = ink.body,
      pin = g.sockets[side]
    const [end, up, roll] = routes[i]
    const at = yellowContacts[i]
    poseForContact(hero, at, streetPosition(at))
    poseForContact(g, at, curbGuard(at, i))
    clasp(hero, g, i, at)
    const start = d.b.leads.worldToLocal(pin.getWorldPosition(new Vector3())).toArray()
    const angle = guardAngle(at, i)
    return (time: number) => {
      const age = time - yellowContacts[i]
      if (age <= 0) {
        if (node.parent !== pin) pin.add(node)
        node.visible = true
        node.position.set(0, 0, 0)
        node.rotation.set(0, 0, 0)
        node.scale.setScalar(1)
        ink.mount()
        return
      }
      if (node.parent !== d.b.leads) d.b.leads.add(node)
      node.visible = age < 1.6
      if (!node.visible) return
      ink.mount(false)
      const u = span(age, 0, 0.671),
        v = span(age, 0.671, 0.872),
        w = span(age, 0.872, 0.994)
      node.position.set(
        start[0] +
          (end[0] - start[0]) * u +
          0.313 * v +
          0.121 * w -
          (i === 1 ? 0.594 * arc(span(u, 0, 0.437)) : 0),
        start[1] + (end[1] - start[1]) * u + up * arc(u) + 0.184 * arc(v) + 0.051 * arc(w),
        start[2] + (end[2] - start[2]) * u + 0.346 * arc(u),
      )
      const a = angle + (roll - angle) * u
      node.rotation.set(1.34 * smooth(u, 0.416, 0.94), 0.14 * arc(u), a + 0.11 * arc(v), 'YXZ')
      node.scale.setScalar(1 - smooth(age, 1.234, 1.605))
    }
  })
  return (t: number) => {
    for (const update of items) update(t)
  }
}
