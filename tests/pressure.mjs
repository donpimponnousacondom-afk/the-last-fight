// Run after npm run build. All requests stay in Playwright and the local dist.
import assert from 'node:assert/strict'
import { launch, openSet, readDownload } from '../scripts/browser.mjs'

const errors = []
const browser = await launch()
try {
  const page = await openSet(browser, 'pressure/index.html', { width: 1440, height: 900, errors })
  const read = () => page.evaluate(() => window.lastFight.state())
  const settled = () =>
    page.waitForFunction(() => {
      const s = window.lastFight.state()
      return !s.playing && s.frame === s.rendered && document.querySelector('#live').width >= 960
    })
  await settled()
  const initial = await read()
  assert.equal(initial.frame, 84)
  assert.equal(initial.subject, 'Thread')
  assert.equal(initial.fps, 60)
  assert.equal(initial.length, 1080)
  assert.equal(await page.locator('video, a[href*=".mp4"]').count(), 0)
  assert.equal(await page.locator('#mast [aria-current]').textContent(), 'Cast')
  assert.deepEqual(
    await page.locator('#speed option').evaluateAll((options) => options.map((o) => Number(o.value))),
    [0.1, 0.25, 0.5, 1, 2],
  )
  const marks = await page.evaluate(() => {
    const api = window.lastFight
    const result = Array.from(document.querySelectorAll('#moments button'), (button) => {
      button.click()
      const state = api.state()
      const link = new URL(document.querySelector('#cast-link').href)
      return [
        state.frame,
        state.subject,
        link.searchParams.get('role'),
        button.hasAttribute('aria-current'),
      ]
    })
    api.seek(84)
    return result
  })
  assert.deepEqual(marks, [
    [0, 'Thread', 'hero', true],
    [240, 'The warning', 'white', true],
    [390, 'The cape', 'blue', true],
    [810, 'Black Crown', 'red', true],
    [918, 'Six tails', 'hero', true],
  ])
  await page.keyboard.press('.')
  assert.equal((await read()).frame, 85)
  await page.keyboard.press('Shift+ArrowLeft')
  assert.equal((await read()).frame, 75)
  const field = page.locator('#frame')
  await field.fill('239')
  await field.press('Enter')
  assert.equal(await field.inputValue(), '0239')
  await page.selectOption('#speed', '.1')
  await page.click('#loop')
  await page.click('#play')
  await page.waitForFunction(() => {
    const { frame, rendered, playing } = window.lastFight.state()
    return playing && rendered === frame && frame < 60 && document.querySelector('#live').width < 960
  })
  await page.click('#play')
  await settled()
  assert.equal((await read()).subject, 'Thread')
  const scrub = await page.locator('#scrub').boundingBox()
  await page.mouse.click(scrub.x + scrub.width / 2, scrub.y + scrub.height / 2)
  await settled()
  assert.ok(Math.abs((await read()).frame - 540) <= 2)
  assert.equal((await read()).subject, 'The cape')
  await page.click('#previous')
  const previous = (await read()).frame
  await page.click('#next')
  assert.equal((await read()).frame, previous + 1)
  await page.click('#expand')
  await page.waitForFunction(() => document.fullscreenElement?.id === 'screen')
  await page.click('#expand')
  await page.waitForFunction(() => !document.fullscreenElement)

  await page.goto(new URL('pressure/index.html?frame=0', page.url().split('/pressure/')[0]).href)
  await page.waitForFunction(() => !!window.lastFight)
  await settled()
  assert.equal((await read()).frame, 0)
  assert.equal(await page.isDisabled('#previous'), true)
  const download = page.waitForEvent('download')
  await page.click('#save')
  const file = await download
  assert.equal(file.suggestedFilename(), 'cloth-0000.png')
  const png = await readDownload(file)
  assert.equal(png.toString('ascii', 1, 4), 'PNG')
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1920, 1080])
  assert.ok(png.length > 120000, 'The image should contain a painted frame')
  await settled()
  assert.deepEqual(errors, [])
  console.log(
    'PASS Pressure · desktop controls, looping, scrubbing, deep links, fullscreen, 1920 × 1080 PNG',
  )
} finally {
  await browser.close()
}
