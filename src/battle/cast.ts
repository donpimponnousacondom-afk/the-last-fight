import { Group, Object3D, Quaternion, Vector3 } from 'three'
import { makeCel } from './cel'
import { makeCostume } from './cast-costume'
import { borrowInk } from './cast-ink'
import {
  clamp,
  proportions,
  samplePose,
  type RigPose,
  type Blend,
  type Action,
  type Role,
} from './cast-motion'
export type { Action, Role } from './cast-motion'

// The public group belongs to the director. All animation is local to the
// performer, including jumps. Sockets inherit the root's axes and keep their
// unit scales so an item can cross between performers without changing size.
export function makeFighter(role: Role) {
  const pool = borrowInk()
  const profile = proportions[role]
  const body = new Group()
  body.name = role + ' performer'
  body.userData.role = role
  const figure = new Group()
  figure.name = 'Rig'
  figure.scale.setScalar(profile.scale)
  body.add(figure)
  const socket = (label: string) => {
    const point = new Object3D()
    point.name = label
    body.add(point)
    return point
  }
  const sockets = {
    left: socket('Left hand'),
    right: socket('Right hand'),
    back: socket('Upper back'),
    head: socket('Forehead'),
    core: socket('Centre'),
  }
  const wardrobe = makeCostume(pool, role)
  const costume = wardrobe.group
  const pin = costume.getObjectByName('Knot')
  // Mutable references stay valid across seeks. Units are metres in the
  // director's root space, with the role's proportions already applied.
  const anchors = {
    neck: new Vector3(),
    head: new Vector3(),
    knot: new Vector3(),
    shoulder: new Vector3(),
    hip: new Vector3(),
    lean: 0,
    gaze: 0,
    frontal: 0,
  }
  const cel = makeCel(pool, role, body)
  const { scale } = profile
  cel.mount(figure)
  figure.add(wardrobe.group)
  const a = new Vector3()
  let released = false
  let drawing: RigPose
  const to = new Vector3(),
    dir = new Vector3(),
    pole = new Vector3(),
    before = new Vector3(),
    carry = new Quaternion()
  function grip(arm: 0 | 1, worldPoint: Vector3, weight = 1) {
    if (weight <= 0) return
    const limb = drawing.arms[arm]
    body.worldToLocal(to.copy(worldPoint)).multiplyScalar(1 / scale)
    const wrist = limb.wrist
    // Transport the original bend in the plane of the changing reach.
    // Replacing it with a fixed pole as soon as the weight left zero
    // caused a visible one-frame flip, especially on the withdrawing arm.
    before.subVectors(wrist, limb.start).normalize()
    pole.lerpVectors(limb.start, wrist, 0.5).sub(limb.elbow).negate()
    // Limit the goal before mixing. A retreating partner can be several
    // body lengths away over the release. Interpolating towards that point
    // first pins the arm straight and pops the elbow during the last frame.
    dir.subVectors(to, limb.start)
    if (dir.lengthSq() > 0.662 ** 2) to.copy(limb.start).addScaledVector(dir, 0.662 / dir.length())
    wrist.lerp(to, clamp(weight))
    dir.subVectors(wrist, limb.start)
    const length = Math.min(0.662, dir.length())
    if (length < 1e-9) dir.set(1, 0, 0)
    else dir.normalize()
    wrist.copy(limb.start).addScaledVector(dir, length)
    if (pole.lengthSq() > 1e-9 && before.lengthSq() > 0) {
      pole.applyQuaternion(carry.setFromUnitVectors(before, dir))
    } else pole.set(-0.2, -1, arm ? 0.38 : -0.38)
    pole.addScaledVector(dir, -pole.dot(dir))
    if (pole.lengthSq() < 1e-8) pole.set(dir.y, -dir.x, 0)
    if (pole.lengthSq() < 1e-8) pole.set(0, -1, 0)
    limb.elbow
      .lerpVectors(limb.start, wrist, 0.5)
      .addScaledVector(pole.normalize(), Math.sqrt(Math.max(0, 0.331 ** 2 - length ** 2 * 0.25)))
    const socket = arm ? sockets.right : sockets.left
    socket.position.copy(wrist).multiplyScalar(scale)
    socket.updateMatrixWorld(true)
    cel.trace(drawing)
  }
  function armOrigin(arm: 0 | 1, out = new Vector3()) {
    return body.localToWorld(out.copy(drawing.arms[arm].start).multiplyScalar(scale))
  }

  function toe(leg: 0 | 1, out = new Vector3()) {
    return body.localToWorld(out.copy(drawing.legs[leg].toe).multiplyScalar(scale))
  }
  function elbow(arm: 0 | 1, out = new Vector3()) {
    return body.localToWorld(out.copy(drawing.arms[arm].elbow).multiplyScalar(scale))
  }
  function pose(
    seconds: number,
    action: Action,
    phase: number,
    power = 0,
    blend?: Blend,
    sketch?: RigPose,
  ) {
    if (!Number.isFinite(seconds) || !Number.isFinite(phase) || !Number.isFinite(power))
      throw new Error('Fighter clocks and power must be finite.')
    const energy = action === 'sit' ? 0 : clamp(power)
    const p = sketch ?? samplePose(role, action, phase, energy, blend)
    drawing = p
    cel.trace(p)
    sockets.left.position.copy(p.arms[0].wrist).multiplyScalar(scale)
    sockets.right.position.copy(p.arms[1].wrist).multiplyScalar(scale)
    sockets.head.position.copy(p.head).multiplyScalar(scale)
    sockets.head.rotation.z = -p.gaze * 0.41
    sockets.back.position
      .copy(p.shoulder)
      .add(a.set(-0.075, 0.012, -0.108))
      .multiplyScalar(scale)
    sockets.core.position.lerpVectors(p.hip, p.shoulder, 0.5).multiplyScalar(scale)
    wardrobe.update(p, seconds, energy)
    body.updateMatrixWorld(true)
    anchors.neck.copy(p.neck).multiplyScalar(scale)
    anchors.head.copy(p.head).multiplyScalar(scale)
    anchors.shoulder.copy(p.shoulder).multiplyScalar(scale)
    anchors.hip.copy(p.hip).multiplyScalar(scale)
    anchors.lean = p.lean
    anchors.gaze = p.gaze
    anchors.frontal = p.frontal
    // The white knot sits on the forehead. Other knots follow the collar.
    // Compose only local transforms so negative scales and parent motion
    // never contaminate the attachment coordinate.
    if (pin) {
      anchors.knot.set(0, 0, 0)
      for (let node: Object3D | null = pin; node && node !== body; node = node.parent)
        anchors.knot.applyMatrix4(node.matrix)
    } else anchors.knot.copy(p.knot).multiplyScalar(scale)
  }
  function dispose() {
    if (released) return
    released = true
    wardrobe.dispose()
    cel.dispose()
    pool.release()
    body.removeFromParent()
  }
  pose(0, 'idle', 0)
  return {
    body,
    sockets,
    anchors,
    costume,
    pose,
    grip,
    armOrigin,
    elbow,
    toe,
    finish: cel.finish,
    floorAt: cel.floorAt,
    dispose,
  }
}
export type Fighter = ReturnType<typeof makeFighter>
