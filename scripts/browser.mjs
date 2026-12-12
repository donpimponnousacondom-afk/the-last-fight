import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const host = 'https://spring-st.test'

// Route the built application entirely in-process. Rendering works offline and
// doesn't need a local web server or credentials for a hosting provider.
export async function launch({ disableGL = false } = {}) {
  const remote = process.env.LAST_FIGHT_RENDER_HOST === 'modal' || !!process.env.MODAL_TASK_ID
  if (
    !remote ||
    !existsSync('/dev/nvidiactl') ||
    !process.env.NODE_OPTIONS?.includes('gpu_preload.cjs')
  ) {
    throw Error(
      'This project runs Chromium inside a Modal NVIDIA worker. Use npm run review for isolated stills.',
    )
  }
  return chromium.launch({
    args: [disableGL ? '--disable-webgl' : '--disable-software-rasterizer', '--disable-dev-shm-usage'],
  })
}
export async function openSet(
  browser,
  query = '',
  { width = 1280, height = 800, mobile = false, remote, root = dist, errors = [], ready } = {},
) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
    isMobile: mobile,
    hasTouch: mobile,
  })
  page.setDefaultTimeout(90000)
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
    if (message.type() === 'warning' && !message.text().includes('GPU stall'))
      console.warn(message.text())
  })
  if (!remote)
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      const file = path.resolve(
        root,
        url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1)),
      )
      if (url.origin !== host || !file.startsWith(path.resolve(root) + path.sep)) return route.abort()
      try {
        await route.fulfill({ path: file })
      } catch {
        await route.abort()
      }
    })
  await page.goto(new URL('/' + query, remote || host).href)
  await page.waitForFunction(
    ready ?? (() => !!window.lastFight || document.querySelector('#fallback')?.hidden === false),
  )
  return page
}
export async function capture(page, longEdge, traces = false) {
  const data = await page.evaluate(
    ([edge, show]) => window.lastFight.capture(edge, show).toDataURL('image/png').split(',')[1],
    [longEdge, traces],
  )
  return Buffer.from(data, 'base64')
}
export async function readDownload(download) {
  return readFile(await download.path())
}
