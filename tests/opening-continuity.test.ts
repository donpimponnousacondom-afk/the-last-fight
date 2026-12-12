import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Line3, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { arrivalFrame, trainTime } from '../src/action/arrival-walk'
import { exitRoute } from '../src/action/ascent'
import { drawing } from '../src/action/motion'
import { platformShots } from '../src/action/platform'
import { railCamera } from '../src/action/rail-camera'
import type { Stage } from '../src/action/stage'
import { streetFabric } from '../src/action/street-motion'
import { continueTrainSilk } from '../src/action/train-silk'
import { Tail } from '../src/arrival/fabric'
import { doorX, perform } from '../src/arrival/performance'
import { sampleCloth } from '../src/arrival/scarf'
import { performer } from '../src/battle/company'
import { evacuationAt } from '../src/battle/evacuation'
import { makeTake } from '../src/silk/solve'
import { dress } from '../src/silk/surface'
import { sampleActor, train } from '../src/studio/cast'
import { readProject } from '../src/studio/project'
import { cameraTransform } from '../src/studio/rig'
import { cameraAt } from '../src/studio/tracks'

const p = readProject(JSON.parse(readFileSync('public/shots/arrival.json', 'utf8')))
const camera = railCamera(p)
const up = new Vector3(0, 1, 0)
function at(t: number) {
  const b = t < 15 ? perform(arrivalFrame(p, t) / p.fps) : exitRoute(t)
  const { x, y, z } = 'origin' in b ? b.origin : b
  const root = new Vector3(x, y, z)
  const turn = 'origin' in b ? 0 : b.turn
  const world = (v: Vector3) => v.clone().applyAxisAngle(up, turn).add(root)
  const pose = 'origin' in b ? b : drawing(b.key)
  const lens = t < 15 ? cameraAt(p.keys, arrivalFrame(p, t))! : camera(t)
  return {
    lens,
    root,
    head: world(pose.head),
    hip: world(pose.hip),
    arms: pose.arms.map((a) => [world(a.elbow), world(a.wrist)]),
    legs: pose.legs.map((l) => [world(l.knee), world(l.ankle), world(l.toe)]),
  }
}

test('directed disembark clears the metal sill and lands on the raised strip before the lower tile', () => {
  let f = -1,
    swatch = -1
  const play = platformShots(
    {
      n: 1,
      m: {
        stage: {
          tick: (frame: number) => (f = frame),
          reverseAngle() {},
          character: {
            matchSwatches(v: number) {
              swatch = v
            },
          },
        },
      },
      b: { aim() {} },
    } as unknown as Stage,
    p,
  )
  const marks: (Vector3[] | undefined)[] = []
  let crossed = 0,
    touched = 0
  for (let n = 0; n < 15 * 240; n++) {
    const sec = n / 240
    play(0, 0, sec)
    assert.equal(f, arrivalFrame(p, sec))
    if (sec < 14.457) assert.equal(swatch, 0)
    if (sec >= 14.983) assert.equal(swatch, 1)
    const car = sampleActor(train, f, p.fps, p.edits)
    const b = perform(f / p.fps)
    const w = at(sec)
    const checkDoor = (v: Vector3, r: number) => {
      if (Math.abs(v.z - 11.65) > r + 0.072) return
      assert.ok(Math.abs(v.x - doorX) + r < 0.747 * car.doors)
      assert.ok(v.y + r < -4.698 && v.y - r > -6.7325 + 0.028)
    }
    assert.ok(w.legs[0][0].distanceTo(w.legs[1][0]) > 0.14, 'knees crossed during the turn')
    checkDoor(w.head, 0.224)
    checkDoor(w.hip, 0.092)
    for (const [i, [knee, heel, toe]] of w.legs.entries()) {
      checkDoor(knee, 0.063)
      checkDoor(heel, 0.064)
      checkDoor(toe, 0.055)
      for (const v of w.arms[i]) checkDoor(v, 0.061)
      if (Math.abs(heel.z - 11.65) < 0.065) crossed |= 1 << i
      if (!b.legs[i].planted) {
        marks[i] = undefined
        continue
      }
      // station.js puts the train floor, tactile panel and tiles on three
      // distinct planes. The first pair of marks travel with the train.
      const surface = heel.z >= 11.685 ? 0 : heel.z > 10.9915 ? 1 : 2
      const floor = [-6.738, -6.749, -6.757][surface]
      touched |= 1 << surface
      assert.ok(Math.abs(heel.y - 0.064 - floor) < 1e-8)
      assert.ok(Math.abs(toe.y - 0.055 - floor) < 1e-8)
      if (surface === 0) {
        heel.x -= car.x
        toe.x -= car.x
      }
      const mark = (marks[i] ??= [heel, toe])
      assert.ok(heel.distanceTo(mark[0]) < 1e-8 && toe.distanceTo(mark[1]) < 1e-8)
    }
  }
  assert.equal(crossed, 3)
  assert.equal(touched, 7)
})

test('F900 carries joint and lens velocities, a fixed left shoe and opposite arm swing', () => {
  const sample = (sec: number) => {
    const b = at(sec)
    return [
      b.root,
      b.head,
      b.hip,
      ...b.arms.flat(),
      ...b.legs.flat(),
      new Vector3(...b.lens.position),
      new Vector3(...b.lens.target),
    ]
  }
  const h = 0.0001,
    a = sample(15 - h),
    b = sample(15),
    c = sample(15 + h)
  assert.ok(b[0].distanceTo(a[0]) / h > 1.5)
  for (const [i, v] of b.entries()) {
    const left = v.clone().sub(a[i]).divideScalar(h)
    const right = c[i].clone().sub(v).divideScalar(h)
    assert.ok(left.distanceTo(right) < 0.01, 'velocity jump at joint ' + i)
  }
  const mark = at(14.86).legs[0]
  for (let n = 0; n <= 0.32 * 480; n++) {
    const shoe = at(14.86 + n / 480).legs[0]
    for (const k of [1, 2]) assert.ok(mark[k].distanceTo(shoe[k]) < 1e-8)
  }
  for (const sec of [15.15, 15.58, 15.985, 16.37, 16.77, 17.177]) {
    const r = exitRoute(sec),
      { arms, legs } = drawing(r.key)
    const stride = legs[0].ankle.x - legs[1].ankle.x
    const swing = arms[0].wrist.x - arms[1].wrist.x
    assert.ok(stride * swing < -0.05, 'same-side swing at ' + sec)
  }
})

test('the dolly keeps the whole figure framed and clears the fleeing commuter behind the post', () => {
  const cam = new PerspectiveCamera()
  const near = new Vector3()
  for (let frame = 15 * 120; frame <= 18.5 * 120; frame++) {
    const t = frame / 120,
      b = at(t)
    cameraTransform(cam, b.lens, 16 / 9)
    const ray = new Line3(b.head, cam.position)
    for (const npc of evacuationAt(t)) {
      if (!npc.visible || npc.y > -4) continue
      const centre = new Vector3(npc.x, b.head.y, npc.z)
      const u = ray.closestPointToPointParameter(centre, true)
      ray.at(u, near)
      centre.y = Math.max(npc.y, Math.min(npc.y + 1.75, near.y))
      assert.ok(near.distanceTo(centre) > 0.224 * (2 - u), 'second wipe at ' + t)
    }
    const crown = b.head.clone().addScaledVector(up, 0.224)
    assert.ok(crown.project(cam).y < 0.956)
    for (const [, ankle, toe] of b.legs)
      for (const end of [ankle, toe]) assert.ok(end.addScaledVector(up, -0.064).project(cam).y > -0.95)
  }
})

test('the two real torn hems match the outgoing surface, release cleanly and replay after a seek', (t) => {
  const take = makeTake('hero', streetFabric, 2.4)
  const hero = performer('hero')
  const live = dress(hero, continueTrainSilk(take))
  const plain = dress(hero, take)
  t.after(() => {
    plain.dispose()
    live.dispose()
    hero.dispose()
  })
  const sample = (seconds: number, garment = live) => {
    garment.seek(seconds)
    return garment.group.children.map((o) => (o as Mesh).geometry.attributes.position)
  }
  const time = trainTime(15)
  const start = sample(0)
  const turn = exitRoute(15).turn
  for (const layer of [0, 1]) {
    const old = new Tail(layer)
    t.after(() => {
      old.mesh.geometry.dispose()
      old.mesh.material.dispose()
    })
    old.update(sampleCloth(time)[layer], time)
    // 128 x 24 and 92 x 30 share 35 exact UV landmarks including the cuts.
    for (let i = 0; i <= 4; i++)
      for (let j = 0; j <= 6; j++) {
        const a = new Vector3().fromBufferAttribute(
          old.mesh.geometry.attributes.position,
          i * 32 * 25 + j * 4,
        )
        const b = new Vector3()
          .fromBufferAttribute(start[layer], i * 23 * 31 + j * 5)
          .applyAxisAngle(up, turn)
        assert.ok(a.distanceTo(b) < 1e-6)
      }
  }
  const snapshot = (sec: number, garment = live) => sample(sec, garment).map((v) => v.array.slice())
  const kept = snapshot(0.271)
  for (const time of [0.834, 0.947, 2.301]) assert.deepEqual(snapshot(time), snapshot(time, plain))
  const cam = new PerspectiveCamera()
  const v = new Vector3()
  let previous: Float32Array | undefined
  const post = snapshot(1.913)
  // Follow the displayed vertices through the turn, including subframe
  // samples between the review frames. The post and its protruding sign
  // are separate volumes at this height.
  for (let f = 0; f <= 2.375 * 128; f++) {
    const sec = f / 128 + 15
    const route = exitRoute(sec)
    cameraTransform(cam, camera(sec), 16 / 9)
    const cloth = sample(f / 128)
    const next = new Float32Array(cloth[0].count * 3)
    for (const [layer, web] of cloth.entries()) {
      for (let j = 0; j < web.count; j++) {
        v.fromBufferAttribute(web, j).applyAxisAngle(up, route.turn)
        v.x += route.x
        v.y += route.y
        v.z += route.z
        const dx = Math.abs(v.x - 16)
        const postGap = Math.max(dx - 0.155, Math.abs(v.z - 9.15) - 0.187)
        const signGap = Math.max(dx - 0.184, Math.abs(v.y + 4.57) - 0.37, Math.abs(v.z - 9.36) - 0.018)
        if (Math.min(postGap, signGap) < 0.015) assert.fail('hem touches column at ' + sec)
        if (layer === 0) {
          v.toArray(next, j * 3)
          if (previous) {
            const k = j * 3
            const speed2 =
              (v.x - previous[k]) ** 2 + (v.y - previous[k + 1]) ** 2 + (v.z - previous[k + 2]) ** 2
            if (speed2 > (7.1 / 128) ** 2) assert.fail('hem pop at ' + sec)
          }
        }
        v.project(cam)
        if (Math.max(Math.abs(v.x), Math.abs(v.y)) > 0.951) assert.fail('tail clipped at ' + sec)
      }
    }
    previous = next
  }
  assert.deepEqual(snapshot(1.913), post)
  for (const time of [0.1, 0.812, 0, 1.02]) sample(time)
  assert.deepEqual(snapshot(0.271), kept)
})
