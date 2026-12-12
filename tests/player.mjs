// Bundle in memory and let Chromium decode the actual MP4 stream, including
// random access through byte ranges. This test runs in the same remote environment as the other browser checks.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { launch } from '../scripts/browser.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const app = await build({
  root,
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  build: {
    write: false,
    target: 'es2022',
    rolldownOptions: { input: path.join(root, 'watch/index.html') },
  },
})
const files = new Map(app.output.map((o) => [o.fileName, o.type === 'chunk' ? o.code : o.source]))
const base = 'https://the-last-fight.test'
const browser = await launch({ disableGL: true })
const issues = []
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
  page.setDefaultTimeout(15000)
  page.on('pageerror', (err) => issues.push(err.message))
  page.on('console', (message) => {
    if (message.type() === 'error') issues.push(message.text())
  })
  const staticDir = path.join(root, 'public')
  const movie = await readFile(path.join(staticDir, 'films/red-scarf.mp4'))
  await page.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== base) return route.abort()
    const key = url.pathname === '/watch/' ? 'watch/index.html' : url.pathname.slice(1)
    if (files.has(key))
      return route.fulfill({
        contentType: key.endsWith('.html')
          ? 'text/html'
          : key.endsWith('.css')
            ? 'text/css'
            : 'text/javascript',
        body: files.get(key),
      })
    if (key === 'films/red-scarf.mp4') {
      const range = request.headers().range?.match(/^bytes=(\d+)-(\d*)$/)
      const headers = { 'Accept-Ranges': 'bytes' }
      const start = Number(range?.[1] ?? 0)
      const end = range
        ? Math.min(start + 2 * 1024 * 1024 - 1, Number(range[2] || movie.length - 1))
        : movie.length - 1
      if (range) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + movie.length
      return route.fulfill({
        status: range ? 206 : 200,
        contentType: 'video/mp4',
        headers,
        body: movie.subarray(start, end + 1),
      })
    }
    if (['films/red-scarf.jpg', '6.svg'].includes(key))
      return route.fulfill({ path: path.join(staticDir, key) })
    return route.abort()
  })
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (url) => (window.copiedURL = url) },
    })
    document.addEventListener(
      'loadedmetadata',
      (event) => {
        if (!(event.target instanceof HTMLVideoElement)) return
        const video = event.target
        function presented(_, info) {
          window.lastPicture = Math.round(info.mediaTime * 60)
          video.requestVideoFrameCallback(presented)
        }
        video.requestVideoFrameCallback(presented)
      },
      true,
    )
  })
  async function checkLayout(width, height) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const conflicts = await page.evaluate(() => {
      const bad = []
      if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('page scrolls horizontally')
      const nodes = document.querySelectorAll('#film,#review button,#review a,#scrub,#moments')
      for (const node of nodes) {
        if (!node.getClientRects().length) continue
        const rect = node.getBoundingClientRect()
        if (rect.left < -1 || rect.right > innerWidth + 1 || node.scrollWidth > node.clientWidth + 2)
          bad.push([
            node.id || node.innerText,
            rect.left,
            rect.right,
            node.clientWidth,
            node.scrollWidth,
          ])
      }
      const before = document.querySelector('.heading').getBoundingClientRect()
      const actions = document.querySelector('.actions').getBoundingClientRect()
      if (before.right > actions.left + 1 && before.bottom > actions.top + 1)
        bad.push('overlapping heading')
      const rect = (id) => document.querySelector(id).getBoundingClientRect()
      if (
        rect('.settings').right > rect('.playback').left ||
        rect('.playback').right > rect('.readout').left
      )
        bad.push('overlapping controls')
      if (rect('#deck').bottom > innerHeight + 1) bad.push('controls offscreen')
      return bad
    })
    assert.deepEqual(conflicts, [], width + '×' + height + ': ' + JSON.stringify(conflicts))
  }
  async function waitFrame(n) {
    await page.waitForFunction((target) => {
      const v = document.querySelector('#film')
      return v.paused && !v.seeking && v.readyState >= 2 && window.lastPicture === target
    }, n)
    assert.equal(await page.inputValue('#frame'), String(n).padStart(4, '0'))
    assert.equal(await page.inputValue('#scrub'), String(n))
    for (const selector of ['#edit', '#mast a[href*="studio=camera"]']) {
      assert.equal(await page.getAttribute(selector, 'href'), '/?move=arrival&studio=camera&frame=' + n)
    }
  }
  const sizes = [
    [320, 568],
    [375, 812],
    [430, 932],
    [667, 375],
    [844, 390],
    [768, 1024],
    [900, 560],
    [1200, 650],
    [1180, 720],
    [1440, 900],
  ]
  await page.goto(base + '/watch/?frame=630', { waitUntil: 'domcontentloaded' })
  await waitFrame(630)
  assert.equal(await page.getAttribute('#download', 'href'), '/films/red-scarf.mp4')
  assert.equal(await page.locator('#film').evaluate((v) => v.duration), 18)
  assert.equal(await page.locator('#film').evaluate((v) => v.videoWidth), 1920)
  for (const size of sizes) await checkLayout(...size)
  for (const [key, n] of [
    ['.', 631],
    ['ArrowRight', 632],
    ['Shift+ArrowLeft', 622],
    [',', 621],
    ['End', 1079],
    ['Home', 0],
  ]) {
    await page.keyboard.press(key)
    await waitFrame(n)
  }
  await page.click('#next')
  await waitFrame(1)
  await page.click('#previous')
  await waitFrame(0)
  await page.locator('#frame').fill('0903')
  await page.locator('#frame').press('Enter')
  await waitFrame(903)
  await page.locator('#scrub').fill('137')
  await waitFrame(137)
  await page.locator('#moments [data-frame="423"]').click()
  await waitFrame(423)
  assert.equal(await page.getAttribute('#moments [aria-current]', 'data-frame'), '423')
  await page.click('#copy')
  assert.equal(await page.evaluate(() => window.copiedURL), base + '/watch/?frame=423')
  await page.keyboard.press('m')
  assert.equal(await page.locator('#film').evaluate((v) => v.muted), true)
  await page.selectOption('#speed', '.5')
  assert.equal(await page.locator('#film').evaluate((v) => v.playbackRate), 0.5)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.lastPicture >= 430 && !document.querySelector('#film').paused)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => document.querySelector('#film').paused)
  await waitFrame(Number(await page.inputValue('#frame')))
  await page.click('#expand')
  await page.waitForFunction(() => document.fullscreenElement?.id === 'screen')
  assert.equal(await page.isVisible('#deck'), true)
  await page.keyboard.press('f')
  await page.waitForFunction(() => !document.fullscreenElement)
  await page.waitForFunction(
    () => new URL(location.href).searchParams.get('frame') === document.querySelector('#scrub').value,
  )
  console.log(
    'Red Scarf passed decoded frame checks, stepping, playback, sound, full screen, Studio and responsive layouts.',
  )
  assert.equal(await page.getAttribute('#battle-title', 'href'), '/fight/')
  assert.deepEqual(issues, [])
} finally {
  await browser.close()
}
