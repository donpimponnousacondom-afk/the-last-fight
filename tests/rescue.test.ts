import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Line3, Mesh, Quaternion, Vector3, type Object3D } from 'three'
import { proportions, samplePose } from '../src/battle/cast-motion'
import { performer, relay, roles, type Performer } from '../src/battle/company'
import { holdOn, recover, type Retreat, type Stance } from '../src/battle/rescue'
import { relics } from '../src/battle/relics'

const world = (node: Object3D) => node.getWorldPosition(new Vector3())
const same = (a: Vector3, b: Vector3) =>
  assert.ok(a.distanceTo(b) < 1e-7, 'position error ' + a.distanceTo(b) + ' m')

function place(actor: Performer, p: Stance, time: number, turn = 0) {
  actor.body.position.set(p.x, p.y, p.z)
  actor.body.rotation.set(0, turn, p.roll, 'YXZ')
  actor.body.scale.x = p.face
  actor.pose(time, p.action, p.phase, 0, p.blend)
}

for (const role of ['white', 'yellow', 'blue'] as const) {
  test(
    role + ' rescue approaches from either side, shares a grip and leaves with the original partner',
    () => {
      for (const sign of [-1, 1] as const) {
        const down = performer(role),
          guard = performer(role)
        const c: Retreat = {
          role,
          x: 0.466,
          floor: role === 'white' ? -6.753 : 0.031,
          z: 9.78,
          exit: 0.466 + sign * 10.4,
          arrival: 0.6,
          lift: 1.4,
          move: 1.95,
          clear: 3.72,
          front: sign,
        }
        const scale = proportions[role].scale
        const toes = samplePose(role, 'fall', 1).legs.map((leg) => leg.toe.multiplyScalar(scale))
        const sample = (t: number) => {
          const key = recover(c, t)
          place(guard, key.carrier, t, key.twist)
          place(down, key.dropped, t)
          const before = world(guard.sockets.right)
          const target = holdOn(guard, down, key.grip)
          const clasp = world(guard.sockets.right),
            support = world(guard.sockets.left)
          if (!key.grip) {
            assert.equal(target, undefined)
            same(clasp, before)
          }
          return {
            key,
            clasp,
            relative: clasp.clone().sub(guard.body.position),
            support,
            partner: world(down.sockets.left),
            target,
            head: world(down.sockets.head),
          }
        }
        const first = sample(c.arrival)
        assert.equal(first.key.carrier.x, c.exit)
        assert.equal(first.key.dropped.x, c.x)
        assert.equal(first.key.dropped.y, c.floor)
        assert.equal(first.key.grip, 0)
        const pickup = sample(c.lift + 0.24),
          escape = sample(c.clear - 0.23)
        let prior = first,
          biggestStep = 0,
          biggestGap = 0,
          widestSupport = 0
        let claspFrames = 0
        for (let n = 0; n <= Math.ceil((c.clear - c.arrival) * 60); n++) {
          const frame = sample(c.arrival + n / 60)
          const { key, clasp, support, partner, target, head } = frame
          assert.ok(
            key.travel >= prior.key.travel && key.grip >= prior.key.grip && key.raise >= prior.key.raise,
          )
          assert.ok(head.distanceTo(world(guard.sockets.head)) > 0.5)
          assert.ok(world(down.sockets.core).distanceTo(world(guard.sockets.core)) > 0.55)
          // The carried performer pivots up while one toe still trails the
          // ground. Test actual articulated joints, including the mirrored root.
          const low = Math.min(...toes.map((v) => down.body.localToWorld(v.clone()).y)) - c.floor
          assert.ok(low > 0.025 && low < 0.085)
          if (key.raise === 1) assert.ok(head.y > c.floor + 1.04)
          // Remove the entry sprint before measuring the overlap between
          // the running arms and receiving pose.
          biggestStep = Math.max(biggestStep, prior.relative.distanceTo(frame.relative))
          if (key.grip === 1) {
            assert.ok(target)
            same(clasp, target)
            same(partner, target)
            const arm = new Line3(partner, down.elbow(0))
            const contact = arm.closestPointToPoint(support, true, new Vector3())
            biggestGap = Math.max(biggestGap, contact.distanceTo(support))
            widestSupport = Math.max(widestSupport, partner.distanceTo(support))
            assert.ok(clasp.distanceTo(guard.armOrigin(1)) <= 0.663 * scale)
            assert.ok(support.distanceTo(guard.armOrigin(0)) <= 0.663 * scale)
            assert.ok(prior.clasp.distanceTo(clasp) < 0.225)
            claspFrames++
          }
          prior = frame
        }
        assert.ok(claspFrames > 110)
        assert.ok(biggestGap < 1e-7, 'supporting hand missed by ' + biggestGap + ' m')
        assert.ok(widestSupport > 0.09, 'both hands remained in the same place')
        assert.ok(biggestStep < 0.45, 'wrist jumped ' + biggestStep + ' m at 60 Hz')
        assert.ok((prior.key.dropped.x - c.x) * sign > 9.9)
        assert.ok((prior.key.carrier.x - c.exit) * sign > 0)
        assert.deepEqual(sample(c.lift + 0.24), pickup)
        assert.deepEqual(sample(c.arrival), first)
        assert.deepEqual(sample(c.clear - 0.23), escape)
        guard.dispose()
        down.dispose()
      }
    },
  )
}

test('both hands solve in world space under a mirrored parent, including full folds and distant goals', () => {
  const stage = new Group()
  stage.position.set(6.7, -3.1, 12)
  stage.rotation.set(0.19, 0.42, -0.33)
  stage.scale.set(-1.3, 1.3, 1.3)
  for (const role of roles) {
    const f = performer(role)
    stage.add(f.body)
    f.body.position.set(0.5, 0.4, -1.7)
    f.body.rotation.set(-0.31, -0.27, 0.42, 'YXZ')
    f.body.scale.set(-0.91, 0.91, 0.91)
    for (const arm of [0, 1] as const) {
      f.pose(0.575, 'brace', 0.37)
      const socket = arm ? f.sockets.right : f.sockets.left
      const other = arm ? f.sockets.left : f.sockets.right
      const anchor = f.armOrigin(arm)
      const rest = world(socket),
        still = world(other)
      const goal = anchor.clone().add(new Vector3(0.3, -0.25, 0.17))
      f.grip(arm, goal, 0)
      same(world(socket), rest)
      f.grip(arm, goal, 0.37)
      same(world(socket), rest.clone().lerp(goal, 0.37))
      f.grip(arm, goal)
      same(world(socket), goal)
      f.grip(arm, anchor)
      same(world(socket), anchor)
      const radius = 0.662 * proportions[role].scale * 0.91 * 1.3
      assert.ok(Math.abs(f.elbow(arm).distanceTo(anchor) - radius / 2) < 1e-7)
      const axis = new Vector3(0.5, 0.7, -0.2).normalize()
      f.grip(arm, anchor.clone().addScaledVector(axis, 25))
      same(world(socket), anchor.clone().addScaledVector(axis, radius))
      same(f.elbow(arm), anchor.clone().addScaledVector(axis, radius * 0.5))
      same(world(other), still)
      f.pose(0.575, 'brace', 0.37)
      same(world(socket), rest)
    }
    f.dispose()
  }
})

test('every handoff preserves one animated object and rewinds through the same world arc', () => {
  const stage = new Group()
  stage.position.set(4.5, -2, 7)
  stage.rotation.set(0.1, 0.45, -0.08)
  const flight = new Group(),
    left = new Group(),
    right = new Group()
  stage.add(flight, left, right)
  left.position.set(-1.6, 0.18, -0.34)
  left.rotation.y = 0.371
  right.position.set(1.47, 0.05, 0.79)
  right.rotation.z = -0.42
  flight.position.set(0.88, -0.36, 0.1)
  flight.rotation.y = -0.23
  flight.scale.setScalar(1.14)
  for (const { id, wave, socket } of relics) {
    const giver = performer(wave),
      receiver = performer('hero')
    left.add(giver.body)
    right.add(receiver.body)
    receiver.body.scale.x = -1
    const original = giver.equip(id)
    const pass = relay(id, giver, receiver, flight)
    assert.equal(pass.item, original)
    const item = original.body
    const mesh = item.children[0]
    assert.ok(mesh instanceof Mesh)
    const geometry = mesh.geometry
    let disposed = 0
    geometry.addEventListener('dispose', () => disposed++)
    const sample = (u: number) => {
      const t = 0.318 + u * 0.932
      giver.pose(t, 'brace', 0.33 + 0.36 * u)
      receiver.pose(t, 'run', 0.15 + 0.41 * u)
      pass.sample(u, t)
      assert.equal(item.children[0], mesh)
      assert.equal(mesh.geometry, geometry)
      assert.equal(disposed, 0)
      assert.equal(giver.held.get(socket), u <= 0 ? original : undefined)
      assert.equal(receiver.held.get(socket), u >= 1 ? original : undefined)
      if (u <= 0 || u >= 1) {
        const owner = u <= 0 ? giver : receiver
        assert.equal(item.parent, owner.sockets[socket])
        same(world(item), world(owner.sockets[socket]))
        same(item.scale, new Vector3(1, 1, 1))
        assert.ok(item.quaternion.angleTo(new Quaternion()) < 1e-7)
        if (id === 'black-crown') {
          same(world(item), world(owner.sockets.head))
          assert.equal(mesh.material.uniforms.worn.value, 1)
        }
      } else {
        assert.equal(item.parent, flight)
        if (u === 0.5) {
          const centre = world(giver.sockets[socket]).lerp(world(receiver.sockets[socket]), 0.5)
          const middle = flight.worldToLocal(centre)
          assert.ok(item.position.y - middle.y > 0.65)
          assert.ok(Math.hypot(item.position.x - middle.x, item.position.z - middle.z) < 1e-7)
          assert.ok(item.scale.x < 0.9)
        }
      }
      item.updateWorldMatrix(true, false)
      return item.matrixWorld.toArray()
    }
    const start = sample(0),
      summit = sample(0.5)
    const ink = geometry.getAttribute('position').array.slice()
    const end = sample(1)
    assert.deepEqual(sample(0.5), summit)
    assert.deepEqual(geometry.getAttribute('position').array, ink)
    assert.deepEqual(sample(0), start)
    assert.deepEqual(sample(1), end)
    pass.dispose()
    assert.equal(disposed, 1)
    assert.equal(item.parent, null)
    assert.equal(giver.held.size + receiver.held.size, 0)
    giver.dispose()
    receiver.dispose()
  }
})
