// Fixed-step rigid-body solve. This produces a pose cache, never pixels.
// Rebuild with npm run vehicles after changing contacts or frame properties.
import R from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { halfWheelbase, halfTrack, tireRadius } from '../src/diorama/paths.js'
import { pressureSpeed } from '../src/battle/pressure'
import { taxiFrame } from '../src/battle/taxi-frame'
import {
  channels,
  stride,
  rows,
  driveRate,
  firstKick,
  restAt,
  implosion,
  taxiX,
  taxiZ,
  tireY,
  loose,
  unseat,
  ricochet,
  bodyDamage,
  readMotor,
  eventTime,
  outward,
} from '../src/battle/motor'
await R.init()
const world = new R.World({ x: 0, y: -13.46, z: 0 })
world.timestep = 1 / driveRate
world.numSolverIterations = 11
const events = new R.EventQueue(true)
const road = (x: number, y: number, z: number, w: number, h: number, d: number, friction = 0.81) => {
  world.createCollider(
    R.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
      .setTranslation(x, y, z)
      .setFriction(friction)
      .setRestitution(0.157),
  )
}
road(0, tireY - 0.25, 0, 48, 0.5, 27.3)
road(0, 0.174, 13.512, 48, 0.287, 0.186)
road(0, 0.084, 6.163, 48, 0.163, 0.731)
road(0, 2.33, 3.62, 48, 4.7, 0.456)
road(23.86, 0.111, 10.22, 0.19, 0.23, 7.88)
road(-23.86, 0.111, 10.22, 0.19, 0.23, 7.88)
// Rigid keep-out volume of the parked M6 in the adjacent lane. It loses
// most of its height once the gold ring gets to it.
const coach = world.createCollider(
  R.ColliderDesc.roundCuboid(5.15, 1.39, 1.04, 0.135).setTranslation(0, 1.514, 9.038).setFriction(0.66),
)
const turnWheel = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI * 0.5)
const tyre = () =>
  R.ColliderDesc.roundCylinder(0.086, tireRadius - 0.021, 0.021)
    .setRotation(turnWheel)
    .setRestitution(0.35)
    .setFriction(0.817)
const owner = new Map<number, number>()
const queue = (shape: R.ColliderDesc) =>
  shape.setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(80000)
const bodies: R.RigidBody[] = []
const fleet = Array.from({ length: 5 }, (_, i) => {
  const frame = taxiFrame(i)
  const at = (d: number) => {
    frame.prepare(d)
    const skin: number[] = []
    const point = new Vector3(),
      p = new Vector3()
    // A changing convex collision proxy uses the same yielded support
    // members as the visible car. Avoid a pristine box under a caved-in hood.
    for (const side of [-1, 1])
      for (const [x, y, z] of [
        [-2.338, 0.363, 0.693],
        [-2.143, 0.76, 0.815],
        [-1.729, 0.93, 0.854],
        [-0.918, 1.401, 0.614],
        [0.397, 1.447, 0.633],
        [1.194, 0.941, 0.881],
        [2.034, 0.821, 0.784],
        [2.327, 0.484, 0.699],
        [1.73, 0.213, 0.827],
        [-1.781, 0.213, 0.827],
        [0.183, 0.211, 0.867],
        [-0.241, 1.453, 0.622],
      ]) {
        frame.project(point.set(x, y, z * side), p)
        skin.push(...p.toArray())
      }
    return R.ColliderDesc.convexHull(Float32Array.from(skin))!
  }
  const initial = i === 4 ? 1 : 0.25
  const mobile = world.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setTranslation(taxiX(i), tireY, taxiZ)
      .setCcdEnabled(true)
      .setLinearDamping(0.335)
      .setAngularDamping(0.486),
  )
  const hull = world.createCollider(
    queue(at(initial).setFriction(0.517).setRestitution(0.223).setMass(1238)),
    mobile,
  )
  owner.set(hull.handle, i)
  const wheels = Array.from({ length: 4 }, (_, j) => {
    const collider = world.createCollider(
      queue(
        tyre()
          .setTranslation((j < 2 ? -1 : 1) * halfWheelbase, tireRadius, (j % 2 ? 1 : -1) * halfTrack)
          .setMass(24),
      ),
      mobile,
    )
    owner.set(collider.handle, i)
    return collider
  })
  bodies.push(mobile)
  return { mobile, wheels, hull, at, level: initial, hit: false, domain: false }
})
// The released tire is a spinning cylinder. Transfer the previous center
// velocity and rotation before allowing it to hit the kerb or other cars.
const freed = loose.map(() => {
  const body = world.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setEnabled(false)
      .setCcdEnabled(true)
      .setLinearDamping(0.38)
      .setAngularDamping(0.682),
  )
  world.createCollider(tyre().setMass(24).setFriction(0.67).setRestitution(0.51), body)
  bodies.push(body)
  return body
})
const movements = new Float32Array(rows * channels)
const rebounds: [R.RigidBody, number][] = []
const strength = new Float64Array(5)
const contact = Array.from({ length: 5 }, () => new Vector3())
const burst = [
  [-6.46, 6.49, -1.86, 0.395, 0.22],
  [-6.61, 7.611, -1.25, -0.697, 0.273],
  [-5.052, 7.991, -0.332, 0.512, -0.239],
  [6.771, 7.197, -0.708, -0.638, -0.344],
  [6.926, 6.593, -1.12, 0.576, -0.316],
]
const carried = new Set<R.RigidBody>()
const lifted = new Set<R.RigidBody>()
for (let k = 0; k < rows; k++) {
  const tick = k / driveRate
  const time = eventTime(tick)
  if (k === Math.round((41.919 - firstKick) * driveRate))
    coach.setShape(R.ColliderDesc.roundCuboid(5.15, 1.021, 1.02, 0.089).shape)
  strength.fill(0)
  for (let i = 0; i < 5; i++) {
    const f = fleet[i],
      body = f.mobile
    const t = time - ricochet(i)
    const p = body.worldCom(),
      pos = body.translation()
    if (!f.hit && t >= 0) {
      const [x, y, z, offset, lateral] = burst[i]
      const mass = body.mass()
      body.applyImpulseAtPoint(
        { x: x * mass, y: y * mass, z: z * mass },
        { x: p.x + offset, y: p.y - 0.336, z: p.z + lateral },
        true,
      )
      f.hit = true
    }
    const level = bodyDamage(i, time)
    if (level > f.level + 0.061 || (level === 1 && f.level < 1)) {
      f.hull.setShape(f.at(level).shape)
      f.hull.setMass(1238)
      f.level = level
    }
    if (!f.domain && time >= outward + Math.hypot(pos.x, pos.z - 10.12) / 13) {
      const x = Math.sign(pos.x),
        m = body.mass()
      body.applyImpulseAtPoint(
        {
          x: x * (2.715 + 0.21 * i) * m,
          y: (6.878 + 0.519 * (i % 3)) * m,
          z: (pos.z - 10.12) * 0.565 * m,
        },
        { x: p.x + x * (0.451 + 0.084 * i), y: p.y - 0.334, z: p.z + (i % 2 ? 0.621 : -0.36) },
        true,
      )
      f.domain = true
    }
  }
  for (const [j, item] of loose.entries()) {
    const tire = freed[j]
    if (tire.isEnabled() || time < unseat(j)) continue
    const { mobile, wheels } = fleet[item.cab],
      hub = wheels[item.wheel]
    const centre = hub.translation()
    const v = mobile.velocityAtPoint(centre),
      rotation = mobile.rotation()
    hub.setEnabled(false)
    tire.setEnabled(true)
    const side = item.wheel % 2 ? 1 : -1
    const travel = new Vector3(0, 0, side * 0.074).applyQuaternion(
      new Quaternion(rotation.x, rotation.y, rotation.z, rotation.w),
    )
    tire.setTranslation({ x: centre.x + travel.x, y: centre.y + travel.y, z: centre.z + travel.z }, true)
    tire.setRotation(rotation, true)
    const [x, y, z] = item.velocity,
      [rx, ry, rz] = item.spin
    tire.setLinvel({ x: v.x + x, y: v.y + y, z: v.z + z }, true)
    tire.setAngvel({ x: rx, y: ry, z: rz }, true)
    if ('reboundX' in item) rebounds.push([tire, item.reboundX])
  }
  // Pressure from the near side of the folded coach reaches each wheel only after travelling
  // across the wet lane. Push slightly below the hub, so a loose rim can
  // tip, catch a kerb, or rebound off the folded coach in the same solve.
  for (const tire of freed) {
    if (!tire.isEnabled() || lifted.has(tire) || time < implosion) continue
    const c = tire.worldCom(),
      dx = c.x + 1.145,
      dz = c.z - 10.856
    const distance = Math.hypot(dx, dz)
    if (c.y < 0 || distance > 6 || time < implosion + distance / pressureSpeed) continue
    const force = tire.mass() * Math.max(0, 1 - distance / 6)
    const kick = (force * 12) / Math.max(0.001, distance)
    tire.applyImpulseAtPoint(
      { x: kick * dx, y: force * 3.2, z: kick * dz },
      { x: c.x, y: c.y - 0.097, z: c.z },
      true,
    )
    lifted.add(tire)
  }
  // When the radial front reaches the loose wheels, lift the nearer
  // edge and let rotation and subsequent ground contacts run freely.
  for (const tire of freed) {
    if (time < outward || !tire.isEnabled() || carried.has(tire)) continue
    const c = tire.worldCom(),
      dz = c.z - 10.12
    const distance = Math.hypot(c.x, dz)
    if (c.y < 0 || time < outward + distance / 13) continue
    const mass = tire.mass()
    const dv = (mass * 5.73) / Math.max(0.001, distance)
    tire.applyImpulseAtPoint(
      { x: dv * c.x, y: mass * 7.09, z: dv * dz },
      { x: c.x - 0.048 * Math.sign(c.x), y: c.y - 0.114, z: c.z },
      true,
    )
    carried.add(tire)
  }
  if (k > 0) world.step(events)
  // Let the wheel clear its arch in the release solve. The rebound then
  // carries the loose tire across the M6 without kicking the cab a second time.
  for (const [tire, speed] of rebounds) tire.applyImpulse({ x: speed * tire.mass(), y: 0, z: 0 }, true)
  rebounds.length = 0
  events.drainContactForceEvents((e) => {
    for (const handle of [e.collider1(), e.collider2()]) {
      const id = owner.get(handle)
      if (id === undefined) continue
      const force = e.totalForceMagnitude() / driveRate / 4500
      if (force < 0.09 || force <= strength[id]) continue
      strength[id] = force
      const p = fleet[id].mobile.translation()
      contact[id].set(p.x, Math.max(tireY, p.y), p.z)
      world.contactPair(
        world.getCollider(e.collider1()),
        world.getCollider(e.collider2()),
        (manifold) => {
          if (manifold.numSolverContacts()) {
            const at = manifold.solverContactPoint(0)
            if (at) contact[id].set(at.x, at.y, at.z)
          }
        },
      )
    }
  })
  for (const [i, body] of bodies.entries()) {
    const pos = body.translation(),
      r = body.rotation()
    movements.set(
      [
        pos.x,
        pos.y,
        pos.z,
        r.x,
        r.y,
        r.z,
        r.w,
        i < 5 ? strength[i] : 0,
        ...(strength[i] > 0 ? contact[i].toArray() : [0, 0, 0]),
      ],
      k * channels + i * stride,
    )
  }
}
const { events: hits } = readMotor(movements.buffer)
const target = new URL('../public/shots/vehicles.bin', import.meta.url)
writeFileSync(target, new Uint8Array(movements.buffer))
console.log(
  'Rapier',
  R.version(),
  rows,
  'samples',
  hits.length,
  'collisions',
  createHash('sha256').update(new Uint8Array(movements.buffer)).digest('hex'),
)
for (const t of [0, 0.5, 1, 1.5, 2.68, restAt - 0.01, restAt + 0.94, restAt + 1.79, restAt + 4.61]) {
  console.log(
    t,
    bodies
      .map((_, i) =>
        [
          ...movements.slice(
            Math.round(t * driveRate) * channels + i * stride,
            Math.round(t * driveRate) * channels + i * stride + 3,
          ),
        ]
          .map((v) => v.toFixed(1))
          .join('/'),
      )
      .join('  '),
  )
}
console.log(
  hits.filter((e) => e.force > 0.38).map((e) => [e.cab, e.time.toFixed(3), e.force.toFixed(2)]),
)
events.free()
world.free()
