import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Matrix4, Mesh, Object3D, Vector3, Sphere, PerspectiveCamera } from 'three'
import { performer } from '../src/battle/company'
import { makeSign } from '../src/battle/hand'
import { landingHulls } from './landing-hulls'
import { cameraTransform } from '../src/studio/rig'
import { readFileSync } from 'node:fs'
import { busAt, loose, readMotor } from '../src/battle/motor'
import { tireRadius } from '../src/diorama/paths.js'
import { encircle } from '../src/action/encircle'
import { crossPose } from '../src/action/crossing'
import { braceAt, palmOnRoad } from '../src/action/circle-motion'
import { drawing } from '../src/action/motion'
import { silverAt, silverMarks } from '../src/action/silver'
import { road } from '../src/action/stage'
import { orbitAt, release, stopZ, turnStart } from '../src/action/orbit'
import { stage } from '../src/action/stage'
import {
  samplePose,
  proportions,
  type Role,
  type Action,
  type Blend,
  type RigPose,
} from '../src/battle/cast-motion'
import type { Board } from '../src/battle/panel-renderer'
import { atFrame } from '../src/battle/story'

// Exercise the stage transforms, clock and real skeletal sampler without a
// renderer. The camera check uses the same local joints as the GPU contours.
function rehearsal() {
  function actor(role: Role) {
    const body = new Group()
    const core = new Object3D()
    const wrist = new Object3D()
    let joints = samplePose(role, 'idle', 0)
    body.add(core, wrist)
    return {
      role,
      body,
      get joints() {
        return joints
      },
      sockets: { core, wrist },
      finish() {},
      pose(
        _clock: number,
        action: Action,
        phase: number,
        power: number,
        blend?: Blend,
        sketch?: RigPose,
      ) {
        const p = sketch ?? samplePose(role, action, phase, power, blend)
        joints = p
        const scale = proportions[role].scale
        core.position.lerpVectors(p.hip, p.shoulder, 0.5).multiplyScalar(scale)
        wrist.position.copy(p.arms[1].wrist).multiplyScalar(scale)
      },
    }
  }
  const cast: ReturnType<typeof actor>[] = []
  const b = {
    model: {},
    scene: new Group(),
    actors: new Group(),
    chorus: new Group(),
    foreground: new Group(),
    marks: { shade: () => new Object3D() },
    place(role: Role, _x: number, _y: number, _z: number, o: { remote?: boolean }) {
      const f = actor(role)
      ;(o.remote ? b.chorus : b.actors).add(f.body)
      cast.push(f)
      return f
    },
  }
  const d = stage(b as unknown as Board, atFrame(60 * turnStart))
  const play = encircle(d)
  const seek = (t: number) => {
    const eye = orbitAt(t)
    play(t, eye.angle, eye.distance)
    return eye
  }
  return { d, cast, b, seek }
}

test('the approach and the airborne recoil keep knees and elbows on continuous arcs at 480 Hz', (t) => {
  const { cast, d, seek } = rehearsal()
  t.after(() => d.dispose())
  const camera = new PerspectiveCamera()
  const pixels = new Vector3(960, 540, 0)
  const rate = 480
  // At the end of the run and midway through the release two opposite
  // bend directions nearly cancel. Test at eighths of an exposure so a
  // flip cannot hide behind an apparently smooth wrist or foot path.
  for (const [from, to] of [
    [1.4, 2.6],
    [release + 0.94, release + 2.033],
  ]) {
    let last: Vector3[] | undefined, previous: Vector3[] | undefined
    for (let n = Math.ceil(from * rate); n <= to * rate; n++) {
      const o = seek(n / rate)
      cameraTransform(
        camera,
        {
          position: [o.distance * Math.sin(o.angle), o.height, stopZ + o.distance * Math.cos(o.angle)],
          target: [o.aimX, o.aimY, stopZ],
          fov: o.fov,
          roll: o.roll,
        },
        16 / 9,
      )
      const now = cast.flatMap(({ body, role, joints: p }) =>
        [p.arms[0].elbow, p.arms[1].elbow, p.legs[0].knee, p.legs[1].knee].map((v) =>
          v
            .clone()
            .multiplyScalar(proportions[role].scale)
            .applyMatrix4(body.matrixWorld)
            .project(camera)
            .multiply(pixels),
        ),
      )
      if (last && previous)
        for (let i = 0; i < now.length; i++) {
          const point = now[i]
          if (Math.abs(point.x) > 980 || Math.abs(point.y) > 540) continue
          const delta = point.clone().add(previous[i]).addScaledVector(last[i], -2)
          assert.ok(
            delta.length() < 0.8,
            cast[Math.floor(i / 4)].body.name + ' joint flipped at frame ' + (60 * turnStart + n / 8),
          )
        }
      previous = last
      last = now
    }
  }
})

test('each silver streak leaves Blue’s moving hand and the planted dodge clears all three', (t) => {
  const { cast, d, seek } = rehearsal()
  t.after(() => d.dispose())
  const player = cast[2]
  assert.equal(player.role, 'blue')
  assert.equal(silverMarks.length, 3)
  for (const [i, [at]] of silverMarks.entries()) {
    seek(at)
    const wrist = player.sockets.wrist.getWorldPosition(new Vector3())
    const from = silverAt(at, i)
    assert.ok(
      wrist.distanceTo(from) < 0.00001,
      `release ${i} missed the hand by ${wrist.distanceTo(from)}`,
    )
    let clearance = Infinity
    for (let n = Math.ceil(at * 240); n < (at + 5.72) * 240; n++) {
      const s = n / 240
      const k = crossPose(s),
        p = drawing(k)
      const [x, y, z] = k.root!
      const head = p.head.clone().add(new Vector3(x, y + road, z + stopZ))
      if (s > 1.3 && s < 6.2)
        assert.ok(Math.abs(p.legs[0].toe.y + y - 0.055) < 0.003, 'plant slipped at ' + s)
      clearance = Math.min(clearance, head.distanceTo(silverAt(s, i)))
    }
    // A close pass should miss by less than a head radius beyond the rim.
    assert.ok(clearance > 0.3 && (i !== 0 || clearance < 0.42), 'silver streak spacing ' + clearance)
    seek(12)
    seek(at)
    assert.ok(player.sockets.wrist.getWorldPosition(new Vector3()).distanceTo(from) < 0.00001)
  }
})

test('the 36 figures hold in depth, release in radial order and survive non-linear seeking', () => {
  const { cast, d, seek } = rehearsal()
  assert.equal(cast.length, 36)
  assert.ok(cast.filter((a) => a.role === 'blue').length > 18)
  seek(release)
  const arrested = d.snapshots()
  const centres = cast.map((a) => a.sockets.core.getWorldPosition(new Vector3()))
  const radius = (v: Vector3) => Math.hypot(v.x, v.z - stopZ)
  assert.ok(centres.filter((v) => radius(v) < 2.8).length >= 10)
  assert.ok(centres.some((v) => v.y > 4.5))
  assert.ok(centres.some((v) => v.y < 0.6))
  for (const [i, p] of centres.entries()) {
    for (const q of centres.slice(0, i)) assert.ok(p.distanceTo(q) > 0.9)
  }
  const here = new Vector3()
  for (const t of [release + 0.16, release + 0.29, release + 0.452, release + 0.713, 12, 13]) {
    seek(t)
    for (const [i, f] of cast.entries()) {
      assert.equal(f.body.visible, true)
      f.sockets.core.getWorldPosition(here)
      const r = radius(centres[i])
      if (t < release + r / 13) assert.ok(here.distanceTo(centres[i]) < 1e-8)
      else assert.ok(radius(here) > r)
    }
  }
  assert.ok(cast[0].sockets.core.getWorldPosition(here).x > 10)
  assert.ok(cast[0].body.scale.y > 1.2)
  seek(15.5)
  assert.equal(d.snapshots().length, 0)
  seek(3.043)
  seek(release)
  assert.deepEqual(d.snapshots(), arrested)
  d.dispose()
})

test('entrance, frozen ring and release clear all five tilted cabs and the folded M6', () => {
  const { cast, d, seek } = rehearsal()
  const bank = readFileSync(new URL('../public/shots/vehicles.bin', import.meta.url))
  const motion = readMotor(Uint8Array.from(bank).buffer)
  const cabs = Array.from({ length: 5 }, () => new Matrix4())
  const coach = new Matrix4()
  const fleet = [...cabs, coach]
  const wheel = new Object3D(),
    wheelId = 5 + loose.findIndex(({ cab }) => cab === 2)
  const root = new Object3D()
  const world = new Vector3()
  const local = new Vector3()
  for (let n = 0; n <= 60 * 13.8; n++) {
    const t = n / 60
    for (const [j, cab] of cabs.entries()) {
      motion.place(j, turnStart + t, root)
      assert.ok(root.visible)
      root.updateMatrix()
      cab.copy(root.matrix).invert()
    }
    const vehicle = busAt(turnStart + t)
    root.position.fromArray(vehicle.position)
    root.rotation.set(vehicle.pitch, vehicle.turn, vehicle.roll, 'YXZ')
    root.updateMatrix()
    coach.copy(root.matrix).invert()
    motion.place(wheelId, turnStart + t, wheel)
    seek(t)
    for (const { body, role, joints: p } of cast) {
      const points = [p.head, p.shoulder, p.hip]
      for (const leg of p.legs) points.push(leg.knee, leg.ankle, leg.toe)
      for (const arm of p.arms) points.push(arm.elbow, arm.wrist)
      for (const joint of points) {
        world.copy(joint).multiplyScalar(proportions[role].scale).applyMatrix4(body.matrixWorld)
        const radius = (joint === p.head ? 0.224 : 0.08) * body.scale.y
        if (body.visible && world.distanceTo(wheel.position) < radius + tireRadius + 0.014 + 0.065)
          assert.fail(`${body.name} touches the middle cab wheel at frame ${n + 60 * turnStart}`)
        for (const inverse of fleet) {
          // Padded taxi hull in its own space. The roof and hood share
          // the full height so the backlit silhouettes stay separate.
          const { x, y, z } = local.copy(world).applyMatrix4(inverse)
          const gap =
            inverse === coach
              ? Math.max(Math.abs(x) - 5.35, z - 1.42, -1.716 - z, y - 3.137, -y)
              : Math.max(Math.abs(x) - 2.34, Math.abs(z) - 0.972, y - 1.592, -y)
          if (gap < radius + 0.08)
            assert.fail(
              `${body.name} touches ${inverse === coach ? 'the M6' : 'cab ' + (1 + cabs.indexOf(inverse))} at frame ${n + 60 * turnStart}`,
            )
        }
      }
    }
  }
  d.dispose()
})

test('the lens passes the airborne hand once and keeps the sign clear', () => {
  const { cast, d, b, seek } = rehearsal()
  const camera = new PerspectiveCamera()
  const point = new Vector3()
  const frames: number[] = []
  const previous = cast.map(() => new Vector3())
  for (let n = 0; n <= 60 * 11; n++) {
    const t = n / 60
    const { angle, distance, height, aimX, aimY, roll, fov } = seek(t)
    camera.position.set(distance * Math.sin(angle), height, stopZ + distance * Math.cos(angle))
    camera.lookAt(aimX, aimY, stopZ)
    camera.rotateZ((roll * Math.PI) / 180)
    camera.aspect = 16 / 9
    camera.fov = fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    for (const [i, f] of cast.entries()) {
      f.sockets.core.getWorldPosition(point)
      if (t > 2.6 && t < release) assert.ok(point.distanceTo(previous[i]) < 0.003)
      previous[i].copy(point)
      f.sockets.wrist.getWorldPosition(point)
      assert.ok(point.distanceTo(camera.position) > 0.29)
      if (f.body.parent !== b.foreground) continue
      const depth = -point.applyMatrix4(camera.matrixWorldInverse).z
      if (depth < camera.near) continue
      const extent = Math.tan((fov * Math.PI) / 360) * depth
      if (Math.abs(point.x) < (extent * 16) / 9 + 0.06 && Math.abs(point.y) < 0.82 * extent + 0.06)
        frames.push(n)
    }
  }
  assert.ok(frames.length === 4 || frames.length === 5)
  assert.ok(frames[0] > 270 && frames[frames.length - 1] < 310)
  assert.equal(frames[frames.length - 1] - frames[0], frames.length - 1)
  d.dispose()
})

test('the two capes framing the raised hand stay in front of the fire escape', () => {
  const { d, seek } = rehearsal()
  const actor = performer('blue')
  const points: Mesh[] = []
  actor.body.traverse((node) => {
    if (node instanceof Mesh && node.name.startsWith('blue streamer')) points.push(node)
  })
  assert.ok(points.length > 0)
  const p = new Vector3()
  for (let f = 3771; f <= 3915; f++) {
    seek(f / 60 - turnStart)
    const poses = d.snapshots()
    for (const id of [31, 33]) {
      const key = poses[id - 1]
      assert.equal(key.role, 'blue')
      actor.body.matrix
        .fromArray(key.transform)
        .decompose(actor.body.position, actor.body.quaternion, actor.body.scale)
      actor.pose(key.time, key.action, key.phase, key.power)
      for (const cloth of points) {
        const position = cloth.geometry.attributes.position
        for (let v = 0; v < position.count; v++) {
          p.fromBufferAttribute(position, v).applyMatrix4(cloth.matrixWorld)
          // The lower fire escape projects 1.19 m out from the brick at Z=3.57.
          if (p.y > 2.65 && p.y < 4.96 && p.z < 4.8)
            assert.fail('Cloak ' + id + ' touches the storefront on frame ' + f + ' at ' + p.toArray())
        }
      }
    }
  }
  actor.dispose()
  d.dispose()
})

test('the planted heel and the far hand carry the weight through the orbit', () => {
  const first = drawing(crossPose(0.422)).legs[0].toe
  const palm = drawing(crossPose(3.6)).arms[0].wrist
  let previous
  for (let n = 0; n <= 15.5 * 240; n++) {
    const t = n / 240
    const key = crossPose(t)
    const p = drawing(key)
    if (t >= 0.423 && t <= release) {
      assert.ok(p.legs[0].toe.distanceTo(first) < 1e-8)
      assert.ok(Math.abs(key.root![0]) + Math.abs(key.root![1]) < 1e-8)
    }
    if (t >= braceAt && t <= 5.83) {
      assert.ok(palm.distanceTo(palmOnRoad) < 1e-8 && palm.y < 0.07)
      assert.ok(p.arms[0].wrist.distanceTo(palm) < 1e-8, 'sliding contact at ' + t)
    }
    if (t >= 3.37 && t <= 5.83) {
      assert.ok(p.arms[1].wrist.y - p.shoulder.y > 0.22)
      assert.ok(p.legs[1].toe.y > 0.28)
    }
    for (const arm of p.arms) {
      assert.ok(Math.abs(arm.wrist.distanceTo(arm.elbow) - 0.331) < 1e-6, 'arm length at ' + t)
    }
    const now = [p.head, ...p.legs.map((l) => l.knee), ...p.arms.flatMap((a) => [a.elbow, a.wrist])].map(
      (v) => v.clone().add(new Vector3(...key.root!)),
    )
    if (previous)
      for (const [i, q] of previous.entries())
        assert.ok(q.distanceTo(now[i]) < 0.05, 'joint pop at ' + t)
    previous = now
  }
})

test('the elbow, head and sign clear the aperture, with open space behind the crossing', (t) => {
  const { seek, cast, d } = rehearsal()
  const camera = new PerspectiveCamera()
  const lead = performer('hero')
  const sign = makeSign(lead, release)
  t.after(() => {
    sign.dispose()
    lead.dispose()
    d.dispose()
  })
  const screen = (q: Vector3) =>
    q
      .clone()
      .project(camera)
      .multiply(new Vector3(960, 540, 0))
  const radius = (q: Vector3, r: number) =>
    (540 * r) /
    (Math.tan((camera.fov * Math.PI) / 360) * -q.clone().applyMatrix4(camera.matrixWorldInverse).z)
  for (let frame = 3828; frame <= 3912; frame++) {
    const tick = frame / 60 - turnStart
    const o = seek(tick)
    cameraTransform(
      camera,
      {
        position: [o.distance * Math.sin(o.angle), o.height, stopZ + o.distance * Math.cos(o.angle)],
        target: [o.aimX, o.aimY, stopZ],
        fov: o.fov,
        roll: o.roll,
      },
      16 / 9,
    )
    const key = crossPose(tick)
    const p = drawing(key)
    lead.body.position.set(0, road, stopZ)
    lead.pose(key.clock!, key.action, key.phase, key.power, key.blend, p)
    const knot = sign.sample(tick)
    const head = lead.body.localToWorld(p.head.clone())
    const elbow = lead.elbow(1)
    const at = screen(knot)
    assert.ok(screen(head).y + radius(head, 0.252) < 470)
    assert.ok(screen(elbow).y - radius(elbow, 0.085) > -470)
    assert.ok(at.distanceTo(screen(head)) > radius(head, 0.252) + radius(knot, 0.091) + 35)
    for (const a of cast) {
      const u = a.joints
      for (const q of [
        u.head,
        u.shoulder,
        u.hip,
        ...u.arms.flatMap((v) => [v.wrist, v.elbow]),
        ...u.legs.flatMap((v) => [v.knee, v.toe]),
      ]) {
        const c = a.body.localToWorld(q.clone().multiplyScalar(proportions[a.role].scale))
        if (c.clone().applyMatrix4(camera.matrixWorldInverse).z >= -camera.near) continue
        const r = radius(c, (q === u.head ? 0.237 : 0.085) * a.body.scale.y)
        assert.ok(screen(c).distanceTo(at) - r > 110, 'background crosses the spark at ' + frame)
      }
    }
  }
})

test('the full ring reaches and clears the collapsing landings without crossing steel', (t) => {
  const { seek, cast, d } = rehearsal()
  const iron = landingHulls()
  t.after(() => {
    iron.dispose()
    d.dispose()
  })
  const probe = new Sphere()
  for (let n = 0; n <= 60 * 13.8; n++) {
    const tick = n / 60
    seek(tick)
    const frame = n + 60 * turnStart
    const leaves = iron.pose(frame / 60)
    for (const { body, role, joints: p } of cast) {
      const project = (v: Vector3) =>
        probe.center.copy(v).multiplyScalar(proportions[role].scale).applyMatrix4(body.matrixWorld)
      // Use the broad bounds only to skip performers far from a landing.
      if (leaves.every((l) => l.bounds.distanceToPoint(project(p.hip)) > 2.1)) continue
      const points = [p.hip, p.head, p.shoulder, p.hip.clone().lerp(p.shoulder, 0.5)]
      for (const a of p.arms)
        points.push(
          a.wrist,
          a.elbow,
          a.wrist.clone().lerp(a.elbow, 0.5),
          a.elbow.clone().lerp(a.start, 0.5),
        )
      for (const l of p.legs)
        points.push(
          l.knee,
          l.toe,
          l.ankle,
          l.knee.clone().lerp(l.ankle, 0.5),
          l.knee.clone().lerp(l.socket, 0.5),
        )
      for (const point of points) {
        project(point)
        probe.radius = (point === p.head ? 0.249 : 0.091) * body.scale.y
        for (const { bounds, beams, mesh } of leaves) {
          if (!bounds.intersectsSphere(probe)) continue
          assert.ok(
            !beams.some((b) => b.world.intersectsSphere(probe)),
            body.name + ' intersects ' + mesh.name + ' at frame ' + frame,
          )
        }
      }
    }
  }
})
