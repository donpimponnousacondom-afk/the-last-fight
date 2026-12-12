import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SphereGeometry,
  Vector3,
  type Material,
} from 'three'
import { stairField } from './ironwork'
import { makeLandings } from './landings'
import { fixtures } from './fixtures'
import { makeBus, makeMailbox, makeWindowCat } from './miniatures'
import { ease, tau } from './cast-motion'
import { seededRandom, enableShadows } from '../diorama/construction.js'
import { buildStage, type Building } from '../diorama/stage'
import { people, cars, train } from '../studio/cast'
import { paintEvacuation } from './evacuation'
import { newActorTrack, type Vec3 } from '../studio/tracks'
import type { Art } from '../diorama/environment'
import { buildFleet } from './fleet'
import { createFacadeDamage } from './facade-damage'
import { firstCab, implosion, outward, busAt, skidZ, type Motor } from './motor'

// Separate the original, unbatched model along its toy seams. We retain the
// source geometry and its window textures, even after the street falls apart.
export function makeBlocks() {
  const units: { body: Group; rest: Vector3; building: number; floor: number; side: number }[] = []
  function split({ x, index, root, start, height, back, front }: Building) {
    const parts = root.children.splice(start)
    const byFloor = new Map<number, Group>()
    for (const node of parts) {
      const y = node.position.y
      const floor =
        node.scale.y > height * 0.48
          ? -1
          : y > height - 0.19
            ? 5
            : Math.floor(Math.min(4, Math.max(0, y / 3.25)))
      const side = node.position.z > front - 0.89 ? 1 : node.position.z < back + 0.85 ? -1 : 0
      const id = floor * 4 + side
      let body = byFloor.get(id)
      if (!body) {
        body = new Group()
        body.name = 'Block ' + (index + 1) + ' · layer ' + floor + ' · ' + side
        body.position.set(
          x,
          floor < 0 ? height * 0.48 : Math.min(height, (floor + 0.5) * 3.25),
          side === 1 ? front : side === -1 ? back : (front + back) * 0.5,
        )
        root.add(body)
        byFloor.set(id, body)
        units.push({ body, rest: body.position.clone(), building: index, floor, side })
      }
      node.position.sub(body.position)
      node.parent = null
      body.add(node)
    }
  }
  function pose(amount: number, orbit = 0) {
    units.forEach(({ body, rest, building: i, floor: f, side: s }, k) => {
      const stagger = ((k * 19) % 37) / 37
      const u = ease(0.03 + stagger * 0.27, 1, amount)
      const sky = ease(0.54, 1, amount)
      const a = 2.39996323 * k + orbit
      const z = s === 1 ? 1 : s === -1 ? -1 : 0.32
      body.position.copy(rest)
      body.rotation.set(0, 0, 0)
      body.scale.setScalar(1)
      body.visible = f >= 0 || amount < 0.78
      if (!body.visible || amount <= 0) return
      if (f >= 0) {
        body.position.x += u * ((i - 2.5) * 2.8 + 3.46 * Math.cos(a))
        body.position.z += z * u * (1.3 + f * 0.23) + sky * 4.6 * Math.sin(a)
        body.position.y += u * (2.5 + f * 0.69 + 2 * Math.cos(a))
        body.rotation.set(u * 0.18 * Math.sin(a), u * (i - 2.5) * 0.108, u * 0.18 * Math.cos(2 * a))
      }
      if (sky > 0) {
        const r = 17 + 15 * stagger
        body.position.lerp(
          new Vector3(
            Math.cos(a) * r,
            5.75 + 11 * Math.sin(a) * 0.74 + Math.cos(2 * a) * 2 + stagger * 5,
            Math.sin(a * 1.17) * 8.5 - 6,
          ),
          sky,
        )
        body.rotation.x += sky * Math.sin(a * 4) * 0.62
        body.rotation.y += sky * (Math.sin(a * 3.4) * 1.12)
        body.rotation.z += sky * (Math.sin(4 * a) * 1.1 - 0.38)
        body.scale.setScalar(1 - sky * (0.53 + 0.22 * stagger))
      }
    })
  }
  return { units, split, pose }
}

// Deterministic little splinters and cards. Once dispersed they can be sampled
// at any time without stepping a simulation or crossing a random cut.
export function makeDebris(n: number) {
  const group = new Group()
  const rng = seededRandom(3669)
  const brick = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial({ roughness: 0.71 }), n)
  const sparks = new InstancedMesh(
    new SphereGeometry(1, 5, 4),
    new MeshBasicMaterial({ color: new Color(5.1, 2.1, 0.43), toneMapped: false }),
    n,
  )
  const chip = new Object3D()
  const shades = [
    0xa26448, 0xb85e3b, 0x584747, 0x47424b, 0x9d8b64, 0x342d31, 0xc0ad96, 0x652c25, 0x365450, 0x434b54,
  ]
  const colors = new Color()
  const phases = Array.from({ length: n }, (_, i) => {
    const a = tau * rng()
    const b = rng()
    const p = rng()
    const q = rng()
    brick.setColorAt(i, colors.set(shades[Math.floor(rng() * shades.length)]))
    return { a, b, p, q }
  })
  for (const x of [brick, sparks]) {
    x.frustumCulled = false
    group.add(x)
  }
  brick.castShadow = brick.receiveShadow = true
  function pose(amount: number, scale: number, mode: 'ring' | 'floor' | 'fall' = 'ring', offset = 0) {
    const count = amount > 0 ? Math.ceil(Math.min(amount, 1) * n) : 0
    group.visible = !!count
    brick.count = count
    sparks.count = mode === 'floor' ? Math.floor(count * 0.06) : count
    for (let i = 0; i < count; i++) {
      const { a, b, p, q } = phases[i]
      const angle = a + offset
      const s = 0.11 + q ** 3 * 0.89
      if (mode === 'ring') {
        const r = scale * (0.48 + 0.5 * p + 0.06 * Math.sin(b * 10))
        chip.position.set(
          Math.cos(angle) * r,
          Math.sin(angle) * r * 0.39 + (b - 0.5) * scale * 0.18,
          Math.sin(angle) * r * 0.45 + (b - 0.5) * scale * 0.27,
        )
      } else if (mode === 'fall') {
        chip.position.set(
          (b - 0.5) * scale,
          (p - 0.42) * scale * 0.65,
          (Math.sin(a) - 0.17) * scale * 0.34,
        )
      } else {
        const depth = p * 10.79 - 8.8
        const x = (b - 0.5) * scale
        const slot = depth > 0.19
        chip.position.set(
          x,
          slot
            ? -0.56
            : 0.1 +
                (0.18 + 1.79 * q * q) *
                  (1 - ease(-6, 1.9, depth)) *
                  (0.36 + 0.63 * Math.cos(0.54 * x + 1) ** 2),
          depth,
        )
      }
      chip.scale.set(s * (i % 13 === 1 ? 2.45 : 0.53), s * 0.25, 0.42 * s)
      chip.rotation.set(
        a * (mode === 'floor' ? 0.14 : 1),
        b * 9 + offset * 0.72,
        Math.cos(a * 2) * (mode === 'floor' ? 0.35 : 3.2),
      )
      chip.updateMatrix()
      brick.setMatrixAt(i, chip.matrix)
      chip.position.x += 1.51 * Math.sin(i * 1.87)
      chip.position.y += 1.21 * Math.sin(p * 7)
      chip.scale.setScalar((0.006 + q * q * 0.031) * Math.max(1, scale / 19))
      chip.updateMatrix()
      sparks.setMatrixAt(i, chip.matrix)
    }
    for (const x of [brick, sparks]) x.instanceMatrix.needsUpdate = true
  }
  return { group, pose }
}

export function buildModel(images: Art['images']) {
  const buildings = makeBlocks()
  const street = fixtures()
  const stage = buildStage(images, buildings.split, street.attach)
  const root = new Group()
  const bus = makeBus('crush')
  const facade = createFacadeDamage(stage.block)
  const landings = makeLandings()
  stage.block.add(landings.root)
  // Allocate permanent scenery before any cut-specific road surfaces. Three
  // uses material IDs when sorting opaque geometry. A first seek into the
  // rubble must give the same depth ties as playing into it from street level.
  facade.prepare()
  // The climb takes place between the bus crush and the next pressure
  // wave, while the actual frontages are held at their second damage pass.
  facade.pose(0.4)
  const iron = stairField(stage.block)
  facade.pose(0)
  const stones = bus.body.children.filter((o) => o.userData.loose)
  const settled = new Vector3(...busAt(44.5).position)
  const pane = makeWindowCat()
  const box = makeMailbox()
  const debris = makeDebris(1664)
  const set = new Group()
  const rubble = new Group()
  const mat = (color: number) => new MeshStandardMaterial({ color, roughness: 0.59 })
  const table = new Mesh(new BoxGeometry(34, 0.68, 15), mat(0x282938))
  table.position.set(0, -0.344, -2.62)
  table.receiveShadow = true
  const rim = new Mesh(new BoxGeometry(34.02, 0.067, 15.02), mat(0x977154))
  rim.position.set(0, -0.56, -2.62)
  const floor = new Mesh(
    new PlaneGeometry(34, 15),
    new MeshBasicMaterial({ color: 0x120e1c, transparent: true, opacity: 0.27 }),
  )
  floor.rotation.x = -Math.PI * 0.5
  floor.position.set(0, 0.001, -2.62)
  const tower = new Group()
  const slat = mat(0x70412d),
    steel = mat(0x20232b)
  for (let i = 0; i < 28; i++) {
    const h = (i * tau) / 28
    const wood = new Mesh(new BoxGeometry(0.254, 2.18, 0.124), slat)
    wood.position.set(Math.sin(h) * 1.1, 0, Math.cos(h) * 1.1)
    wood.rotation.y = h
    tower.add(wood)
  }
  for (const v of [-1, -0.41, 0.4, 1]) {
    const band = new Mesh(new CylinderGeometry(1.19, 1.19, 0.06, 32, 1, true), steel)
    band.position.y = v
    tower.add(band)
  }
  const cap = new Mesh(new CylinderGeometry(0.02, 1.34, 0.57, 32), steel)
  cap.position.y = 1.36
  tower.add(cap)
  tower.position.set(13.7, 1.26, -3.3)
  tower.rotation.set(0.24, 0.57, -1.47)
  rubble.add(table, rim, floor, tower)
  const tire = new Mesh(stage.tires.geometry, (stage.tires.material as Material).clone())
  ;(tire.material as Material).vertexColors = true
  ;(tire.material as Material).clippingPlanes = null
  const traffic = buildFleet(stage.vehicles[1].root, tire)
  const cabs = traffic.cabs.map((c) => c.cab)
  set.add(bus.body, box.body, pane.body, traffic.root, rubble)
  enableShadows(set)
  root.add(stage.block, set, debris.group)
  const track = { ...newActorTrack(), visible: false }
  const still = Object.fromEntries([train, ...cars, ...people].map((a) => [a.id, track]))

  // Descend onto the bare tabletop through one continuous camera move.
  // The shattered miniature slides off the near edge as the plinth rises
  // into its final coordinate system. Never shift the separate cast group.
  function tabletop(amount: number) {
    const t = Math.max(0, Math.min(1, amount))
    const fall = ease(0, 0.94, t)
    stage.block.visible = t < 1
    stage.block.position.set(0, -22 * fall * fall, -34 * fall)
    rubble.visible = t > 0
    rubble.position.y = -10.297 * (1 - ease(0.249, 0.96, t))
    tower.rotation.z = -1.42
  }
  function base(time: number, ending = false) {
    tabletop(ending ? 1 : 0)
    street.pose(0)
    facade.pose(0)
    landings.pose(time)
    traffic.reset()
    for (const item of traffic.cabs) item.pose(0, 0)
    stage.block.visible = !ending
    rubble.visible = ending
    stage.tick(Math.round(time * 60), 60, still)
    stage.reverseAngle(0)
    stage.reflect(!ending ? 1 : -1)
    const platform = stage.block.getObjectByName('Spring St station')!
    platform.visible = true
    for (const child of stage.block.children) child.visible = true
    stage.character.shadow.visible = false
    stage.character.body.visible = false
    stage.reverseAngle(0)
    if (ending) stage.block.visible = false
    for (const obj of [bus.body, box.body, pane.body, ...cabs]) {
      obj.visible = false
      obj.position.setScalar(0)
      obj.scale.setScalar(1)
      obj.rotation.set(0, 0, 0)
    }
    buildings.pose(0)
    debris.group.rotation.set(0, 0, 0)
    debris.group.position.setScalar(0)
    if (ending) debris.pose(1, 32, 'floor')
    else debris.pose(0, 1)
  }
  function damage(time: number, motor: Motor) {
    const physical = time >= firstCab && time < 85 + 1 / 3
    traffic.direct(time, motor, physical)
    const phase = (at: number, duration: number) => Math.max(0, Math.min(1, (time - at) / duration))
    const amount =
      0.2 * phase(32.842, 2.5) +
      0.2 * phase(implosion + 0.103, 2.5) +
      0.32 * phase(outward, 4) +
      0.28 * phase(92.815, 3.5)
    facade.pose(amount)
    landings.pose(time)
    if (time >= firstCab && time < 85 + 1 / 3) {
      const { pressure, position, turn, roll, pitch, approach } = busAt(time)
      coach(time, pressure, position, turn, approach, skidZ)
      bus.body.rotation.set(pitch, turn, roll, 'YXZ')
      // Once the glass has settled, leave it in its own street coordinates.
      // A second impact moves only the body and the pieces still bolted to it.
      if (pressure >= 1)
        for (const obj of stones) {
          obj.quaternion.copy(bus.body.quaternion).invert()
          obj.position.copy(settled).sub(bus.body.position).applyQuaternion(obj.quaternion)
        }
    }
  }
  function roof(i: number, t: number) {
    return traffic.cabs[i].roof(t)
  }
  function cab(i: number, x: number, y: number, z: number, roll = 0, turn = 0) {
    const c = cabs[i]
    c.visible = true
    c.position.set(x, y, z)
    c.rotation.set(0, turn, roll, 'YXZ')
    return c
  }
  function fleet(lift = 0, flip = 0, z = 11.94) {
    for (let i = 0; i < 5; i++) {
      const u = ease((4 - i) * 0.104, (4 - i) * 0.104 + 0.5, flip)
      const w = i === 4 ? lift : 0
      cab(i, -13.7 + 4.9 * i, 0.026 + u * 0.88 + w * 0.99, z, w * 0.46 - u * 0.52)
    }
  }
  function coach(
    t: number,
    open: number,
    xyz: Vec3,
    turn = 0,
    door = 0,
    travelZ?: (amount: number) => number,
  ) {
    bus.body.visible = true
    bus.body.position.set(...xyz)
    bus.body.rotation.set(0, turn, 0, 'YXZ')
    for (const obj of stones) {
      obj.position.setScalar(0)
      obj.quaternion.identity()
    }
    bus.pose(t, open, door, travelZ)
  }
  function windowAt(t: number, amount: number, xyz: Vec3, turn = 0) {
    pane.body.visible = true
    pane.body.position.set(...xyz)
    pane.body.rotation.y = turn
    pane.pose(t, amount)
  }
  function mailbox(t: number, amount: number, xyz: Vec3) {
    box.body.visible = true
    box.body.position.set(...xyz)
    box.pose(t, amount)
  }

  // Main-show seconds, sampled after the original stage clock.
  function evacuate(t: number) {
    paintEvacuation(stage.crowd, t)
  }
  return {
    root,
    stage,
    buildings,
    iron,
    street,
    roof,
    damage,
    traffic,
    facade,
    debris,
    tower,
    tabletop,
    base,
    cab,
    fleet,
    coach,
    windowAt,
    mailbox,
    evacuate,
    pane,
    bus,
    box,
  }
}
