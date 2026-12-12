import { mountHeader } from '../review/shell'
import { sealControl } from '../review/seal-control'
import {
  createIcons,
  ChevronDown,
  Copy,
  Download,
  Link2,
  ListVideo,
  Maximize,
  Pause,
  Play,
  Repeat2,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  StepBack,
  StepForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide'
import { readCamera, blankProject, type Project } from '../studio/project'
import { cameraTransform, Rig } from '../studio/rig'
import type { CameraPose } from '../studio/tracks'
import { cues, reels, stamp, atFrame, pad, length } from '../battle/story'
import { makeShow, type RecordFrame } from './show'
import {
  Rehearsal,
  exposureCount,
  exposureWidth,
  cacheMiB,
  rehearsalRange,
  stepWithin,
} from './rehearsal'
import {
  beats,
  nearestBeat,
  adjacentBeat,
  playbackRange,
  contactRange,
  crossingInto,
  reviewStart,
} from './review'
import { relics } from '../battle/relic-catalog'
import { profiles } from '../battle/company'
import { exposureAngle } from './frame'
import { clothPanel } from './cloth-panel'
import { Shutter } from '../diorama/shutter'
import './main.css'

mountHeader('fight')
createIcons({
  icons: {
    ChevronDown,
    Copy,
    Download,
    Link2,
    ListVideo,
    Maximize,
    Pause,
    Play,
    Repeat2,
    SkipBack,
    SkipForward,
    SlidersHorizontal,
    StepBack,
    StepForward,
    Volume2,
    VolumeX,
    X,
  },
  attrs: { 'aria-hidden': 'true' },
})
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const input = (id: string) => el<HTMLInputElement>(id)
const btn = (id: string) => el<HTMLButtonElement>(id)
const params = new URLSearchParams(location.search)
const offline = params.get('render') === 'offline'
const clean = params.has('clean') || offline
document.body.classList.toggle('clean', clean)
const viewer = el('viewport'),
  canvas = el<HTMLCanvasElement>('live')
const bounded = (n: number) => Math.max(0, Math.min(length - 1, Math.round(Number.isFinite(n) ? n : 0)))
const { frame: frame0, centre: initialContact } = reviewStart(
  Number(params.get('frame')),
  Number(params.get('contact')),
)
const seek = input('seek'),
  field = input('frame'),
  speed = el<HTMLSelectElement>('rate')
const quality = el<HTMLSelectElement>('quality')
const trace = input('ghost'),
  space = input('space'),
  bars = input('bars')
const sound = el<HTMLAudioElement>('audio')
const impact = input('impact')
impact.checked = params.has('impact')
  ? params.get('impact') !== '0'
  : !matchMedia('(prefers-reduced-motion: reduce)').matches || offline
const panel = el('panel'),
  queue = el('queue'),
  knobs = el('knobs')
const tiny = matchMedia('(max-width:760px)')
const portrait = matchMedia('(max-width:760px) and (min-height:551px) and (max-aspect-ratio:4/5)')
let flag = 0
function notice(text: string) {
  const box = el('notice')
  box.hidden = false
  box.textContent = text
  window.clearTimeout(flag)
  flag = window.setTimeout(() => (box.hidden = true), 2380)
}
if (!offline) el<HTMLImageElement>('place').src = atFrame(frame0).still
const chapters = reels.map((r, j) => {
  const button = document.createElement('button')
  button.textContent = r.title
  button.style.setProperty('--tint', r.color)
  button.title = stamp(r.start * 60, false) + ' · ' + r.title
  el('chapters').append(button)
  return button
})
const choices = cues.map((cue, j) => {
  const tick = document.createElement('i')
  tick.style.left = (100 * cue.start) / length + '%'
  if (!j || cue.reel !== cues[j - 1].reel) tick.className = 'act'
  el('ticks').append(tick)
  const btn = document.createElement('button')
  btn.innerHTML =
    (offline ? '' : '<img loading="lazy" src="' + cue.still + '" alt="">') +
    '<div>' +
    cue.name +
    '<small>' +
    stamp(cue.start) +
    ' · ' +
    cue.mode +
    '</small></div>'
  queue.append(btn)
  return btn
})
for (const type of ['position', 'target']) {
  for (const [i, v] of ['X', 'Y', 'Z'].entries()) {
    const label = document.createElement('label')
    label.innerHTML =
      v + '<input type="number" step=".001" id="' + type + i + '" aria-label="' + type + ' ' + v + '">'
    el(type).append(label)
  }
}
function swap(id: string, alt: boolean, title: string) {
  const node = btn(id)
  node.querySelectorAll('svg').forEach((icon, j) => icon.toggleAttribute('hidden', j !== (alt ? 1 : 0)))
  node.setAttribute('aria-label', title)
  node.title = title
}
const base = blankProject({ position: [0, 1.3, 4], target: [0, 1.2, 0], fov: 27, roll: 0 })
Object.assign(base, { length, fps: 60, end: length - 1, ratio: '16:9', frame: frame0 })
async function start() {
  const show = await makeShow(canvas, (fraction) => {
    document.querySelector<HTMLElement>('.loader i')!.style.width = 4 + fraction * 83 + '%'
  })
  const { board } = show
  const cloth = clothPanel(board.camera, params.get('cloth') === '1')
  function showCloth() {
    cloth.update(result?.cloth, !knobs.hidden && !panel.hidden)
  }
  cloth.toggle.onchange = showCloth
  const seal = sealControl(params, (degrees) => {
    board.gesture.angle = degrees
    jump(frame < 3865 || frame >= 3915 ? 3888 : frame)
  })
  board.gesture.angle = seal.value
  const gl = board.renderer.getContext() as WebGL2RenderingContext
  const shutter = new Shutter()
  let manual: CameraPose | undefined, blur: number | undefined
  if (params.get('camera'))
    try {
      manual = readCamera(JSON.parse(params.get('camera')!))
    } catch {
      notice('Camera link was invalid. Showing the directed view.')
    }
  if (params.has('blur') && Number.isFinite(Number(params.get('blur'))))
    blur = Math.max(0, Math.min(100, Number(params.get('blur'))))
  if (params.get('trace')) {
    trace.checked = true
    space.value = params.get('trace')!
  }
  if (params.get('matte') === '0') bars.checked = false
  if (
    params.has('quality') &&
    Array.from(quality.options).some((o) => o.value === params.get('quality'))
  )
    quality.value = params.get('quality')!
  el('spacing').textContent = space.value + ' frames'
  let frame = frame0,
    rendered = -1,
    dirty = true,
    started = 0,
    playing = false,
    anchor = 0,
    last = performance.now(),
    lane = -1,
    queueIndex = -1
  let result: RecordFrame,
    editReturn = 0,
    request = 0,
    fence: WebGLSync | null = null
  let scoreFailed = false
  const allFrames = input('all-frames'),
    loopContact = input('loop-contact'),
    loop = input('loop')
  const beat = el<HTMLSelectElement>('beat')
  beat.add(new Option('Jump to a mark…', ''))
  for (const { frame: f, name } of beats) beat.add(new Option(name + ' · ' + f, String(f)))
  let centre = initialContact
  loopContact.checked = centre !== undefined
  allFrames.checked = params.get('frames') === '1'
  let nextStep = 0
  let rehearsal: Rehearsal | undefined
  const localSeek = input('rehearsal-seek'),
    localTrack = el('rehearsal-track'),
    preparing = el<HTMLProgressElement>('rehearsal-progress'),
    badge = btn('rehearsal-label')
  function rehearsalUI() {
    const busy = !!rehearsal && !rehearsal.ready
    badge.hidden = !rehearsal
    badge.dataset.phase = busy ? 'preparing' : 'ready'
    badge.setAttribute('aria-label', busy ? 'Cancel preparation' : 'Return to live view')
    badge.title = busy ? 'Cancel preparation (Esc)' : 'Return to live view (Esc)'
    el('rehearse-action').textContent = !rehearsal ? 'Prepare loop' : busy ? 'Cancel' : 'Back to live'
    preparing.hidden = !busy
    preparing.max = exposureCount
    preparing.value = rehearsal?.prepared ?? 0
    localTrack.hidden = !rehearsal?.ready
    if (rehearsal?.ready) {
      const { start, end } = rehearsal.range
      localSeek.min = String(start)
      localSeek.max = String(end - 1)
      localTrack.style.setProperty('--mark', String((rehearsal.centre - start) / (exposureCount - 1)))
    }
    el('rehearsal-hint').textContent = !rehearsal
      ? 'Cache 1.5 s around this frame for silent replay. Uses ' + cacheMiB + ' MiB of GPU memory.'
      : busy
        ? 'Preparing each frame at full quality. Esc cancels and returns to F ' + rehearsal.origin + '.'
        : 'Use Play, step or change speed below. The white mark is your starting point. Esc returns to live.'
    btn('play').disabled = busy
    btn('sound').disabled = !!rehearsal || allFrames.checked
    rehearsalReadout()
  }
  function rehearsalReadout() {
    if (!rehearsal && (panel.hidden || knobs.hidden)) return
    const { start, end } = rehearsal?.range ?? rehearsalRange(centre ?? frame)
    el('rehearsal-range').textContent = 'F ' + start + '–' + (end - 1)
    if (!rehearsal) return
    if (!rehearsal.ready) {
      preparing.value = rehearsal.prepared
      el('rehearsal-readout').textContent = 'Preparing ' + rehearsal.prepared + ' / ' + exposureCount
    } else {
      localSeek.value = String(frame)
      el('rehearsal-readout').textContent = 'Rehearsal · ' + (frame - start + 1) + ' / ' + exposureCount
    }
  }
  function held() {
    const gear = result?.actors.find((a) => a.visible && a.role === 'hero')?.equipment
    for (const hand of ['left', 'right'] as const) {
      const spot = el('grip-' + hand)
      const id = gear?.[hand] ?? ''
      if ((spot.dataset.gear ?? '') === id) continue
      spot.dataset.gear = id
      const item = relics.find((def) => def.id === id)
      spot.textContent = ''
      if (!item) {
        spot.textContent = 'Free'
        continue
      }
      const a = document.createElement('a')
      a.href = '/cast/?role=' + item.wave + '&gear=' + id + '&frame=48'
      a.style.setProperty('--wave', profiles[item.wave].color)
      a.textContent = item.name
      a.title = 'Inspect ' + item.name + ' in the cast viewer'
      a.target = '_blank'
      a.rel = 'noopener'
      spot.append(a)
    }
  }
  function indicate() {
    held()
    showCloth()
    const selected = centre ?? beats.find((b) => b.frame === frame)?.frame
    if (selected === undefined) beat.value = ''
    else beat.value = String(selected)
    el('beat-readout').textContent = selected !== undefined ? 'F ' + selected : ''
    btn('prior-beat').disabled = !adjacentBeat(centre ?? frame, -1)
    btn('next-beat').disabled = !adjacentBeat(centre ?? frame, 1)
    btn('sound').disabled = !!rehearsal || allFrames.checked
    rehearsalReadout()
  }
  const rig = new Rig(canvas, manual ?? base.camera, {
    begin: () => {
      clearRehearsal(false)
      pause()
      el('curtain').hidden = true
    },
    move: (camera) => {
      clearRehearsal(false)
      manual = camera
      dirty = true
      requestDraw()
    },
    precise: () => true,
    pick: (_p, double) => {
      if (double) reset()
    },
  })
  function resize() {
    rig.resize(canvas.clientWidth, canvas.clientHeight, 16 / 9)
    dirty = true
    requestDraw()
  }
  function ready() {
    if (!fence) return true
    if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return false
    gl.deleteSync(fence)
    fence = null
    return true
  }
  function size() {
    const v = quality.value
    if (v === '1080') return 1920
    if (v === '720') return 1280
    if (v === 'draft' || (board.software && playing)) return 576
    const cap = board.software ? 1024 : playing ? 1440 : 1920
    return Math.max(
      448,
      Math.min(cap, 16 * Math.round((canvas.clientWidth * Math.min(devicePixelRatio, 1.66)) / 16)),
    )
  }
  function writeCamera() {
    if (knobs.hidden || panel.hidden) return
    const c = result.shot
    function write(id: string, n: number) {
      if (document.activeElement !== input(id)) input(id).value = String(+n.toFixed(5))
    }
    for (const axis of ['position', 'target'] as const) c[axis].forEach((v, j) => write(axis + j, v))
    write('roll', c.roll)
    write('fov', c.fov)
    write('blur', result.blur)
  }
  function update() {
    const cue = atFrame(frame)
    if (queueIndex !== cue.index) {
      choices[queueIndex]?.removeAttribute('aria-current')
      choices[cue.index].setAttribute('aria-current', 'true')
      chapters[lane]?.removeAttribute('aria-current')
      chapters[cue.reel].setAttribute('aria-current', 'true')
      el('count').textContent = pad(cue.index + 1)
      el('shot').textContent = cue.name
      seal.show(cue.index === 21)
      queueIndex = cue.index
      lane = cue.reel
      if (playing && !queue.hidden && Date.now() - touched > 2800) follow()
    }
    seek.value = String(frame)
    el('time').textContent = stamp(frame)
    if (document.activeElement !== field) field.value = String(frame).padStart(4, '0')
    el('desk').style.setProperty('--progress', (100 * frame) / (length - 1) + '%')
    el('preview-label').hidden = !manual
    btn('previous').disabled = rehearsal ? !rehearsal.ready : frame === 0
    btn('next').disabled = rehearsal ? !rehearsal.ready : frame === length - 1
    btn('forward').disabled = cue.index === cues.length - 1
    writeCamera()
    indicate()
  }
  function draw(cache?: Rehearsal) {
    const preview =
      !cache && (quality.value === 'draft' || (quality.value === 'auto' && board.software && playing))
    result = show.draw(frame, cache ? exposureWidth : size(), {
      draft: preview,
      manual,
      blur,
      matte: bars.checked,
      impact: impact.checked,
      trace: trace.checked ? Number(space.value) : 0,
    })
    cache?.capture(board.renderer, frame, result)
    if (!manual) rig.set(result.shot)
    rendered = frame
    dirty = false
    if (fence) gl.deleteSync(fence)
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    update()
  }
  function rate() {
    return Number(speed.value)
  }
  function clock() {
    return (performance.now() - started) * 0.06 * rate() + anchor
  }
  function sync() {
    if (rehearsal || scoreFailed || sound.muted || !playing || allFrames.checked) return
    sound.playbackRate = Math.max(0.25, rate())
    if (rate() < 0.25) {
      sound.pause()
      return
    }
    sound.currentTime = frame / 60
    const id = ++editReturn
    sound.play().catch(() => {
      if (id !== editReturn || !playing) return
      scoreFailed = true
      notice('Audio unavailable. The live scene will keep playing.')
    })
  }
  function stopSound() {
    editReturn++
    sound.pause()
  }
  function clearRehearsal(cancel = true) {
    const reel = rehearsal
    if (!reel) return
    rehearsal = undefined
    pause()
    if (cancel && !reel.ready) frame = reel.origin
    reel.dispose()
    rehearsalUI()
    dirty = true
    requestDraw()
  }
  function prepare() {
    if (rehearsal) return clearRehearsal()
    pause()
    stopSound()
    rig.stop()
    el('curtain').hidden = true
    rehearsal = new Rehearsal(frame, centre ?? frame)
    rehearsalUI()
    requestDraw()
  }
  function replay(now: number, reel: Rehearsal) {
    if (!reel.ready) {
      // Only one copy may be pending. Yield to input between each exposure.
      if (!ready()) return requestDraw()
      if (reel.next < reel.range.end) {
        frame = reel.next
        draw(reel)
        return requestDraw()
      }
      reel.begin()
      frame = reel.range.start
      playing = true
      swap('play', true, 'Pause')
      rehearsalUI()
    }
    if (playing) frame = stepWithin(reel.range.start, frame, reel.clock.advance(now, rate()))
    if (rendered !== frame || dirty) {
      result = reel.show(board.renderer, frame)
      cameraTransform(board.camera, result.shot, 16 / 9)
      if (!manual) rig.set(result.shot)
      rendered = frame
      dirty = false
      update()
    }
    if (playing) requestDraw()
  }
  function tick(now: number) {
    request = 0
    if (rehearsal) {
      last = now
      try {
        replay(now, rehearsal)
      } catch (error) {
        clearRehearsal()
        console.warn('Rehearsal released', error)
        notice('Could not keep all frames in GPU memory. Returned to live view.')
      }
      return
    }
    rig.update(now, Math.max(0, (now - last) / 1000))
    last = now
    const available = ready()
    let resync = false
    if (playing && available && rendered === frame && !dirty) {
      const every = allFrames.checked
      if (
        !every &&
        !sound.muted &&
        !sound.paused &&
        sound.readyState >= 2 &&
        Math.abs(sound.currentTime * 60 - clock()) > 5
      ) {
        started = performance.now()
        anchor = sound.currentTime * 60
      }
      let n = every ? frame + Number(performance.now() >= nextStep) : Math.max(frame, bounded(clock()))
      const range = playbackRange(anchor, loop.checked, centre)
      // Loading a new cast can take longer than a frame. Hold the score
      // at that boundary, draw the first pose, then re-anchor the clock.
      const boundary = crossingInto(frame, n)
      if (range && n >= range.end) {
        n = range.start
        resync = true
      } else if (boundary !== undefined) {
        n = boundary
        resync = true
      }
      if (resync) stopSound()
      frame = bounded(n)
      if (frame === length - 1 && !range) pause()
    }
    if ((dirty || rendered !== frame) && available) {
      const stepStarted = performance.now()
      draw()
      nextStep = stepStarted + 1000 / (60 * rate())
      if (resync && playing) {
        anchor = frame
        started = performance.now()
        sync()
      }
    }
    if (playing || dirty || rendered !== frame || rig.moving) requestDraw()
  }
  function requestDraw() {
    if (!request && !offline) request = requestAnimationFrame(tick)
  }
  function pause() {
    if (playing) {
      playing = false
      stopSound()
      swap('play', false, 'Play')
      dirty = true
      requestDraw()
    }
  }
  function step(by: number) {
    if (!rehearsal) return jump(frame + by)
    if (!rehearsal.ready) return
    pause()
    frame = stepWithin(rehearsal.range.start, frame, by)
    requestDraw()
  }
  function jump(n: number, resetView = false) {
    clearRehearsal(false)
    pause()
    rig.stop()
    if (resetView) {
      manual = undefined
      blur = undefined
    }
    el('curtain').hidden = true
    frame = bounded(n)
    if (centre !== undefined) {
      const { start, end } = contactRange(centre)
      if (frame < start || frame >= end) {
        centre = undefined
        loopContact.checked = false
      }
    }
    dirty = true
    requestDraw()
  }
  function toggle() {
    if (playing) return pause()
    if (rehearsal) {
      if (!rehearsal.ready) return
      rehearsal.clock.reset()
      playing = true
      swap('play', true, 'Pause')
      requestDraw()
      return
    }
    if (frame === length - 1) frame = centre === undefined ? 0 : contactRange(centre).start
    nextStep = performance.now() + 1000 / (60 * rate())
    playing = true
    started = performance.now()
    anchor = frame
    el('curtain').hidden = true
    swap('play', true, 'Pause')
    sync()
    requestDraw()
  }
  function mute() {
    if (rehearsal) return notice('Return to live view to hear the score.')
    if (allFrames.checked) return notice('Turn off Play every frame to hear the score.')
    sound.muted = !sound.muted
    swap('sound', sound.muted, sound.muted ? 'Unmute score' : 'Mute score')
    if (sound.muted) stopSound()
    else sync()
  }
  function reset() {
    clearRehearsal()
    manual = undefined
    blur = undefined
    dirty = true
    rig.stop()
    requestDraw()
  }
  let touched = 0
  const follow = () => {
    if (!choices[queueIndex]) return
    const row = choices[queueIndex]
    const y = row.getBoundingClientRect().top - panel.getBoundingClientRect().top
    panel.scrollTop += y - Math.max(49, panel.clientHeight * 0.38)
  }
  for (const evt of ['wheel', 'touchstart', 'pointerdown'])
    panel.addEventListener(
      evt,
      () => {
        touched = Date.now()
      },
      { passive: true },
    )
  function active(k: 'queue' | 'knobs' | 'close') {
    if (portrait.matches && k === 'close') k = 'queue'
    panel.hidden = k === 'close'
    queue.hidden = k !== 'queue'
    knobs.hidden = k !== 'knobs'
    showCloth()
    btn('shots').setAttribute('aria-expanded', String(!queue.hidden))
    btn('inspect').setAttribute('aria-expanded', String(!knobs.hidden))
    el('view-label').textContent = queue.hidden ? 'Inspect' : 'Shot list'
    if (k === 'queue') follow()
    else panel.scrollTop = 0
    if (k === 'knobs') {
      writeCamera()
      rehearsalReadout()
    }
  }
  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen()
    else if (document.fullscreenEnabled)
      el('battle')
        .requestFullscreen()
        .catch(() => notice('Use H to hide controls.'))
    else document.body.classList.toggle('clean')
  }
  function link() {
    const url = new URL('/fight/', location.origin)
    url.searchParams.set('frame', String(frame))
    // A prepared loop is always full resolution, even if the viewer
    // requested a lighter setting for live playback.
    const sharedQuality = rehearsal?.ready ? '1080' : quality.value
    if (sharedQuality !== 'auto') url.searchParams.set('quality', sharedQuality)
    seal.apply(url)
    if (allFrames.checked) url.searchParams.set('frames', '1')
    if (centre !== undefined) url.searchParams.set('contact', String(centre))
    if (!panel.hidden && !knobs.hidden) {
      url.searchParams.set('panel', 'camera')
      cloth.share(url)
    }
    if (manual) url.searchParams.set('camera', JSON.stringify(manual))
    if (blur !== undefined) url.searchParams.set('blur', String(blur))
    url.searchParams.set('impact', impact.checked ? '1' : '0')
    if (!bars.checked) url.searchParams.set('matte', '0')
    if (trace.checked) url.searchParams.set('trace', space.value)
    return url.href
  }
  async function copy(text: string, message: string) {
    try {
      await navigator.clipboard.writeText(text)
      notice(message)
    } catch {
      window.prompt('Copy', text)
    }
  }
  function surface(w = 1920, marks = false, level = 'cinema', angle = 0) {
    clearRehearsal(false)
    const sample = (offset: number) => {
      result = show.draw(Math.max(0, Math.min(length - 1, frame + offset)), w, {
        draft: level === 'draft',
        manual,
        blur,
        matte: bars.checked,
        impact: impact.checked,
        trace: marks ? Number(space.value) : 0,
      })
    }
    const travel = exposureAngle(frame, angle, bars.checked)
    if (travel) shutter.render(board.renderer, w, Math.round((w * 9) / 16), travel, sample)
    else sample(0)
    return canvas
  }
  function png() {
    pause()
    const shot = surface(1920, trace.checked)
    const a = document.createElement('a')
    a.href = shot.toDataURL()
    a.download = 'the-last-fight-' + String(frame).padStart(4, '0') + '.png'
    a.click()
    dirty = true
    requestDraw()
  }
  const api = {
    seek: (n: number) => {
      jump(n)
      return frame
    },
    state: () => ({
      frame,
      rendered,
      everyFrame: allFrames.checked,
      rehearsal: rehearsal?.state(),
      contact: centre,
      cloth: structuredClone(result?.cloth),
      sealAngle: seal.value,
      fps: 60,
      length,
      playing,
      subject: atFrame(frame).name,
      camera: structuredClone(result?.shot),
      focus: result?.focus,
      blur: result?.blur,
      manual: !!manual,
    }),
    camera: board.camera,
    project: () => ({ ...base, frame, camera: result?.shot ?? base.camera, blur: result?.blur ?? 0 }),
    load: (p: Project) => {
      if (p.fps !== 60 || p.length !== length || p.ratio !== '16:9')
        throw Error('Use the native 118-second battle timeline.')
      jump(p.frame, true)
    },
    surface,
    capture: surface,
    actor: () => structuredClone(result?.actors),
    link,
    setCamera: (p: CameraPose) => {
      clearRehearsal()
      manual = readCamera(p)
      rig.set(manual)
      dirty = true
      requestDraw()
    },
    reset,
  }
  board.camera.aspect = 16 / 9
  Object.assign(window, { lastFight: api })
  if (offline) {
    el('opening').hidden = true
    return
  }
  rehearsalUI()
  btn('rehearse').onclick = prepare
  badge.onclick = () => clearRehearsal()
  localSeek.oninput = () => step(localSeek.valueAsNumber - frame)
  btn('url').onclick = () => copy(link(), 'Link to frame ' + frame + ' copied')
  btn('copy-rig').onclick = () => copy(JSON.stringify(result.shot, null, 2), 'Camera copied')
  btn('save').onclick = png
  btn('close').onclick = () => active('close')
  btn('shots').onclick = () => active(queue.hidden ? 'queue' : 'close')
  btn('inspect').onclick = () => active(knobs.hidden ? 'knobs' : 'close')
  btn('resume').onclick = btn('reset').onclick = reset
  function inspect() {
    try {
      const current = structuredClone(result.shot)
      for (const axis of ['position', 'target'] as const)
        for (let j = 0; j < 3; j++) current[axis][j] = input(axis + j).valueAsNumber
      current.fov = input('fov').valueAsNumber
      current.roll = input('roll').valueAsNumber
      const val = input('blur').valueAsNumber
      if (!Number.isFinite(val)) throw Error()
      manual = readCamera(current)
      blur = Math.max(0, Math.min(100, val))
      rig.set(manual)
      jump(frame)
    } catch {
      notice('Check camera coordinates and field of view.')
      writeCamera()
    }
  }
  knobs.querySelectorAll<HTMLInputElement>('input[type=number]').forEach((x) => (x.onchange = inspect))
  impact.onchange =
    trace.onchange =
    bars.onchange =
    space.oninput =
    quality.onchange =
      () => {
        clearRehearsal()
        el('spacing').textContent = space.value + ' frames'
        dirty = true
        requestDraw()
      }
  function selectBeat(target: number) {
    if (loopContact.checked) centre = target
    jump(target)
    indicate()
  }
  function moveBeat(step: -1 | 1) {
    const b = adjacentBeat(centre ?? frame, step)
    if (b) {
      selectBeat(b.frame)
      notice(b.name + ' · F ' + b.frame)
    }
  }
  beat.onchange = () => {
    if (beat.value !== '') selectBeat(Number(beat.value))
    beat.blur()
  }
  btn('prior-beat').onclick = () => moveBeat(-1)
  btn('next-beat').onclick = () => moveBeat(1)
  allFrames.onchange = () => {
    clearRehearsal()
    stopSound()
    nextStep = performance.now() + 1000 / (60 * rate())
    started = performance.now()
    anchor = frame
    indicate()
    sync()
  }
  loopContact.onchange = () => {
    clearRehearsal()
    if (loopContact.checked) {
      loop.checked = false
      centre = nearestBeat(frame).frame
      jump(contactRange(centre).start)
    } else centre = undefined
    indicate()
  }
  function changeLoop() {
    clearRehearsal()
    if (loop.checked) {
      loopContact.checked = false
      centre = undefined
      anchor = frame
      started = performance.now()
    }
    indicate()
  }
  loop.onchange = changeLoop
  btn('play').onclick = btn('curtain').onclick = toggle
  btn('sound').onclick = mute
  btn('full').onclick = toggleFull
  speed.onchange = () => {
    if (rehearsal) {
      rehearsal.clock.reset()
      speed.blur()
      return
    }
    anchor = frame
    started = performance.now()
    sync()
    if (rate() < 0.25) notice('The score pauses at 0.1× speed.')
  }
  btn('next').onclick = () => step(1)
  btn('previous').onclick = () => step(-1)
  btn('back').onclick = () => jump(cues[Math.max(0, atFrame(frame).index - 1)].start, true)
  btn('forward').onclick = () =>
    jump(cues[Math.min(cues.length - 1, atFrame(frame).index + 1)].start, true)
  function cut(n: number) {
    jump(n, true)
    if (tiny.matches && !portrait.matches) active('close')
  }
  choices.forEach((v, i) => (v.onclick = () => cut(cues[i].start)))
  chapters.forEach((v, i) => (v.onclick = () => cut(reels[i].start * 60)))
  field.onchange = () => {
    field.blur()
    jump(Number(field.value))
  }
  field.onkeydown = (e) => {
    if (e.key === 'Enter') {
      field.blur()
      jump(Number(field.value))
    }
  }
  field.onfocus = () => {
    pause()
    field.select()
  }
  seek.oninput = () => jump(Number(seek.value))
  seek.onpointermove = (e) => {
    const box = seek.getBoundingClientRect(),
      x = e.clientX - box.x
    const n = bounded((x / box.width) * length)
    const tip = el('hover')
    tip.hidden = false
    tip.textContent = stamp(n) + ' · ' + atFrame(n).name
    tip.style.left = Math.max(0, Math.min(box.width - tip.offsetWidth, x - tip.offsetWidth / 2)) + 'px'
  }
  seek.onpointerleave = () => (el('hover').hidden = true)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && rehearsal) {
      clearRehearsal()
      e.preventDefault()
      return
    }
    if (
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.target instanceof HTMLSelectElement ||
      (e.target instanceof HTMLInputElement && e.target.type !== 'range')
    )
      return
    if (e.key === 'Escape') {
      active('close')
      document.body.classList.remove('clean')
      resize()
      return
    }
    const k = e.key.toLowerCase(),
      j = e.shiftKey ? 10 : 1
    if (k === ' ') toggle()
    else if (k === 'right' || k === 'arrowright' || k === '.') step(j)
    else if (k === 'left' || k === 'arrowleft' || k === ',') step(-j)
    else if (k === '[') moveBeat(-1)
    else if (k === ']') moveBeat(1)
    else if (k === 'home') jump(0, true)
    else if (k === 'end') jump(length - 1, true)
    else if (k === 'm') mute()
    else if (k === 'f') toggleFull()
    else if (k === 'r') reset()
    else if (k === 'h') document.body.classList.toggle('clean')
    else if (k === 'c') {
      clearRehearsal()
      trace.checked = !trace.checked
      dirty = true
      requestDraw()
      notice(trace.checked ? 'Exposures on' : 'Exposures off')
    } else if (k === 't') active(knobs.hidden ? 'knobs' : 'close')
    else if (k === 'l') {
      loop.checked = !loop.checked
      changeLoop()
      notice(loop.checked ? 'Looping this shot' : 'Loop off')
    } else if (!rig.key(k, e.shiftKey)) return
    e.preventDefault()
    requestDraw()
  })
  // Mobile browsers without fullscreen support can return from a clean frame.
  canvas.addEventListener('dblclick', () => {
    if (!offline && document.body.classList.contains('clean')) document.body.classList.remove('clean')
  })
  window.addEventListener('pagehide', () => clearRehearsal())
  canvas.addEventListener('webglcontextlost', () => clearRehearsal())
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (rehearsal && !rehearsal.ready) clearRehearsal()
      pause()
    }
  })
  new ResizeObserver(resize).observe(viewer)
  draw()
  el('opening').hidden = true
  el('curtain').hidden = frame > 0 || params.has('frame') || clean
  portrait.addEventListener('change', () => active('close'))
  if (params.get('panel') === 'camera') {
    active('knobs')
    // A contact link should put the mark, cloth probes and Prepare loop
    // together in view. Leave camera and hand-adjustment links at the top.
    if (!manual && el('seal-control').hidden && (initialContact !== undefined || cloth.toggle.checked)) {
      const strip = el('beat-readout').parentElement!
      const header = panel.querySelector('header')!
      panel.scrollTop += strip.getBoundingClientRect().top - header.getBoundingClientRect().bottom - 16
    }
  } else if (params.get('panel') === 'shots' || portrait.matches) active('queue')
  if (params.has('play')) {
    sound.muted = true
    swap('sound', true, 'Unmute score')
    toggle()
  }
}
start().catch((e) => {
  el('opening').hidden = true
  el('fallback').hidden = false
  console.error(e)
})
