import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { launch, openSet } from '../browser.mjs'
import { benchmark, fightBenchmark } from './benchmark.mjs'

const job = JSON.parse(await readFile(process.argv[2], 'utf8'))
const dir = path.dirname(process.argv[2])
const start = performance.now()
const browser = await launch()
const launchMs = performance.now() - start
const errors = []
async function device(page) {
  return page.evaluate(async () => {
    const gl = (document.querySelector('#live,#figure') || document.createElement('canvas')).getContext(
      'webgl2',
    )
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer = gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
    if (!/nvidia/i.test(renderer) || /swiftshader|llvmpipe|software/i.test(renderer))
      throw Error('Missing NVIDIA WebGL 2 renderer')
    const hdr = !!gl.getExtension('EXT_color_buffer_float')
    const samples = [...gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)]
    const codecs = {}
    for (const codec of ['vp8', 'vp09.00.40.08', 'avc1.640028', 'av01.0.08M.08']) {
      const config = {
        codec,
        width: 1920,
        height: 1080,
        bitrate: 24_000_000,
        framerate: 24,
        latencyMode: 'realtime',
      }
      codecs[codec] = []
      for (const hardwareAcceleration of ['no-preference', 'prefer-hardware']) {
        if (
          window.VideoEncoder &&
          (await VideoEncoder.isConfigSupported({ ...config, hardwareAcceleration })).supported
        )
          codecs[codec].push(hardwareAcceleration)
      }
    }
    return { renderer, hdr, samples, codecs }
  })
}
async function main() {
  if (job.mode === 'catalog' || job.mode === 'desktop') {
    const { desktop } = await import('./desktop.mjs')
    const result = await desktop({ job, browser, dir, errors, device, launchMs })
    await writeFile(path.join(dir, 'result.json'), JSON.stringify(result))
    return
  }
  if (job.mode === 'review') {
    const { review } = await import('./review.mjs')
    const result = await review({ job, browser, dir, errors, device, launchMs })
    await writeFile(path.join(dir, 'result.json'), JSON.stringify(result))
    return
  }
  const battle = job.mode === 'fight-bench'
  const route = (battle ? 'fight/index.html' : '') + '?frame=0&render=offline&ratio=16:9'
  const page = await openSet(browser, route, {
    width: battle ? 1920 : 1280,
    height: battle ? 1080 : 720,
    errors,
  })
  const sceneMs = performance.now() - start - launchMs
  if (errors.length) throw Error(errors.join('\n'))
  const info = await device(page)
  if (!info.hdr || !info.samples.length) throw Error('Full quality HDR and MSAA required')
  const result = { launchMs, sceneMs, info, chromium: browser.version() }
  if (battle) {
    result.bench = await fightBenchmark(page, job.samples)
    if (errors.length) throw Error(errors.join('\n'))
    await writeFile(path.join(dir, 'result.json'), JSON.stringify(result))
    return
  }
  const t = performance.now()
  const image = await page.evaluate(() => lastFight.capture(1280).toDataURL('image/png').split(',')[1])
  result.first720pngMs = performance.now() - t
  if (job.mode === 'probe') await writeFile(path.join(dir, 'probe.png'), Buffer.from(image, 'base64'))
  console.log('First 720p PNG', Math.round(result.first720pngMs) + 'ms', info)
  if (job.mode === 'bench') result.bench = await benchmark(page, job, dir)
  if (errors.length) throw Error(errors.join('\n'))
  await writeFile(path.join(dir, 'result.json'), JSON.stringify(result))
}
try {
  await main()
} finally {
  await browser.close()
}
