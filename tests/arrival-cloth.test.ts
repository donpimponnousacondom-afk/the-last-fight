import assert from 'node:assert/strict'
import test from 'node:test'
import { Tail } from '../src/arrival/fabric'
import { blocking, doorX, frameRate, service } from '../src/arrival/performance'
import { clothHz, sampleCloth, sampleTwist } from '../src/arrival/scarf'
import { sampleTrain } from '../src/diorama/paths.js'

test('both tails keep rolling through the pause with a pinned knot and a free edge', () => {
  for (const layer of [0, 1]) {
    let high = -Infinity,
      low = Infinity
    let previous = sampleTwist(9.6, layer)
    for (let frame = 9.6 * clothHz + 1; frame < 11.4 * clothHz; frame++) {
      const roll = sampleTwist(frame / clothHz, layer)
      assert.equal(roll[0], 0)
      low = Math.min(low, roll.at(-1)!)
      high = Math.max(high, roll.at(-1)!)
      for (let i = 1; i < roll.length; i++) {
        assert.ok(Math.abs(roll[i] - roll[i - 1]) < 0.3, 'crease between neighbouring links')
        assert.ok(Math.abs(roll[i] - previous[i]) * clothHz < 7, 'sudden jump in roll')
      }
      previous = roll
    }
    assert.ok(high - low > 0.75, 'the free end froze while the actor held still')
  }
})

test('reverse and fractional shutter seeks reproduce the torn edges and their shading exactly', (t) => {
  for (const layer of [0, 1]) {
    const tail = new Tail(layer)
    const { geometry, material } = tail.mesh
    t.after(() => {
      geometry.dispose()
      material.dispose()
    })
    const seek = (time: number) => tail.update(sampleCloth(time)[layer], time)
    const time = 10 + 37.25 / frameRate
    seek(time)
    const roll = sampleTwist(time, layer).slice()
    const positions = geometry.attributes.position.array.slice()
    const normals = geometry.attributes.normal.array.slice()
    assert.ok(positions.every(Number.isFinite) && normals.every(Number.isFinite))
    for (const other of [17.33, 7.0825, 14.27, 0, time]) seek(other)
    assert.deepEqual(sampleTwist(time, layer), roll)
    assert.deepEqual(geometry.attributes.position.array, positions)
    assert.deepEqual(geometry.attributes.normal.array, normals)
  }
})

test('the turned edges of the fabric clear both open door jambs', (t) => {
  for (const layer of [0, 1]) {
    const tail = new Tail(layer)
    const { geometry, material } = tail.mesh
    t.after(() => {
      geometry.dispose()
      material.dispose()
    })
    const positions = geometry.attributes.position.array
    let clear = Infinity
    for (let frame = Math.round(7.05 * clothHz); frame < 9.6 * clothHz; frame++) {
      const time = frame / clothHz
      tail.update(sampleCloth(time)[layer], time)
      const { x, z } = blocking(time)
      const halfGap = 0.747 * sampleTrain(time * service.speed + service.phase).doors
      for (let i = 0; i < positions.length; i += 3) {
        if (Math.abs(z + positions[i + 2] - 11.65) < 0.12) {
          clear = Math.min(clear, halfGap - Math.abs(x + positions[i] - doorX))
        }
      }
    }
    assert.ok(Number.isFinite(clear) && clear > 0.01, 'hem touched the doorway')
  }
})

test('both surfaces clear the departing train and turn smoothly at 1.2× playback', (t) => {
  for (const layer of [0, 1]) {
    const tail = new Tail(layer)
    const { geometry, material } = tail.mesh
    t.after(() => {
      geometry.dispose()
      material.dispose()
    })
    const positions = geometry.attributes.position.array
    const previous = positions.slice()
    // Include the gust, the tight curl during the pivot and three walking steps.
    const rate = 1.2
    const start = Math.round((11 * frameRate) / rate)
    for (let frame = start; frame < (16 * frameRate) / rate; frame++) {
      const time = (frame * rate) / frameRate
      tail.update(sampleCloth(time)[layer], time)
      const z = blocking(time).z
      let peak = 0,
        highestZ = -Infinity,
        lowestY = Infinity
      for (let i = 0; i < positions.length; i += 3) {
        highestZ = Math.max(highestZ, z + positions[i + 2])
        lowestY = Math.min(lowestY, positions[i + 1])
        const dx = positions[i] - previous[i]
        const dy = positions[i + 1] - previous[i + 1]
        const dz = positions[i + 2] - previous[i + 2]
        peak = Math.max(peak, dx * dx + dy * dy + dz * dz)
      }
      assert.ok(highestZ < 11.61 && lowestY > 0, 'surface contact at ' + frame)
      if (frame > start) assert.ok(Math.sqrt(peak) * frameRate < 6.5, 'unstable edge at ' + frame)
      previous.set(positions)
    }
  }
})
