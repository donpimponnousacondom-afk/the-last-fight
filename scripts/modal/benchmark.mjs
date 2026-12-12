import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { encodeScene, makeIvf } from './video.mjs'

const average = (values) => values.reduce((sum, n) => sum + n, 0) / values.length
const percentile = (v, q) => [...v].sort((a, b) => a - b)[Math.ceil(q * v.length) - 1]
function stats(times) {
  return { ms: average(times), median: percentile(times, 0.5), p95: percentile(times, 0.95), times }
}

// Benchmarks use the same timeline on each worker. Read one pixel from the
// default framebuffer so a queued WebGL command is never counted as a render.
async function synchronized({ count, quality, size }) {
  const api = window.lastFight
  const gl = document.querySelector('#live').getContext('webgl2')
  const pixel = new Uint8Array(4)
  const rows = []
  for (const [view, start] of [
    ['block', 36],
    ['street', 150],
    ['subway', 240],
  ]) {
    api.view(view)
    const times = []
    for (let i = -3; i < count; i++) {
      const before = performance.now()
      api.seek(start + i)
      const canvas = api.surface(size, false, quality)
      gl.readPixels(
        (canvas.width / 2) | 0,
        (canvas.height / 2) | 0,
        1,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixel,
      )
      if (i >= 0) times.push(performance.now() - before)
      if (pixel[3] !== 255 || gl.getError() !== 0) throw Error('Missing opaque frame in ' + view)
    }
    rows.push({ view, start, times })
  }
  return rows
}

async function stills(page, dir, { size, quality, mime, count }) {
  const times = [],
    hashes = []
  const type = mime === 'image/png' ? 'png' : 'jpg'
  let bytes = 0
  await page.evaluate(() => lastFight.view('block'))
  for (let i = -1; i < count; i++) {
    const t = performance.now()
    const base64 = await page.evaluate(
      ({ size, quality, mime, i }) => {
        lastFight.seek(48 + i)
        return lastFight.surface(size, false, quality).toDataURL(mime, 0.94).split(',')[1]
      },
      { size, quality, mime, i },
    )
    const data = Buffer.from(base64, 'base64')
    if (i < 0) continue
    times.push(performance.now() - t)
    hashes.push(createHash('sha256').update(data).digest('hex'))
    bytes += data.length
    if (!i) await writeFile(path.join(dir, 'sample-' + size + '.' + type), data)
  }
  if (new Set(hashes).size !== count) throw Error('Duplicate still frames')
  const repeated = await page.evaluate(
    ({ size, quality, mime }) => {
      lastFight.seek(48)
      return lastFight.surface(size, false, quality).toDataURL(mime, 0.94).split(',')[1]
    },
    { size, quality, mime },
  )
  const matches =
    createHash('sha256').update(Buffer.from(repeated, 'base64')).digest('hex') === hashes[0]
  return { ...stats(times), matches, hashes, meanBytes: bytes / count }
}

export async function video(page, dir, opts, filename) {
  const t = performance.now()
  const encoded = await page.evaluate(encodeScene, opts)
  const { payload, ...meta } = encoded
  const out = encoded.codec.startsWith('avc1')
    ? Buffer.from(encoded.payload, 'base64')
    : makeIvf(encoded)
  await writeFile(path.join(dir, filename), out)
  return {
    ...meta,
    sizeBytes: out.length,
    ms: encoded.pipelineMs / encoded.count,
    includingWriteMs: (performance.now() - t) / encoded.count,
  }
}
export async function benchmark(page, job, dir) {
  const measurements = {}
  for (const [name, size, quality, mime] of [
    ['debug', 1280, 'balanced', 'image/jpeg'],
    ['full', 1920, 'cinema', 'image/png'],
  ]) {
    const rows = await page.evaluate(synchronized, { count: Math.ceil(job.samples / 3), quality, size })
    const all = stats(rows.flatMap((r) => r.times))
    const still = await stills(page, dir, { size, quality, mime, count: name === 'debug' ? 8 : 4 })
    measurements[name] = { size, quality, views: rows, ...all, still }
    console.log(
      name,
      all.ms.toFixed(2) + ' ms/frame,',
      mime,
      still.ms.toFixed(2) + ' ms, repeated',
      still.matches,
    )
  }
  for (const [key, codec, bitrate] of [
    ['vp9', 'vp09.00.40.08', 32000000],
    ['avc', 'avc1.640028', 40000000],
  ]) {
    try {
      const meta = await video(
        page,
        dir,
        { view: 'block', from: 48, count: job.samples, size: 1920, codec, bitrate },
        key + (key === 'avc' ? '.h264' : '.ivf'),
      )
      measurements[key] = meta
      console.log(key, meta.ms.toFixed(2) + ' ms/frame', meta.sizeBytes, 'bytes')
    } catch (error) {
      measurements[key] = { error: String(error).slice(0, 350) }
      console.log(key, measurements[key].error)
    }
  }
  return measurements
}

// Use the authored fight, including procedural damage, capes and the final
// lighting pass. No movie or frame files are produced. Each draw ends in a
// blocking pixel read, keeping WebGL submission time out of the comparison.
export async function fightBenchmark(page, samples) {
  const tests = [
    ['Express service', 2517, 2608],
    ['The crossing', 3821, 3906],
    ['Domain expansion', 3928, 4068],
    ['Six tails', 5586, 5712],
    ['The city comes off', 6000, 6160],
  ]
  const results = []
  for (const [name, first, last] of tests) {
    const row = await page.evaluate(
      ({ name, first, last, samples }) => {
        const api = window.lastFight
        const gl = document.querySelector('#live').getContext('webgl2')
        const pixel = new Uint8Array(4)
        const frames = Array.from({ length: samples }, (_, i) =>
          Math.round(first + ((last - first) * i) / (samples - 1)),
        )
        function draw(frame, angle) {
          const t = performance.now()
          api.seek(frame)
          const canvas = api.surface(1920, false, 'cinema', angle)
          gl.readPixels(960, 540, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
          const elapsed = performance.now() - t
          if (
            canvas.width !== 1920 ||
            canvas.height !== 1080 ||
            gl.isContextLost() ||
            gl.getError() !== gl.NO_ERROR ||
            pixel[3] !== 255
          )
            throw Error('Missing 1080p surface at ' + frame)
          const state = api.state()
          if (state.subject !== name || state.frame !== frame || state.length !== 7080)
            throw Error('Unexpected mark at ' + frame)
          return { elapsed, shot: JSON.stringify(state.camera) }
        }
        const entry = draw(first - 2, 0).elapsed
        draw(first - 1, 0)
        const still = frames.map((n) => draw(n, 0))
        draw(first - 1, 180)
        const shutter = frames.map((n) => draw(n, 180))
        if (shutter.some((r, i) => r.shot !== still[i].shot))
          throw Error('The shutter moved the camera at ' + name)
        return {
          entry,
          frames,
          normal: still.map((m) => m.elapsed),
          shutter: shutter.map((m) => m.elapsed),
        }
      },
      { name, first, last, samples },
    )
    const measurement = {
      name,
      entry: row.entry,
      frames: row.frames,
      normal: stats(row.normal),
      shutter: stats(row.shutter),
    }
    console.log(
      name,
      measurement.normal.median.toFixed(1) + ' ms, shutter 180°',
      measurement.shutter.median.toFixed(1) + ' ms',
    )
    results.push(measurement)
  }
  return {
    shots: results,
    normal: stats(results.flatMap((r) => r.normal.times)),
    shutter: stats(results.flatMap((r) => r.shutter.times)),
  }
}
