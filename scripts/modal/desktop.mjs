import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { openSet } from '../browser.mjs'

const width = 1920,
  height = 1080
const hash = (data) => createHash('sha256').update(data).digest('hex')

export async function desktop({ job, browser, dir, errors, device, launchMs }) {
  const blank = await browser.newPage({ viewport: { width, height } })
  const info = await device(blank)
  assert.ok(info.samples.length && info.hdr)
  console.log('Verified', info.renderer)
  await blank.close()
  const images = []
  const result = { info, launchMs, chromium: browser.version(), images, checks: [] }
  const clean = () => {
    if (errors.length) throw Error(errors.join('\n').slice(-1100))
  }
  async function save(file, bytes, extra = {}) {
    assert.ok(bytes.length >= 900, file + ' is unexpectedly small')
    await writeFile(path.join(dir, file), bytes)
    images.push({ file, sha256: hash(bytes), bytes: bytes.length, ...extra })
  }
  async function screenshot(page, id) {
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
    )
    clean()
    await save(
      id + '.jpg',
      await page.screenshot({ type: 'jpeg', quality: 94, animations: 'disabled' }),
      { width, height },
    )
  }
  function checked(name) {
    clean()
    result.checks.push(name)
    console.log('OK', name)
  }
  if (job.mode === 'catalog') {
    for (const collection of ['roster', 'gear']) {
      const code = await readFile('catalog/' + collection + '.mjs', 'utf8')
      const page = await browser.newPage({ viewport: { width, height } })
      page.on('pageerror', (e) => errors.push(String(e)))
      page.on('console', (e) => {
        if (e.type() === 'error') errors.push(e.text())
      })
      await page.route('**/*', (route) => {
        const url = new URL(route.request().url())
        if (url.origin !== 'https://catalog.test') return route.abort()
        if (url.pathname === '/')
          return route.fulfill({
            contentType: 'text/html',
            body: '<script type="module" src="/code.mjs"></script>',
          })
        if (url.pathname === '/code.mjs')
          return route.fulfill({ contentType: 'text/javascript', body: code })
        return route.abort()
      })
      await page.goto('https://catalog.test/')
      clean()
      const frames = await page.evaluate(() => window.gear())
      assert.equal(frames.length, collection === 'gear' ? 12 : 14)
      for (const { id, png, width, height } of frames) {
        assert.match(id, /^[a-z0-9-]+$/)
        await save(collection + '-' + id + '.png', Buffer.from(png, 'base64'), {
          collection,
          id,
          width,
          height,
        })
      }
      checked(collection + ' · ' + frames.length + ' transparent exports')
      await page.close()
    }
    return result
  }

  const opts = { width, height, errors }
  const cast = await openSet(browser, 'cast/index.html?model=taxi&variant=5&frame=201', {
    ...opts,
    ready: () => !!window.wardrobe,
  })
  const state = () => cast.evaluate(() => window.wardrobe.state())
  const still = async (id, frame) => {
    await cast.evaluate((f) => window.wardrobe.seek(f), frame)
    await cast.waitForFunction((f) => Number(document.getElementById('frame').value) === f, frame)
    await screenshot(cast, id)
  }
  assert.equal((await state()).model, 'taxi')
  assert.equal((await state()).variant, 5)
  await still('cab-before', 0)
  for (const num of [5, 4, 3, 2, 1]) {
    await cast.locator('#variant').selectOption(String(num - 1))
    await still('cab-' + num, 201)
    assert.equal((await state()).variant, num)
    assert.equal(
      new URL(await cast.evaluate(() => window.wardrobe.address())).searchParams.get('variant'),
      String(num),
    )
  }
  await cast.locator('#props button').first().click()
  assert.equal((await state()).model, 'bus')
  await cast.locator('#mark-before').click()
  await still('bus-before', 0)
  await cast.locator('#mark-buckled').click()
  assert.equal((await state()).frame, 108)
  await still('bus-crush', 108)
  await cast.locator('#mark-settled').click()
  await still('bus-settled', 348)
  await cast.keyboard.press(',')
  assert.equal((await state()).frame, 347)
  await cast.keyboard.press('c')
  assert.equal((await state()).trace, true)
  await still('bus-chrono', 81)
  checked('Five cab impacts, M6 crease, suspension and exposure controls')
  if (job.scope === 'all') {
    await cast.keyboard.press('c')
    for (const [role, mode, frame] of [
      ['hero', 'cross', 213],
      ['red', 'launch', 139],
      ['blue', 'rescue', 186],
      ['white', 'pass', 74],
    ]) {
      await cast.evaluate(
        ([r, m]) => {
          window.wardrobe.choose(r)
          window.wardrobe.trigger(m)
        },
        [role, mode],
      )
      await still(role + '-' + mode, frame)
      assert.equal((await state()).state.mode, mode)
      if (mode === 'cross') {
        assert.equal((await state()).hand, true)
        const link = new URL(await cast.evaluate(() => window.wardrobe.address()))
        assert.equal(link.searchParams.get('frame'), '213')
        assert.equal(link.searchParams.get('mode'), 'cross')
        assert.equal((await state()).sealAngle, 22.5)
        await cast.locator('#seal-angle').fill('20')
        assert.equal((await state()).sealAngle, 20)
        const closeUp = new URL(await cast.evaluate(() => window.wardrobe.address()))
        assert.equal(closeUp.searchParams.get('seal'), '20')
        const intoFight = new URL(await cast.locator('#open').getAttribute('href'), cast.url())
        assert.equal(intoFight.searchParams.get('frame'), '3888')
        assert.equal(intoFight.searchParams.get('seal'), '20')
        await cast.locator('#seal-control button').click()
        assert.equal((await state()).frame, 213)
        assert.equal((await state()).sealAngle, 22.5)
      } else assert.equal(await cast.locator('#seal-angle').isVisible(), false)
    }
    checked('Hero, Red, Blue and White actions')
  }
  await cast.close()
  if (job.scope === 'vehicles') return result

  const page = await openSet(browser, 'fight/index.html?frame=2594&panel=camera&quality=1080', opts)
  const pose = () => page.evaluate(() => lastFight.state())
  assert.equal((await pose()).frame, 2594)
  assert.equal((await pose()).length, 7080)
  const original = (await pose()).camera
  await page.locator('#fov').fill('37.15')
  await page.locator('#fov').press('Tab')
  await page.waitForFunction(() => lastFight.state().camera?.fov === 37.15)
  assert.ok((await pose()).manual)
  await page.locator('#resume').click()
  await page.waitForFunction(() => !lastFight.state().manual)
  await screenshot(page, 'camera')
  assert.deepEqual((await pose()).camera, original)
  await page.locator('#next').click()
  assert.equal((await pose()).frame, 2595)
  await page.keyboard.press('c')
  await page.waitForFunction(
    () => lastFight.state().rendered === 2595 && document.getElementById('ghost').checked,
  )
  await screenshot(page, 'chronophotography')
  await page.keyboard.press('c')
  await page.locator('#shots').click()
  await screenshot(page, 'cut-list')
  checked('Frame stepping, camera override, reset, trace and shot list')
  await page.keyboard.press('Escape')
  const insert = async (frame) => {
    await page.evaluate((n) => lastFight.seek(n), frame)
    await page.waitForFunction((n) => lastFight.state().rendered === n, frame)
    return pose()
  }
  const hold = await insert(3888)
  assert.equal(hold.subject, 'The crossing')
  await screenshot(page, 'hand-seal')
  await page.locator('#inspect').click()
  for (const degrees of [25, 20, 22.5]) {
    if (degrees === 22.5) await page.locator('#seal-control button').click()
    else await page.locator('#seal-angle').fill(String(degrees))
    const after = await pose()
    assert.equal(after.sealAngle, degrees)
    assert.equal(after.frame, 3888)
    assert.deepEqual(after.camera, hold.camera)
    const address = new URL(await page.evaluate(() => lastFight.link()))
    assert.equal(address.searchParams.get('seal'), degrees === 22.5 ? null : String(degrees))
    const jpg = await page.evaluate(
      () => lastFight.surface(1920, false, 'cinema', 0).toDataURL('image/jpeg', 0.953).split(',')[1],
    )
    await save('degrees-' + String(degrees).replace('.', '') + '.jpg', Buffer.from(jpg, 'base64'), {
      width,
      height,
    })
    if (degrees === 25) await screenshot(page, 'angle-25')
  }
  await insert(4038)
  assert.equal(await page.locator('#seal-angle').isVisible(), false)
  await page.keyboard.press('Escape')
  await insert(3866)
  assert.deepEqual((await insert(3888)).camera, hold.camera)
  await page.keyboard.press('l')
  assert.equal(await page.locator('#loop').isChecked(), true)
  checked('The crossing, shot loop and camera after a reverse seek through the burst')
  await page.locator('#inspect').click()
  const marks = page.locator('#beat')
  await marks.selectOption('4269')
  await page.waitForFunction(() => lastFight.state().rendered === 4269)
  await page.keyboard.press(']')
  await page.waitForFunction(() => lastFight.state().rendered === 4320)
  assert.equal(await marks.inputValue(), '4320')
  await page.locator('#all-frames').check()
  await page.locator('#loop-contact').check()
  assert.equal(await page.locator('#loop').isChecked(), false)
  assert.equal(await page.locator('#sound').isDisabled(), true)
  await page.waitForFunction(() => lastFight.state().rendered === 4284)
  const contactURL = new URL(await page.evaluate(() => lastFight.link()))
  assert.equal(contactURL.searchParams.get('contact'), '4320')
  assert.equal(contactURL.searchParams.get('frames'), '1')
  await screenshot(page, 'contacts')
  // Begin two frames before the end of the range. Observe actual draws
  // with a DOM observer so the test cannot miss an intermediate pose.
  await insert(4372)
  const frames = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Pause after desktop frame test failed')), 18000)
        const play = document.getElementById('play')
        const seen = []
        const watch = new MutationObserver(() => {
          const current = lastFight.state().rendered
          if (seen.at(-1) !== current) seen.push(current)
          if (seen.length >= 6) {
            watch.disconnect()
            clearTimeout(timer)
            play.click()
            resolve(seen)
          }
        })
        watch.observe(document.getElementById('time'), { childList: true })
        play.click()
      }),
  )
  assert.deepEqual(frames, [4373, 4284, 4285, 4286, 4287, 4288])
  await page.locator('#loop-contact').uncheck()
  await page.locator('#all-frames').uncheck()
  await page.locator('#ghost').check()
  await insert(4559)
  await screenshot(page, 'through-76')
  await page.locator('#ghost').uncheck()
  await page.locator('#prior-beat').click()
  assert.equal((await pose()).frame, 4320)
  await page.locator('#next-beat').click()
  await page.waitForFunction(() => lastFight.state().rendered === 4560)
  assert.equal((await pose()).playing, false)
  checked('All-frame playback, 90-frame loop, jump links, brackets and exposures across Blue into Red')
  // Compare the actual 1080p drawing buffer at a cast boundary without
  // calling surface(), which would redraw the live shot instead of the cache.
  const digest = (view = page) =>
    view.evaluate(async () => {
      const gl = document.getElementById('live').getContext('webgl2')
      if (gl.drawingBufferWidth !== 1920 || gl.drawingBufferHeight !== 1080)
        throw new Error('Review link opened at the wrong resolution')
      const bytes = new Uint8Array(1920 * 1080 * 4)
      gl.readPixels(0, 0, 1920, 1080, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
    })
  const live = await digest(),
    startPose = await pose()
  assert.equal(startPose.rehearsal, undefined)
  await page.locator('#rehearse').click()
  await page.waitForFunction(() => lastFight.state().rehearsal?.prepared >= 2)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => !lastFight.state().rehearsal && lastFight.state().rendered === 4560)
  await page.locator('#rehearse').click()
  await page.waitForFunction(() => lastFight.state().rehearsal?.phase !== 'preparing')
  const loop = (await pose()).rehearsal
  assert.deepEqual([loop?.start, loop?.end, loop?.prepared], [4524, 4614, 90])
  assert.equal(await page.locator('#sound').isDisabled(), true)
  const exposed = await page.evaluate(async () => {
    const seen = [],
      before = performance.now()
    while (seen.length < 94 && performance.now() - before < 12000) {
      await new Promise(requestAnimationFrame)
      const n = lastFight.state().rendered
      if (n !== seen.at(-1)) seen.push(n)
    }
    const slider = document.getElementById('rehearsal-seek')
    slider.value = '4560'
    slider.dispatchEvent(new Event('input', { bubbles: true }))
    return seen
  })
  assert.equal(exposed.length, 94)
  exposed.forEach((f, i) => assert.equal(f, loop.start + ((exposed[0] - loop.start + i) % 90)))
  await page.waitForFunction(() => !lastFight.state().playing && lastFight.state().rendered === 4560)
  assert.deepEqual(await digest(), live)
  assert.deepEqual((await pose()).camera, startPose.camera)
  await screenshot(page, 'motion-rehearsal')
  await page.keyboard.press(',')
  await page.waitForFunction(() => lastFight.state().rendered === 4559)
  await page.locator('#bars').uncheck()
  assert.equal((await pose()).rehearsal, undefined)
  await page.locator('#bars').check()
  checked('Full-resolution rehearsal, cancel, gapless wrap, Blue to Red pixel match and cache release')
  // Check the whole fire-escape exchange as the reviewer sees it. A
  // silent pass without light pulses exposes handovers and rail contact.
  // Read back the live image *before* preparing the in-memory reel.
  await page.locator('#impact').uncheck()
  const balcony = [3102, 3137, 3156, 3167, 3186]
  const onSet = new Map()
  assert.equal(await page.locator('#cloth-check').isVisible(), false)
  let railLink
  const markers = (view = page) =>
    view
      .locator('#cloth-points i')
      .evaluateAll((nodes) => nodes.map((el) => [el.hidden, el.style.left, el.style.top]))
  for (const n of balcony) {
    const shot = await insert(n)
    assert.ok(shot.cloth && shot.cloth.cape.gap > 0.064 && shot.cloth.scarf.gap > 0.064)
    if (n === 3102) {
      const before = await digest()
      await page.locator('#cloth-guides').check()
      assert.equal(await page.locator('#cloth-points').isVisible(), true)
      const link = new URL(await page.evaluate(() => lastFight.link()))
      assert.equal(link.searchParams.get('cloth'), '1')
      assert.equal(link.searchParams.get('panel'), 'camera')
      assert.deepEqual(await digest(), before, 'Inspector guides entered the film canvas')
    }
    if (n === 3167) {
      assert.ok(shot.cloth.tip[1] < shot.cloth.lipHeight - 0.18)
      assert.equal(await page.locator('#cloth-hook').textContent(), 'Caught')
      assert.match(await page.locator('#cloth-tip').textContent(), /^−\d+ cm$/)
      assert.ok((await markers()).every(([hidden]) => !hidden))
      await screenshot(page, 'cloth-guides')
    }
    onSet.set(n, {
      cloth: shot.cloth,
      markers: await markers(),
      digest: await digest(),
      camera: shot.camera,
      actors: await page.evaluate(() => lastFight.actor()),
    })
  }
  await marks.selectOption('3137')
  await page.waitForFunction(() => lastFight.state().rendered === 3137)
  await page.locator('#loop-contact').check()
  await page.waitForFunction(() => lastFight.state().rendered === 3101)
  await page.locator('#rehearse').click()
  await page.waitForFunction(() => lastFight.state().rehearsal?.phase === 'ready')
  // Reverse order ensures that each displayed pose belongs to the cached
  // drawing, rather than to the last frame the underlying scene rendered.
  for (const n of [...balcony].reverse()) {
    await page.evaluate((n) => {
      const rail = document.getElementById('rehearsal-seek')
      rail.value = String(n)
      rail.dispatchEvent(new Event('input', { bubbles: true }))
    }, n)
    await page.waitForFunction((n) => !lastFight.state().playing && lastFight.state().rendered === n, n)
    const mark = onSet.get(n)
    const state = await pose()
    assert.equal(state.contact, 3137)
    assert.equal(state.rehearsal.prepared, 90)
    assert.deepEqual(state.camera, mark.camera)
    assert.deepEqual(state.cloth, mark.cloth)
    assert.deepEqual(await markers(), mark.markers)
    assert.deepEqual(await page.evaluate(() => lastFight.actor()), mark.actors)
    assert.deepEqual(await digest(), mark.digest, 'Cached frame differs at ' + n)
    if (n === 3167) railLink = new URL(await page.evaluate(() => lastFight.link()))
    if (n === 3156) {
      await page.locator('#cloth-guides').uncheck()
      assert.equal(await page.locator('#cloth-points').isVisible(), false)
      assert.equal((await pose()).rehearsal.prepared, 90)
      await screenshot(page, 'balcony-brace')
      await page.locator('#cloth-guides').check()
    }
  }
  await page.locator('#impact').check()
  assert.equal((await pose()).rehearsal, undefined)
  await page.locator('#loop-contact').uncheck()
  await page.locator('#cloth-guides').uncheck()
  checked(
    'Cloth clearance and guides match live meshes on five reverse seeks and stay out of captured pixels',
  )
  checked('Flash-free balcony playback matches live pixels, actor poses and camera at five marks')
  const sight = async (n) => {
    await insert(n)
    const actors = await page.evaluate(() => lastFight.actor())
    const hero = actors.find((a) => a.role === 'hero' && a.visible)
    assert.ok(hero, 'missing lead on ' + n)
    assert.ok(Object.values(hero.joints).flat().every(Number.isFinite))
    return hero
  }
  const both = { left: 'third-rail', right: 'double-take' }
  assert.deepEqual((await sight(1693)).equipment, both)
  assert.deepEqual((await sight(1944)).equipment, both)
  assert.equal(await page.locator('#grip-right a').textContent(), 'Twin Moons')
  assert.match(await page.locator('#grip-left a').getAttribute('href'), /gear=third-rail/)
  await screenshot(page, 'grips')
  assert.deepEqual((await sight(2245)).equipment, {})
  assert.deepEqual((await sight(2265)).equipment, { right: 'daybreak' })
  assert.deepEqual((await sight(3038)).equipment, { left: 'express', right: 'rush-hour' })
  assert.deepEqual((await sight(3186)).equipment, { left: 'express' })
  assert.deepEqual((await sight(3200)).equipment, {})
  assert.deepEqual((await sight(1800)).equipment, both)
  // F899 to F900 is a full moving exposure now. Compare the incoming
  // and outgoing velocities, then compare the two rigs at the SAME time
  // via the editor below. A held first frame would fail this check.
  const steps = []
  for (const n of [898, 899, 900, 901]) steps.push((await sight(n)).joints)
  const landmarks = ['left', 'right', 'head', 'core']
  for (const key of landmarks) {
    for (const i of [1, 2]) {
      const residual = Math.hypot(
        ...steps[i][key].map((x, j) => steps[i + 1][key][j] - 2 * x + steps[i - 1][key][j]),
      )
      assert.ok(residual < 0.012, key + ' velocity changed by ' + residual + ' m/frame at ' + (898 + i))
    }
  }
  assert.deepEqual((await sight(900)).joints, steps[2], 'transition failed reverse seek')
  checked('Frame data follows physical gear through both handovers and the opening rig change')
  await page.close()

  // Reopen a copied loop frame in a separate context with no cache or
  // manual preferences. The reviewer's link must be independently usable.
  assert.equal(railLink.pathname, '/fight/')
  assert.equal(railLink.searchParams.get('quality'), '1080')
  const shared = await openSet(browser, 'fight/index.html' + railLink.search, opts)
  const reopened = await shared.evaluate(() => lastFight.state())
  assert.equal(reopened.rendered, 3167)
  assert.equal(reopened.contact, 3137)
  assert.equal(reopened.rehearsal, undefined)
  assert.equal(await shared.locator('#quality').inputValue(), '1080')
  assert.equal(await shared.locator('#impact').isChecked(), false)
  assert.equal(await shared.locator('#cloth-points').isVisible(), true)
  const held = onSet.get(3167)
  assert.deepEqual(reopened.cloth, held.cloth)
  assert.deepEqual(reopened.camera, held.camera)
  assert.deepEqual(await markers(shared), held.markers)
  assert.deepEqual(await digest(shared), held.digest)
  const controlsInView = await shared.evaluate(() => {
    const rect = (selector) => document.querySelector(selector).getBoundingClientRect()
    return (
      rect('#beat-readout').top >= rect('#panel > header').bottom &&
      rect('#rehearsal-hint').bottom <= rect('#panel').bottom
    )
  })
  assert.ok(controlsInView, 'The contact link must show the rail inspector and Prepare loop together')
  await screenshot(shared, 'shared-rail')
  await shared.keyboard.press('h')
  assert.equal(await shared.locator('#cloth-points').isVisible(), false)
  await shared.close()
  checked('A fresh shared link restores the 1080p picture, frame, contact, camera and cloth points')

  const studio = await openSet(browser, '?move=arrival&studio=camera&frame=905', opts)
  assert.equal(await studio.locator('#battle-link').getAttribute('href'), '/fight/')
  const originalPose = await studio.evaluate(() => {
    const { joints } = lastFight.motion('hero-01', lastFight.project().length - 1)
    const world = (a, b = a) => ['x', 'y', 'z'].map((k) => joints.origin[k] + (a[k] + b[k]) * 0.5)
    return {
      left: world(joints.arms[0].wrist),
      right: world(joints.arms[1].wrist),
      head: world(joints.head),
      core: world(joints.hip, joints.shoulder),
    }
  })
  for (const key of landmarks) {
    const gap = Math.hypot(...steps[2][key].map((v, i) => v - originalPose[key][i]))
    assert.ok(gap < 1e-6, key + ' changed by ' + gap + ' m between rigs at F900')
  }
  checked('A continuous stride and matching wrist, core and head positions on both rigs')
  const data = await studio.evaluate(() => {
    const api = lastFight
    api.seek(906)
    const p = api.state()
    api.seek(905)
    return { frame: p.frame, at: api.state().frame, rate: api.project().fps }
  })
  assert.deepEqual(data, { frame: 906, at: 905, rate: 60 })
  await screenshot(studio, 'studio')
  await studio.close()
  checked('Editor and train arrival')
  const pressure = await openSet(browser, 'pressure/index.html?frame=565', opts)
  assert.equal(await pressure.evaluate(() => lastFight.state().frame), 565)
  await screenshot(pressure, 'pressure')
  await pressure.close()
  checked('Cloth study')
  const deck = await openSet(browser, 'story/index.html?shot=15', {
    ...opts,
    ready: () => document.querySelectorAll('#roll button').length === 36,
  })
  await deck.locator('#image').evaluate((im) => im.decode())
  await screenshot(deck, 'boards')
  const address = await deck.locator('#open').getAttribute('href')
  assert.equal(address, '/fight/?frame=2630')
  await deck.locator('[data-view=script]').click()
  assert.equal(await deck.locator('#pages section').count(), 36)
  await screenshot(deck, 'script')
  await deck.locator('[data-view=art]').click()
  assert.equal(await deck.locator('#prints figure').count(), 4)
  await deck
    .locator('#prints .plate img')
    .first()
    .evaluate((im) => im.decode())
  await screenshot(deck, 'art')
  await deck.close()
  checked('Storyboard, script and concept sheets')
  return result
}
