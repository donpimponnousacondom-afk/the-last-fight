import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { openSet } from '../browser.mjs'

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
export async function review({ job, browser, dir, errors, device, launchMs }) {
  const started = performance.now()
  const route = job.scene === 'studio' ? '' : job.scene + '/index.html'
  const url = route + '?render=offline&frame=0&ratio=16:9' + (job.clean ? '&impact=0' : '')
  const page = await openSet(browser, url, {
    width: 1920,
    height: 1080,
    errors,
  })
  const info = await device(page)
  if (!info.hdr || !info.samples.length) throw Error('The review requires hardware HDR and MSAA.')
  if (errors.length) throw Error(errors.join('\n'))
  const result = {
    info,
    clean: !!job.clean,
    launchMs,
    sceneMs: performance.now() - started,
    chromium: browser.version(),
    poses: [],
  }
  console.log('Verified', info.renderer, info.samples.join('×'), 'MSAA')
  const filename = (n) => 'frame-' + String(n).padStart(5, '0') + '.' + job.format
  async function draw(n, repeat = false) {
    const t = performance.now()
    const { image, ...record } = await page.evaluate(
      ({ n, format, angle }) => {
        const api = window.lastFight
        if (n < 0 || n >= api.state().length) throw Error('No such frame ' + n)
        api.seek(n)
        const canvas = api.surface(1920, false, 'cinema', angle)
        const gl = canvas.getContext('webgl2')
        if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR) throw Error('GL error at ' + n)
        const { width, height } = canvas
        if (width !== 1920 || height !== 1080) throw Error('The capture surface must be 1920 × 1080.')
        const state = api.state()
        const pose = api.actor(state.subject)
        return {
          frame: state.frame,
          shot: state.camera,
          focus: state.focus,
          blur: state.blur,
          actors: pose,
          ...(state.cloth ? { cloth: state.cloth } : {}),
          width,
          height,
          image: canvas.toDataURL(format === 'png' ? 'image/png' : 'image/jpeg', 0.953).split(',')[1],
        }
      },
      { n, format: job.format, angle: job.shutter },
    )
    if (errors.length) throw Error(errors.join('\n'))
    const bytes = Buffer.from(image, 'base64')
    if (n !== record.frame || bytes.length < 1024) throw Error('Invalid capture ' + n)
    const file = (repeat ? 'repeat-' : '') + filename(n)
    await writeFile(path.join(dir, file), bytes)
    return { ...record, sha256: sha(bytes), file, ms: performance.now() - t }
  }
  for (const n of job.frames) result.poses.push(await draw(n))
  if (job.check) {
    const repeat = await draw(job.frames[0], true)
    const first = result.poses[0]
    result.repeat = {
      frame: repeat.frame,
      identical: first.sha256 === repeat.sha256,
      pose:
        JSON.stringify([first.shot, first.actors, first.blur, first.focus, first.cloth]) ===
        JSON.stringify([repeat.shot, repeat.actors, repeat.blur, repeat.focus, repeat.cloth]),
      sha256: repeat.sha256,
    }
    console.log('Re-seek', result.repeat.identical, repeat.frame)
  }
  console.log('Collected', result.poses.length, 'isolated 1080p stills.')
  return result
}
