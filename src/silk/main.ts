import {
  createIcons,
  ArrowUpRight,
  ChevronDown,
  Download,
  Link2,
  Maximize,
  Minimize,
  Pause,
  Play,
  Repeat1,
  StepBack,
  StepForward,
} from 'lucide'
import { mountHeader } from '../review/shell'
import { makePanelRenderer } from '../battle/panel-renderer'
import { profiles } from '../battle/company'
import { blankProject, type Project } from '../studio/project'
import { makeReel } from './reel'
import { cuts, names, section } from './direction'
import '../review/player.css'
import './main.css'

mountHeader('cast')
createIcons({
  icons: {
    ArrowUpRight,
    ChevronDown,
    Download,
    Link2,
    Maximize,
    Minimize,
    Pause,
    Play,
    Repeat1,
    StepBack,
    StepForward,
  },
  attrs: { 'aria-hidden': 'true' },
})

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const button = (id: string) => get<HTMLButtonElement>(id)
const params = new URLSearchParams(location.search)
const offline = params.get('render') === 'offline'
const canvas = get<HTMLCanvasElement>('live')
const screen = get('screen')
const field = get<HTMLInputElement>('frame')
const scrub = get<HTMLInputElement>('scrub')
const speed = get<HTMLSelectElement>('speed')
const cast = get<HTMLAnchorElement>('cast-link')
const shots = Array.from(get('moments').querySelectorAll('button'))
const looks = [
  ['hero', 'wave'],
  ['white', 'wave'],
  ['blue', 'fall'],
  ['red', 'ascend'],
  ['hero', 'ascend'],
] as const
const fps = 60
const length = cuts.at(-1)!
const end = length - 1
const pad = (n: number) => String(n).padStart(4, '0')
const clock = (n: number) => '00:' + String(Math.floor(n / fps)).padStart(2, '0')
const bounded = (n: number) => Math.min(end, Math.max(0, Number.isFinite(n) ? Math.round(n) : 0))

// Frame 84 catches both tails in profile, just before the first gust.
// A deliberate zero in a shared link or render request must stay zero.
const initial = params.has('frame') ? bounded(Number(params.get('frame'))) : offline ? 0 : 84
document.body.classList.toggle('offline', offline)

function selectShot(i: number) {
  shots.forEach((shot, j) => {
    if (i === j) shot.setAttribute('aria-current', 'true')
    else shot.removeAttribute('aria-current')
  })
  const [role, mode] = looks[i]
  cast.href = '/cast/?role=' + role + '&mode=' + mode
  cast.title = 'Open ' + profiles[role].name + ' in Cast'
  cast.setAttribute('aria-label', cast.title)
  get<HTMLImageElement>('avatar').src = '/roster/' + role + '.png'
  canvas.setAttribute('aria-label', names[i] + ' · ' + profiles[role].name + ' cloth simulation')
}

let noticeTimer = 0
function notice(text: string) {
  const box = get('notice')
  box.textContent = text
  box.hidden = false
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => (box.hidden = true), 2300)
}

function fail(error: unknown) {
  document.body.classList.remove('loading')
  get('status').hidden = get('deck').hidden = get('moments').hidden = true
  button('copy').hidden = button('save').hidden = true
  get('fallback').hidden = false
  console.error(error)
}

async function open() {
  const loading = get<HTMLProgressElement>('loading')
  const board = await makePanelRenderer(canvas, (fraction) => (loading.value = 0.05 + fraction * 0.85))
  const reel = makeReel(board)
  board.camera.aspect = 16 / 9
  const gl = board.renderer.getContext() as WebGL2RenderingContext
  let project = blankProject({ position: [0, 1.3, 4], target: [0, 1.2, 0], fov: 27, roll: 0 })
  Object.assign(project, { fps, length, start: 0, end, frame: initial, ratio: '16:9' })
  let rendered = -1
  let playing = false
  let draft = false
  let scrubbing = false
  let looping = false
  let last = 0
  let playhead = initial
  let request = 0
  let historyTimer = 0
  let fence: WebGLSync | null = null
  let submitted = 0
  let slowFrames = 0
  let cap = board.software ? 512 : 1280

  // Captures always use the requested width and shutter, independently of
  // the interactive preview. Both paths sample the same 120 Hz cloth cache.
  function surface(width = 1280, trace = false, quality = 'cinema', angle = 0) {
    if (trace) throw Error('Use a clean frame for this cut')
    if (draft !== (quality === 'draft')) {
      draft = !draft
      board.preview(draft)
      board.size(width)
    }
    const image = reel.frame(project.frame, width, angle)
    rendered = project.frame
    return image
  }
  function load(p: Project) {
    if (p.fps !== fps || p.length !== length || p.ratio !== '16:9')
      throw Error('Pressure is a 60 fps, 1080-frame, 16:9 cut')
    project = structuredClone(p)
    jump(p.frame)
  }
  const api = {
    load,
    seek: jump,
    project: () => project,
    state: () => ({
      frame: project.frame,
      fps,
      length,
      subject: names[section(project.frame)],
      camera: reel.read()?.shot,
      playing,
      rendered,
    }),
    actor: () => ({ cast: reel.read()?.actors }),
    camera: board.camera,
    capture: surface,
    surface,
  }
  if (offline) {
    Object.assign(window, { lastFight: api })
    get('status').hidden = true
    return
  }

  function frameURL() {
    const url = new URL(location.href)
    url.searchParams.set('frame', String(project.frame))
    return url.href
  }
  function update(n: number) {
    const i = section(n)
    if (!shots[i].hasAttribute('aria-current')) selectShot(i)
    project.frame = n
    scrub.value = String(n)
    scrub.setAttribute('aria-valuetext', names[i] + ', frame ' + n + ' of ' + end)
    scrub.style.setProperty('--pos', (100 * n) / end + '%')
    get('elapsed').textContent = clock(n)
    if (document.activeElement !== field) field.value = pad(n)
    button('previous').disabled = n === 0
    button('next').disabled = n === end
  }

  // Never queue a second expensive draw behind a busy GPU. Measure completed
  // draws, not the deliberate gaps between frames at 0.1×. Reduce the preview
  // in discrete steps so a slow machine does not rebuild the set every frame.
  function ready() {
    if (!fence) return true
    if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return false
    gl.deleteSync(fence)
    fence = null
    if (submitted && playing) {
      slowFrames = performance.now() - submitted > 44 ? slowFrames + 1 : 0
      if (slowFrames >= 3) {
        cap = Math.max(384, Math.round((cap * 0.72) / 16) * 16)
        slowFrames = 0
      }
    }
    return true
  }
  function draw() {
    const fast = playing || scrubbing
    const width = Math.ceil((canvas.clientWidth * devicePixelRatio) / 16) * 16
    const target = fast ? Math.min(cap, Math.max(384, width)) : Math.min(1920, Math.max(960, width))
    const preview = fast && (board.software || cap < 800 || scrubbing)
    if (rendered === project.frame && canvas.width === target && preview === draft) return
    submitted = playing ? performance.now() : 0
    surface(target, false, preview ? 'draft' : 'cinema')
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
  }
  function queue() {
    if (!request) request = requestAnimationFrame(tick)
  }
  function tick(now: number) {
    request = 0
    if (!ready()) return queue()
    if (playing) {
      const i = section(project.frame)
      const from = looping ? cuts[i] : 0
      const to = looping ? cuts[i + 1] : length
      // Absorb shader compilation and tab stalls without skipping a shot.
      playhead += (Math.max(0, Math.min(167, now - last)) * fps * Number(speed.value)) / 1000
      last = now
      if (playhead >= to) playhead = from + ((playhead - from) % (to - from))
      const n = Math.floor(playhead)
      if (n !== project.frame) update(n)
    }
    try {
      draw()
    } catch (error) {
      fail(error)
      return
    }
    if (playing) queue()
  }
  function transport(on: boolean) {
    playing = on
    screen.toggleAttribute('data-playing', playing)
    const label = on ? 'Pause' : 'Play'
    button('play').setAttribute('aria-label', label)
    button('play').title = label + ' (Space)'
    clearTimeout(historyTimer)
    if (!on) historyTimer = window.setTimeout(() => history.replaceState(null, '', frameURL()), 160)
    queue()
  }
  function jump(n: number) {
    if (offline) return (project.frame = bounded(n))
    update(bounded(n))
    transport(false)
    return project.frame
  }
  function toggle() {
    if (!playing) {
      playhead = project.frame
      last = performance.now()
    }
    transport(!playing)
  }
  function fullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else if (document.fullscreenEnabled)
      screen.requestFullscreen().catch(() => notice('Full screen unavailable'))
  }
  button('expand').hidden = !document.fullscreenEnabled
  button('expand').onclick = fullscreen
  document.addEventListener('fullscreenchange', () => {
    const label = document.fullscreenElement ? 'Exit full screen' : 'Full screen'
    button('expand').setAttribute('aria-label', label)
    button('expand').title = label + ' (F)'
  })
  button('loop').onclick = () => {
    looping = !looping
    button('loop').setAttribute('aria-pressed', String(looping))
  }
  button('play').onclick = canvas.onclick = toggle
  button('previous').onclick = () => jump(project.frame - 1)
  button('next').onclick = () => jump(project.frame + 1)
  button('copy').onclick = async () => {
    const url = frameURL()
    const label = 'Link to frame ' + project.frame + ' copied'
    try {
      await navigator.clipboard.writeText(url)
      notice(label)
    } catch {
      window.prompt('Copy frame link', url)
    }
  }
  button('save').onclick = () => {
    transport(false)
    const name = 'cloth-' + pad(project.frame) + '.png'
    surface(1920).toBlob((blob) => {
      if (!blob) return notice('Couldn’t save this frame')
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = name
      a.click()
      window.setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    })
  }
  field.onfocus = () => {
    transport(false)
    field.select()
  }
  field.onblur = () => {
    const n = /^\d+$/.test(field.value) ? Number(field.value) : project.frame
    jump(n)
  }
  field.onkeydown = (event) => {
    if (event.key === 'Enter') field.blur()
    if (event.key === 'Escape') {
      field.value = pad(project.frame)
      field.blur()
    }
  }
  scrub.onpointerdown = (event) => {
    scrubbing = true
    scrub.setPointerCapture(event.pointerId)
    transport(false)
  }
  scrub.onlostpointercapture = () => {
    scrubbing = false
    queue()
  }
  scrub.oninput = () => jump(scrub.valueAsNumber)
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target === field || e.target === speed) return
    const k = e.key.toLowerCase(),
      step = e.shiftKey ? 10 : 1
    if (k === ' ' && !(e.target instanceof HTMLButtonElement)) toggle()
    else if (k === 'arrowleft' || k === ',' || k === '<') jump(project.frame - step)
    else if (k === 'arrowright' || k === '.' || k === '>') jump(project.frame + step)
    else if (k === 'home') jump(0)
    else if (k === 'end') jump(end)
    else if (k === 'l') button('loop').click()
    else if (k === 'f') fullscreen()
    else return
    e.preventDefault()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) transport(false)
  })
  shots.forEach((shot, i) => (shot.onclick = () => jump(cuts[i])))
  update(initial)
  draw()
  new ResizeObserver(queue).observe(canvas)
  Object.assign(window, { lastFight: api })
  document.body.classList.remove('loading')
  get('status').hidden = true
}

if (!offline) {
  document.body.classList.add('loading')
  get('moments').style.setProperty('--marks', String(names.length))
  shots.forEach((shot, i) => {
    const n = cuts[i]
    const title = document.createElement('b')
    const time = document.createElement('time')
    title.textContent = names[i]
    time.textContent = clock(n) + '.' + (n % fps) / 6
    time.dateTime = 'PT' + n / fps + 'S'
    shot.append(title, time)
    shot.dataset.frame = String(n)
    shot.dataset.label = pad(n)
    shot.title = 'Go to frame ' + n
    if (i) {
      const mark = document.createElement('i')
      mark.style.left = (100 * n) / end + '%'
      get('ticks').append(mark)
    }
  })
  selectShot(section(initial))
}
open().catch(fail)
