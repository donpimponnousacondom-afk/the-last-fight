import { mountHeader } from './shell'
import {
  createIcons,
  ArrowUpRight,
  ChevronDown,
  Clapperboard,
  Download,
  Link2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  StepBack,
  StepForward,
  Volume2,
  VolumeX,
} from 'lucide'
import './player.css'

mountHeader('watch')

// Cuts are zero-based, inclusive frame indexes in the delivered film.
// The media duration takes over as soon as the MP4 metadata arrives.
const movie = {
  title: 'Red Scarf',
  file: 'red-scarf',
  fps: 60,
  frames: 1080,
  label: 'A scarfed figure steps off the 6 train and walks toward the Lafayette Street exit.',
  chapters: [
    [0, 'Spring Street'],
    [270, 'The 6 train'],
    [423, 'First step'],
    [570, 'The scarf'],
    [744, 'The turn'],
  ],
  editor: '/?move=arrival&studio=camera&frame=',
} as const
const params = new URLSearchParams(location.search)
const fps = movie.fps
let end: number = movie.frames - 1

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const film = get<HTMLVideoElement>('film')
const screen = get('screen')
const deck = get('deck')
const field = get<HTMLInputElement>('frame')
const time = get('elapsed')
const scrub = get<HTMLInputElement>('scrub')
const play = get<HTMLButtonElement>('play')
const curtain = get<HTMLButtonElement>('curtain')
const previous = get<HTMLButtonElement>('previous')
const next = get<HTMLButtonElement>('next')
const expand = get<HTMLButtonElement>('expand')
const mute = get<HTMLButtonElement>('mute')
const rate = get<HTMLSelectElement>('speed')
const notice = get('notice')
const edit = get<HTMLAnchorElement>('edit')
const studio = [edit, document.querySelector<HTMLAnchorElement>('#mast a[href*="studio=camera"]')]
const marks: HTMLButtonElement[] = []
const bounded = (n: number) => Math.max(0, Math.min(end, Math.floor(n)))
const number = (n: number) => String(n).padStart(4, '0')
const pad = (n: number) => String(Math.floor(n)).padStart(2, '0')
const clock = (n: number) => pad(n / (60 * fps)) + ':' + pad((n / fps) % 60)
let selected = 0
let pending: number | undefined
let editing = false
let chapter: HTMLButtonElement | undefined
let toastTimer = 0,
  historyTimer = 0

createIcons({
  icons: {
    ArrowUpRight,
    ChevronDown,
    Clapperboard,
    Download,
    Link2,
    Maximize,
    Minimize,
    Pause,
    Play,
    RotateCcw,
    StepBack,
    StepForward,
    Volume2,
    VolumeX,
  },
  attrs: { 'aria-hidden': 'true' },
})
film.controls = false
deck.hidden = curtain.hidden = false

document.title = movie.title + ' · The Last Fight'
document.querySelector('meta[name=description]')?.setAttribute('content', movie.label)
film.setAttribute('aria-label', movie.title + '. ' + movie.label)
film.poster = '/films/' + movie.file + '.jpg'
get('fps').textContent = fps + ' fps'
for (const control of ['download', 'fallback-download']) {
  const download = get<HTMLAnchorElement>(control)
  download.href = '/films/' + movie.file + '.mp4'
  download.download = movie.title + '.mp4'
}
edit.setAttribute('aria-label', edit.title)
for (const [n, title] of movie.chapters) {
  const button = document.createElement('button')
  const stamp = document.createElement('span')
  stamp.textContent = clock(n)
  button.dataset.frame = String(n)
  button.dataset.label = number(n)
  button.title = 'Go to frame ' + n
  button.append(stamp, title)
  button.onclick = () => jump(n)
  marks.unshift(button)
  get('moments').append(button)
}
function duration(frames: number) {
  end = frames - 1
  get('duration').textContent = get('finish').textContent = clock(frames)
  get('last-frame').textContent = '/ ' + end
  field.title = 'Jump to a frame from 0 to ' + end
  field.setAttribute('aria-label', 'Frame number, 0 to ' + end)
  scrub.max = String(end)
  for (const mark of marks) mark.hidden = Number(mark.dataset.frame) > end
  get('moments').style.setProperty('--marks', String(marks.filter((mark) => !mark.hidden).length))
}
duration(movie.frames)

function frameLink() {
  const url = new URL(location.href)
  url.searchParams.set('frame', String(selected))
  return url.href
}
function remember() {
  // Avoid history entries and rapid URL writes while dragging or holding a key.
  clearTimeout(historyTimer)
  historyTimer = window.setTimeout(() => {
    if (film.paused) history.replaceState(null, '', frameLink())
  }, 150)
}
function message(text: string) {
  clearTimeout(toastTimer)
  notice.textContent = text
  notice.hidden = false
  toastTimer = window.setTimeout(() => (notice.hidden = true), 2400)
}
function display(n: number) {
  selected = bounded(n)
  const label = number(selected)
  if (!editing) field.value = label
  scrub.value = String(selected)
  scrub.setAttribute('aria-valuetext', 'Frame ' + selected + ' of ' + end)
  scrub.style.setProperty('--pos', (selected / end) * 100 + '%')
  time.textContent = selected === end && film.ended ? clock(end + 1) : clock(selected)
  previous.disabled = selected === 0
  next.disabled = selected === end
  for (const link of studio) if (link) link.href = movie.editor + selected
  const current = marks.find((m) => Number(m.dataset.frame) <= selected)
  if (chapter !== current) {
    chapter?.removeAttribute('aria-current')
    chapter = current
    current?.setAttribute('aria-current', 'true')
  }
}

function transport() {
  const playing = !film.paused
  const replay = !playing && selected === end
  screen.toggleAttribute('data-playing', playing)
  screen.toggleAttribute('data-end', replay)
  const label = playing ? 'Pause' : replay ? 'Replay' : 'Play'
  play.setAttribute('aria-label', label)
  play.title = label + ' (Space)'
  curtain.setAttribute('aria-label', label + ' ' + movie.title)
}

function seekPending() {
  if (pending === undefined || film.readyState < HTMLMediaElement.HAVE_METADATA) return
  // Seek inside the requested H.264 sample. Seeking to a rounded boundary can
  // show the previous picture, especially in alternate 60 fps frames.
  film.currentTime = (pending + 0.25) / fps
  pending = undefined
}
function jump(n: number) {
  if (!Number.isFinite(n)) return
  film.pause()
  screen.removeAttribute('data-poster')
  display(n)
  pending = selected
  seekPending()
  transport()
  remember()
}
async function togglePlayback() {
  if (!film.paused) {
    jump(selected)
    return
  }
  if (film.ended || selected === end) jump(0)
  try {
    await film.play()
  } catch (err) {
    if (!(err instanceof DOMException && err.name === 'AbortError'))
      message('Use the play button to start the film.')
  }
}
film.addEventListener('loadedmetadata', () => {
  const frames = Math.round(film.duration * fps)
  if (Number.isFinite(frames) && frames > 1 && end !== frames - 1) {
    duration(frames)
    display(selected)
    if (pending !== undefined) pending = selected
    transport()
  }
  seekPending()
})
film.addEventListener('play', () => {
  screen.removeAttribute('data-poster')
  transport()
})
film.addEventListener('pause', () => {
  transport()
  remember()
})
film.addEventListener('ended', () => {
  display(end)
  transport()
  remember()
})
function playbackError() {
  curtain.hidden = deck.hidden = true
  get('unavailable').hidden = false
}
film.addEventListener('error', playbackError)
if (film.error) playbackError()

// Record the picture actually presented by the decoder. Media time can lead
// it during playback. A paused frame is always owned by the explicit seek.
if (typeof film.requestVideoFrameCallback === 'function') {
  const presented: VideoFrameRequestCallback = (_, info) => {
    if (!film.paused && !film.seeking) display(Math.round(info.mediaTime * fps))
    film.requestVideoFrameCallback(presented)
  }
  film.requestVideoFrameCallback(presented)
} else {
  film.addEventListener('timeupdate', () => {
    if (!film.paused && !film.seeking) display(film.currentTime * fps)
  })
}

function updateSound() {
  const off = film.muted || film.volume === 0
  screen.toggleAttribute('data-muted', off)
  mute.title = (off ? 'Unmute' : 'Mute') + ' (M)'
  mute.setAttribute('aria-label', off ? 'Unmute' : 'Mute')
}
mute.onclick = () => {
  if (!film.volume) film.volume = 1
  film.muted = !film.muted
}
film.addEventListener('volumechange', updateSound)
rate.onchange = () => {
  film.playbackRate = Number(rate.value)
  rate.blur()
}
play.onclick = curtain.onclick = togglePlayback
previous.onclick = (event) => jump(selected - (event.shiftKey ? 10 : 1))
next.onclick = (event) => jump(selected + (event.shiftKey ? 10 : 1))
scrub.oninput = () => jump(scrub.valueAsNumber)
field.onfocus = () => {
  if (!film.paused) jump(selected)
  editing = true
  field.select()
}
field.onblur = () => {
  editing = false
  if (/^\d+$/.test(field.value) && Number(field.value) !== selected) jump(Number(field.value))
  field.value = number(selected)
}
field.onkeydown = (e) => {
  if (e.key === 'Escape') field.value = number(selected)
  if (e.key === 'Escape' || e.key === 'Enter') {
    e.preventDefault()
    field.blur()
  }
}

get('copy').onclick = async () => {
  if (!film.paused) jump(selected)
  const copied = selected
  const url = frameLink()
  try {
    await navigator.clipboard.writeText(url)
    message('Link copied · Frame ' + number(copied))
  } catch {
    history.replaceState(null, '', url)
    message('Copy this frame’s link from the address bar.')
  }
}
for (const link of studio) link?.addEventListener('click', () => film.pause())

const nativeMovie = film as HTMLVideoElement & { webkitEnterFullscreen?: () => void }
if (!document.fullscreenEnabled && !nativeMovie.webkitEnterFullscreen) expand.hidden = true
// iPhone's native player has its own scrubber. Restore the review tools to its playhead on return.
film.addEventListener('webkitendfullscreen', () => {
  if (film.paused && !film.ended) jump(film.currentTime * fps)
})
async function toggleFull() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else if (document.fullscreenEnabled) await screen.requestFullscreen()
    else nativeMovie.webkitEnterFullscreen?.()
  } catch {
    message('Full screen is unavailable in this window.')
  }
}
expand.onclick = toggleFull
document.addEventListener('fullscreenchange', () => {
  const label = document.fullscreenElement ? 'Exit full screen' : 'Full screen'
  expand.setAttribute('aria-label', label)
  expand.title = label + ' (F)'
})

// Space plays after a mouse or touch action. A keyboard-focused button
// keeps its normal Space and Enter activation.
get('review').addEventListener('click', (event) => {
  if (event.detail > 0 && event.target instanceof Element) event.target.closest('button')?.blur()
})

document.addEventListener('keydown', (event) => {
  if (
    event.defaultPrevented ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    editing ||
    event.target === rate
  )
    return
  const key = event.key.toLowerCase()
  if (['arrowright', 'arrowleft', ',', '.', '<', '>'].includes(key)) {
    const direction = key === 'arrowright' || key === '.' || key === '>' ? 1 : -1
    jump(selected + direction * (event.shiftKey ? 10 : 1))
  } else if (key === 'home' || key === 'end') jump(key === 'home' ? 0 : end)
  else if (event.repeat) return
  else if (key === ' ') {
    if (event.target instanceof HTMLButtonElement && event.target.matches(':focus-visible')) return
    void togglePlayback()
  } else if (key === 'm') mute.click()
  else if (key === 'f' && !expand.hidden) void toggleFull()
  else return
  event.preventDefault()
})
updateSound()
film.src = '/films/' + movie.file + '.mp4'
const frameArg = params.get('frame')
if (frameArg !== null && /^-?\d+$/.test(frameArg) && Number.isFinite(Number(frameArg)))
  jump(Number(frameArg))
else {
  display(0)
  transport()
}
