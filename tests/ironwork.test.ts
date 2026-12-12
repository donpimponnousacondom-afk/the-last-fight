import { decks, deckFlex, echoParry } from '../src/battle/landings'
import { clothReading } from '../src/action/cloth-check'
import { frontage } from './frontage'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Vector3 } from 'three'
import { windowCape, climbSilk } from '../src/action/window-silk'
import { dress } from '../src/silk/surface'
import { clothRate, makeTake } from '../src/silk/solve'
import { performer } from '../src/battle/company'
import { highBlue } from '../src/action/intercepts'
import { streetPosition, rushBeat } from '../src/action/street-motion'
import { landingHulls } from './landing-hulls'
import { tornWeave, cuts } from '../src/silk/fray'
import { supportLoad } from '../src/action/support-load'

test('whole rendered cloth surfaces clear the storefront, stairs, grating and broken studs at 120 Hz', (t) => {
  const { iron, facade } = frontage()
  const set = landingHulls()
  t.after(() => {
    set.dispose()
    facade.dispose()
  })
  assert.ok(iron.triangles > 18000)
  // Witness point from the lower fold of the cape at F3137. This
  // would fail with the original field or if the rail were simply hidden.
  assert.ok(iron.steel(-3.032, 10.62) > 4.739)
  const p = new Vector3()
  const bay = decks[3],
    right = bay.x + bay.w / 2
  let hangingFrames = 0,
    deepest = 0,
    returned = false
  const corner = new Vector3()
  for (const role of ['blue', 'hero'] as const) {
    const blue = role === 'blue',
      start = blue ? 50 : 15,
      fighter = performer(role)
    const take = makeTake(role, blue ? windowCape(iron) : climbSilk(iron), 54.5 - start)
    const silk = dress(fighter, take)
    t.after(() => {
      silk.dispose()
      fighter.dispose()
    })
    const witness = blue ? 3137 : 2968
    const saved = () => {
      silk.seek((blue ? rushBeat(witness / 60) : witness / 60) - start)
      return (silk.group.children as Mesh[]).map((m) =>
        m.geometry.getAttribute('position').array.slice(),
      )
    }
    const before = saved()
    let nearest = 100,
      samples = 0,
      contacts = 0
    for (let n = ((blue ? 50 : 46.92) * 120) | 0; n <= 54.5 * 120; n++) {
      const time = n / 120
      const clothTime = blue ? rushBeat(time) : time
      const { x, y, z, turn, roll } = blue ? highBlue(clothTime) : streetPosition(time)
      const frame = silk.seek(clothTime - start)
      fighter.body.position.set(x, y, z)
      fighter.body.rotation.set(0, turn ?? Math.PI, roll ?? 0, 'YXZ')
      fighter.body.updateMatrixWorld(true)
      const leaves = set.pose(time)
      for (const node of silk.group.children as Mesh[]) {
        const a = node.geometry.attributes.position
        for (let i = 0; i < a.count; i++) {
          p.fromBufferAttribute(a, i)
          // Check the final subdivided surface where the scarf falls
          // across the planted knee and elbow, after all collision passes.
          if (!blue && time >= 52.54 && time <= 53.108 && node.geometry.attributes.uv.getX(i) > 0.14) {
            assert.ok(frame.limbDepth)
            const pose = frame.drawing!
            const leg = pose.legs[1],
              arm = pose.arms[0]
            for (const [a, b] of [
              [leg.knee, leg.ankle],
              [leg.socket, leg.knee],
              [arm.elbow, arm.wrist],
            ]) {
              const x = b.x - a.x,
                y = b.y - a.y
              const u = Math.max(
                0,
                Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y + 1e-12)),
              )
              if ((p.x - a.x - u * x) ** 2 + (p.y - a.y - u * y) ** 2 > 0.058 ** 2) continue
              assert.ok(
                p.z < a.z + u * (b.z - a.z) - 0.037,
                'cloth comes through an ink stroke at F' + n / 2,
              )
              contacts++
            }
          }
          p.applyMatrix4(node.matrixWorld)
          // The lower point of the torn cape must be able to drop below
          // the upper deck while the opposite corner hangs from a rail.
          // An infinite floor would pass every penetration check above.
          if (blue && n >= 3103 * 2 && n <= 3198 * 2) {
            const h = p.y - bay.y - deckFlex(clothTime, 3)
            if (p.x <= right + 0.028) assert.ok(h > 0.02, 'piping crossed the grating at F' + n / 2)
            const uv = node.geometry.attributes.uv
            if (uv.getX(i) === 1 && uv.getY(i) === 0) {
              if (n > 3103 * 2) assert.ok(p.distanceTo(corner) < 0.119, 'free tip snapped at F' + n / 2)
              corner.copy(p)
              if (n >= 3140 * 2 && n <= 3186 * 2) {
                if (h < -0.15) {
                  hangingFrames++
                  deepest = Math.min(deepest, h)
                }
                if (deepest < -0.3 && h > 0) returned = true
              }
            }
          }
          const gap = p.z - iron.steel(p.x, p.y)
          if (!(gap > 0.064))
            assert.fail(role + ' inside facade at F' + n / 2 + ' · node ' + i + ' · gap ' + gap)
          nearest = Math.min(nearest, gap)
          for (const leaf of leaves) {
            if (!leaf.bounds.containsPoint(p)) continue
            if (leaf.beams.some((b) => b.world.containsPoint(p)))
              assert.fail(role + ' inside ' + leaf.mesh.name + ' at F' + n / 2 + ' · node ' + i)
          }
          samples++
        }
      }
    }
    assert.ok(samples > 3e6)
    if (blue) {
      assert.ok(nearest < 0.09, 'cape never approached the rails')
      assert.ok(
        hangingFrames >= 20 && returned,
        'loose corner never dipped below and curled back over the lip',
      )
    } else assert.ok(contacts > 1000, 'no visible knee or forearm crossings sampled')
    assert.deepEqual(saved(), before, 'history changed the torn cloth on a reverse seek')
  }
})

test('one passing cape thread catches the bent return, holds through the counter and whips free', (t) => {
  const { iron, facade } = frontage()
  const x = -3.13,
    y = 10.639
  const steel = iron.steel(x, y)
  assert.ok(steel > 4.739, 'the tested return is absent from the damaged frontage')
  const hook = new Vector3(x, y, steel + 0.085)
  const cape = windowCape(iron)
  // Remove only the steel witness. Leave the same padded depth field
  // under the moving cloth so a change in collision response cannot pass
  // for the effect of the hook.
  const bare = windowCape({ ...iron, steel: () => 0 })
  const take = makeTake('blue', cape, 4.5),
    free = makeTake('blue', bare, 4.5)
  const actor = performer('blue'),
    silk = dress(actor, take)
  t.after(() => {
    silk.dispose()
    actor.dispose()
    facade.dispose()
  })
  const { columns, rows } = take.patterns[0]
  const setFrame = (time: number) => {
    const a = highBlue(time)
    actor.body.position.set(a.x, a.y, a.z)
    actor.body.rotation.set(0, Math.PI, a.roll ?? 0, 'YXZ')
    actor.body.updateMatrixWorld(true)
  }
  const point = (sheet: Float32Array, k: number) =>
    new Vector3().fromArray(sheet, k * 3).applyMatrix4(actor.body.matrixWorld)
  // Pick a single outside thread after the catch. Do not select a new
  // nearest point each frame, which could mistake sliding for a pin.
  const held = rushBeat(52.613)
  setFrame(held)
  const start = actor.body.position.clone()
  const saved = take.read(held - 50)[0].slice()
  const candidates = Array.from({ length: rows }, (_, i) => (i + 1) * (columns + 1) + columns)
  const node = candidates.reduce((a, b) =>
    point(saved, a).distanceToSquared(hook) < point(saved, b).distanceToSquared(hook) ? a : b,
  )
  assert.ok(node > (columns + 1) * rows * 0.63)
  // The unrestrained edge really enters the catch radius on this solver
  // tick. The two takes are identical on the previous tick.
  // This is the first time the free edge crosses the steel, not the
  // earliest time at which the tip is allowed to catch. Pose changes
  // can shift this tick, but must never pin the edge from a distance.
  let first = Infinity
  for (let tick = Math.ceil(echoParry * clothRate); tick <= (echoParry + 0.1) * clothRate; tick++) {
    const sec = tick / clothRate
    setFrame(sec)
    const projection = cape(sec - 50).snag
    if (projection?.open && point(free.read(sec - 50)[0], node).distanceTo(hook) < projection.radius) {
      first = sec
      break
    }
  }
  assert.ok(Number.isFinite(first), 'the free edge missed its catch window')
  const before = first - 1 / clothRate
  const snag = cape(first - 50).snag
  assert.ok(snag?.open)
  assert.equal(bare(first - 50).snag, undefined)
  assert.deepEqual(take.read(before - 50), free.read(before - 50))
  setFrame(before)
  assert.ok(point(free.read(before - 50)[0], node).distanceTo(hook) > snag.radius)
  setFrame(first)
  assert.ok(point(free.read(first - 50)[0], node).distanceTo(hook) < snag.radius)
  assert.ok(point(take.read(first - 50)[0], node).distanceTo(hook) < 0.016)
  // Inspect the visible subdivided piping, excluding the cape's interior.
  const sheet = silk.group.children[0] as Mesh
  const { position, uv } = sheet.geometry.attributes
  const outside = Array.from({ length: uv.count }, (_, i) => i).filter((i) => uv.getY(i) === 1)
  const p = new Vector3()
  function pipingGap() {
    let nearest = Infinity
    for (const j of outside) {
      p.fromBufferAttribute(position, j).applyMatrix4(sheet.matrixWorld)
      nearest = Math.min(nearest, p.distanceToSquared(hook))
    }
    return Math.sqrt(nearest)
  }
  let last: Vector3 | undefined,
    travel = 0,
    loose = 0
  for (let n = Math.ceil(52.613 * 120); n <= 53.4 * 120; n++) {
    const sec = n / 120,
      time = rushBeat(sec),
      s = time - 50
    silk.seek(s)
    setFrame(time)
    const thread = point(take.read(s)[0], node)
    const gap = thread.distanceTo(hook)
    if (last) assert.ok(last.distanceTo(thread) < 0.14, 'thread popped on release at ' + sec)
    last = thread
    assert.equal(bare(s).snag, undefined)
    if (sec <= 53.21) {
      assert.ok(gap < 0.012, 'a held thread slipped at ' + sec)
      travel = Math.max(travel, actor.body.position.distanceTo(start))
      loose = Math.max(loose, point(free.read(s)[0], node).distanceTo(hook))
      assert.ok(pipingGap() < 0.022, 'visible piping missed the return at ' + sec)
    }
    if (n === 53.25 * 120) assert.ok(gap > 0.035 && gap < 0.095, 'no progressive release')
    if (n === 53.3 * 120) assert.ok(gap > 0.37 && gap < 0.68, 'the edge did not follow the launch')
  }
  assert.ok(travel > 0.49, 'the body stopped moving at the catch')
  assert.ok(loose > 0.5, 'the same edge stayed pinned without the rail')
  assert.ok(
    last && last.distanceTo(hook) > 1.65 && pipingGap() > 1.3,
    'cape still attached after launch',
  )
  assert.deepEqual(take.read(held - 50)[0], saved, 'seeking back lost the captured edge')
})

test('the woven sheet opens four separate seams and the piping re-joins exactly on a reverse seek', () => {
  const rows = 84,
    width = 64,
    pitch = width + cuts + 1
  const cloth = tornWeave(rows, width)
  const rest = new Float32Array(pitch * (rows + 1) * 3)
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j < pitch; j++) {
      const k = i * pitch + j
      rest[k * 3] = -i / rows
      rest[k * 3 + 1] = 1 + cloth.v(k, j, i / rows)
    }
  const openings = (wear: number, time = 1) => {
    const sheet = rest.slice()
    cloth.separate(sheet, wear, time, 0, 0)
    const gaps: number[] = []
    for (let j = 0; j < pitch; j++) {
      if (!cloth.seam(j)) continue
      const a = 3 * (rows * pitch + j)
      gaps.push(new Vector3().fromArray(sheet, a).distanceTo(new Vector3().fromArray(sheet, a + 3)))
      assert.equal(sheet[j * 3 + 1], sheet[j * 3 + 4])
    }
    return gaps
  }
  const closed = [0, 0, 0, 0]
  assert.deepEqual(openings(0), closed)
  assert.equal(openings(0.281).filter((d) => d > 0).length, 1)
  assert.equal(openings(0.62).filter((d) => d > 0).length, 3)
  assert.ok(openings(1).every((d) => d > 0.041))
  assert.notDeepEqual(openings(1), openings(1, 1.05))
  assert.deepEqual(openings(0), closed)
  assert.ok(cloth.edge.array.every((v) => v === 0))
})

test('cloth reacts to the change in velocity, in the local frame of the body', () => {
  const line = (t: number) => ({ x: 2 + 4 * t, y: 1, z: 7 })
  const step = (t: number) => ({ x: 2 + 4 * Math.min(t, 0), y: 1 + 9 * t * t, z: 7 })
  const straight = supportLoad(0, line(0), 0, line)
  assert.ok(straight.every((u) => Math.abs(u) < 1e-8))
  const forward = supportLoad(0, step(0), 0, step)
  const backward = supportLoad(0, step(0), Math.PI, step)
  assert.ok(forward[0] < -50 && forward[1] > 15)
  assert.ok(Math.abs(forward[0] + backward[0]) < 1e-8)
  assert.equal(forward[1], backward[1])
})

test('the inspector measures the finished cloth against the bent rail and the moving east lip', (t) => {
  const { iron, facade } = frontage()
  const hero = performer('hero'),
    blue = performer('blue')
  const scarf = dress(hero, makeTake('hero', climbSilk(iron), 39.5))
  const cape = dress(blue, makeTake('blue', windowCape(iron), 4.5))
  t.after(() => {
    scarf.dispose()
    cape.dispose()
    hero.dispose()
    blue.dispose()
    facade.dispose()
  })
  const pose = (n: number) => {
    const sec = n / 60,
      time = rushBeat(sec),
      a = highBlue(time),
      p = streetPosition(sec)
    blue.body.position.set(a.x, a.y, a.z)
    blue.body.rotation.set(0, Math.PI, a.roll ?? 0, 'YXZ')
    hero.body.position.set(p.x, p.y, p.z)
    hero.body.rotation.set(0, p.turn, p.roll, 'YXZ')
    cape.seek(time - 50)
    scarf.seek(sec - 15)
    return clothReading(sec, iron, scarf.group, cape.group)!
  }
  const seen = pose(3167)
  assert.ok(seen && seen.hook && seen.hook.gap < 0.022)
  assert.ok(seen.tip[1] - seen.lipHeight < -0.18)
  assert.ok(Math.abs(seen.lipHeight - decks[3].y - deckFlex(rushBeat(3167 / 60), 3)) < 1e-8)
  for (const point of [seen.cape, seen.scarf]) {
    const [x, y, z] = point.point
    assert.equal(point.gap, z - iron.depth(x, y))
    assert.ok(point.steelGap !== undefined && point.steelGap >= point.gap)
    assert.ok(point.gap > 0.064)
  }
  // At F3156 the scarf fits entirely between the projected bars. The
  // continuous collision surface must still report both cloth gaps,
  // the snag and the hanging corner throughout the whole passage.
  assert.equal(pose(3156).scarf.steelGap, undefined)
  for (let n = 3075; n <= 3211; n++) {
    const data = pose(n)
    assert.ok(data && data.hook, 'Lost cloth readings at F' + n)
    for (const point of [data.scarf, data.cape]) {
      const [x, y, z] = point.point
      assert.equal(point.gap, z - iron.depth(x, y))
      assert.ok(point.gap > 0.064 && Number.isFinite(point.gap), 'Rail clearance at F' + n)
      if (point.steelGap !== undefined) assert.ok(point.gap <= point.steelGap)
    }
  }
  assert.ok(pose(3199).hook!.gap > 0.25)
  const lifted = pose(3137)
  assert.ok(lifted.tip[1] - lifted.lipHeight > 0.18)
  assert.deepEqual(pose(3167), seen)
  blue.body.visible = false
  assert.equal(clothReading(3167 / 60, iron, scarf.group, cape.group), undefined)
  assert.equal(clothReading(0, iron, scarf.group, cape.group), undefined)
})
