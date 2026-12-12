import assert from 'node:assert/strict'
import test from 'node:test'
import { Euler, Group, InstancedMesh, Mesh, Vector3, PerspectiveCamera } from 'three'
import { readFileSync } from 'node:fs'
import { drawing } from '../src/action/motion'
import { streetCamera } from '../src/action/street-camera'
import { readProject } from '../src/studio/project'
import { cameraTransform } from '../src/studio/rig'
import { performer } from '../src/battle/company'
import { hemContact, hemWater } from '../src/action/hem-water'
import { road, type Stage } from '../src/action/stage'
import { streetFabric, streetPosition } from '../src/action/street-motion'
import { carryIntoOrbit } from '../src/action/train-silk'
import { clothRate, makeTake } from '../src/silk/solve'
import { dress } from '../src/silk/surface'

const take = carryIntoOrbit(makeTake('hero', streetFabric, 39.5))

test('rain follows the rendered hem as it rolls across three wet patches of asphalt', (t) => {
  const hero = performer('hero')
  const scarf = dress(hero, take)
  t.after(() => {
    scarf.dispose()
    hero.dispose()
  })
  const mesh = scarf.group.children[1] as Mesh
  const { position, uv } = mesh.geometry.attributes
  const edges = new Set<number>()
  const tip = (sec: number, vertex: number) => {
    const { x, y, z, turn, roll } = streetPosition(sec)
    scarf.seek(sec - 15)
    hero.body.position.set(x, y, z)
    hero.body.rotation.set(0, turn, roll, 'YXZ')
    return mesh.localToWorld(new Vector3().fromBufferAttribute(position, vertex))
  }
  const starts: number[] = []
  let last = -Infinity
  for (let tick = 38 * clothRate; tick <= 47 * clothRate; tick++) {
    const sec = tick / clothRate
    const hit = hemContact(take, sec)
    if (!hit) continue
    edges.add(hit.vertex)
    const u = uv.getX(hit.vertex),
      v = uv.getY(hit.vertex)
    assert.ok(u >= 0.75 && (u === 1 || v === 0 || v === 1))
    const p = tip(sec, hit.vertex)
    assert.ok(p.distanceTo(hit.point) < 0.00001)
    assert.ok(p.z < 13.6 && p.y >= road + 0.01299 && p.y <= road + 0.01901)
    const incoming = p.sub(tip(sec - 4 / clothRate, hit.vertex)).multiplyScalar(clothRate / 4)
    assert.ok(incoming.distanceTo(hit.velocity) < 0.0001)
    assert.ok(incoming.length() >= 2 && hit.speed > 1.47)
    if (tick > last + 1) starts.push(sec * 60)
    last = tick
  }
  assert.ok(edges.size >= 6)
  assert.deepEqual(starts, [2402, 2502.5, 2768])
  // Lift the whole hem off the road without changing the director clock.
  const clear = {
    ...take,
    read(time: number) {
      const sheets = take.read(time).map((sheet) => sheet.slice())
      for (let i = 1; i < sheets[1].length; i += 3) sheets[1][i] += 0.08
      return sheets
    },
  }
  for (const f of starts) assert.equal(hemContact(clear, f / 60), undefined)
})

test('drops travel with the incoming cloth and all shutter samples replay out of order', (t) => {
  const temp = new Group()
  const show = hemWater({ temp, ends: t.after.bind(t) } as unknown as Stage, take)
  const mesh = temp.children[0] as InstancedMesh
  const sample = (sec: number) => {
    show(sec)
    assert.ok(mesh.visible && mesh.count > 0 && mesh.count <= mesh.instanceMatrix.count)
    return [
      mesh.instanceMatrix.array.slice(0, 16 * mesh.count),
      mesh.instanceColor!.array.slice(0, 3 * mesh.count),
      mesh.boundingSphere!.center.toArray(),
    ]
  }
  const frames = [2774, 2408, 2503, 2411, 2506, 2770, 2778]
  const before = frames.map((f) => sample((f + 0.173) / 60))
  for (const f of [2314, 2401.5, 2502, 2576, 2767.5, 2799, 3114]) {
    show(f / 60)
    assert.equal(mesh.count, 0)
    assert.equal(mesh.visible, false)
  }
  for (const i of [3, 5, 6, 0, 1, 2, 4]) assert.deepEqual(sample((frames[i] + 0.173) / 60), before[i])
  for (const f of [2402, 2502.5, 2768]) {
    const { point, velocity } = hemContact(take, f / 60)!
    sample(f / 60 + 0.006)
    const centre = new Vector3()
    for (let i = 0; i < mesh.count; i++) {
      const p = new Vector3().fromArray(mesh.instanceMatrix.array, 16 * i + 12)
      assert.ok(p.y >= road && p.distanceTo(point) < 0.04)
      centre.add(p)
    }
    centre.divideScalar(mesh.count).sub(point)
    assert.ok(centre.x * velocity.x + centre.z * velocity.z > 0)
  }
})

test('three reversals carry the cloth past the shoulder without hiding the face or snapping edge-on', () => {
  const follow = streetCamera(readProject(JSON.parse(readFileSync('public/shots/arrival.json', 'utf8'))))
  const camera = new PerspectiveCamera()
  const original = take.read(2276 / 60 - 15).map((s) => s.slice())
  const q = new Vector3()
  for (const [first, last] of [
    [2175, 2210],
    [2260, 2300],
    [2350, 2387],
  ]) {
    for (let n = first * 2; n <= last * 2; n++) {
      const t = n / 120,
        p = streetPosition(t)
      cameraTransform(camera, follow(t), 16 / 9)
      const g = new Euler(0, p.turn, p.roll, 'YXZ'),
        root = new Vector3(p.x, p.y, p.z)
      const world = (v: Vector3) => v.applyEuler(g).add(root)
      const head = world(drawing(p.key).head.clone())
      const d = -head.clone().applyMatrix4(camera.matrixWorldInverse).z
      const scale = (540 * camera.projectionMatrix.elements[5]) / d
      const unit = new Vector3(960 / scale, 540 / scale, 0)
      const centre = head.project(camera).multiply(unit)
      let width = 0
      for (const cloth of take.read(t - 15)) {
        const start = world(q.fromArray(cloth, 6)).project(camera).multiply(unit).x
        for (let i = 78; i < cloth.length; i += 3) {
          world(q.fromArray(cloth, i))
          const depth = -q.clone().applyMatrix4(camera.matrixWorldInverse).z
          q.project(camera).multiply(unit)
          if (depth < d - 0.034)
            assert.ok(q.distanceTo(centre) > 0.208, 'cloth in front of face at F' + n / 2)
          width = Math.max(width, Math.abs(q.x - start))
        }
      }
      assert.ok(width > 0.49, 'both streamers edge-on at F' + n / 2 + ' · ' + width)
    }
  }
  assert.deepEqual(take.read(2276 / 60 - 15), original)
})
