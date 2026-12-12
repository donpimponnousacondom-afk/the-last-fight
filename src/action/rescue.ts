import { recover, holdOn, type Retreat } from '../battle/rescue'
import { smooth, span, arc, type Stage } from './stage'
import { samplePose } from '../battle/cast-motion'
import type { Performer } from '../battle/company'

// Continue the same defeated figure from approach, through the impact,
// through the grounded pose, into the supporting actor's hands.
export function extraction(d: Stage, c: Retreat, fallen?: Performer) {
  const down = fallen ?? d.cast(c.role)
  const guard = d.cast(c.role)
  down.body.name = c.role + ' · grounded'
  guard.body.name = c.role + ' · relief'
  return (t: number, impact: number, from: number, h = 0, fromRoll = 0) => {
    const { carrier, dropped, grip, twist, raise } = recover(c, t)
    const f = dropped,
      a = carrier
    const age = t - impact
    if (age < 0) {
      guard.body.visible = false
      return
    }
    const land = span(age, 0, 0.643)
    const speed = 1 - (1 - land) ** 2
    const floor = c.floor
    const phase = span(age, 0, 0.784)
    const turn = smooth(t, c.lift - 0.29, c.lift + 0.085)
    const carry = c.role === 'yellow' ? turn : 0
    const carried = carry > 0 ? samplePose(c.role, 'fall', phase) : undefined
    if (carried) {
      // The torso is still lying on its side as the arm takes weight.
      // Let the chin roll toward the far shoulder before the lift.
      const { shoulder, head } = carried
      const length = head.distanceTo(shoulder)
      const yaw = Math.atan2(head.x - shoulder.x, head.y - shoulder.y)
      const angle = yaw + (-0.361 + 0.162 * raise - yaw) * carry
      head.set(Math.sin(angle) * length, Math.cos(angle) * length, 0).add(shoulder)
      carried.gaze += angle - yaw
      carried.carried = carry
    }
    d.act(
      down,
      from + (f.x - from) * speed,
      f.y + (1 - land) * h + 0.338 * arc(land),
      f.z,
      'fall',
      phase,
      {
        drawing: carried,
        roll: f.roll + fromRoll * (1 - speed),
        face: f.face,
        floor,
        wear: 0.91 * smooth(age, 0, 0.187),
        flash: 0.471 * (1 - smooth(age, 0, 0.057)) * Number(age >= 0),
      },
    )
    const step =
      c.role === 'yellow'
        ? smooth(t, c.lift - 0.48, c.lift - 0.216) * (0.157 + 0.822 * (1 - Math.cos(twist)) * 0.5)
        : 0
    d.act(guard, a.x + Math.sign(c.exit - c.x) * step, a.y, a.z, a.action, a.phase, {
      floor,
      blend: a.blend,
      face: a.face,
      roll: a.roll,
      turn: twist,
      wear: 0.152 + 0.119 * raise,
    })
    holdOn(guard, down, grip, carry)
  }
}
