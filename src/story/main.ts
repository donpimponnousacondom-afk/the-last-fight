import { mountHeader } from '../review/shell'
import {
  AudioLines,
  ArrowUpRight,
  Braces,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Link2,
  Maximize,
  Music2,
  Package,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Video,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
  createIcons,
} from 'lucide'
import { reels, cues, length, fps, atFrame, pad, stamp, pitch, heroFrame } from '../battle/story'
import { concepts } from './data'
import './main.css'

mountHeader('story')
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const btn = (id: string) => el<HTMLButtonElement>(id)
const link = (id: string) => el<HTMLAnchorElement>(id)
const text = (id: string, line: string) => (el(id).textContent = line)
const image = el<HTMLImageElement>('image'),
  audio = el<HTMLAudioElement>('score')
const scrub = el<HTMLInputElement>('scrub'),
  chapter = el<HTMLSelectElement>('reel')
const dialog = el<HTMLDialogElement>('modal')
const rail = el('roll')
type View = 'cut' | 'script' | 'art'
const query = new URLSearchParams(location.search)
const bounded = (num: number, max: number) =>
  Math.min(max, Math.max(0, Number.isFinite(num) ? Math.round(num) : 0))
const start = bounded(Number(query.get('shot')) - 1, cues.length - 1)
let view: View = 'cut',
  frame = cues[start].start,
  index = -1,
  playing = false,
  muted = false
let anchor = 0,
  base = 0,
  timer = 0,
  proof = 0,
  zoom = false,
  quiet = false,
  serial = 0
let notice = 0
const views = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-view]'))
function say(line: string) {
  text('notice', line)
  el('notice').hidden = false
  clearTimeout(notice)
  notice = window.setTimeout(() => (el('notice').hidden = true), 2530)
}
function toggle(id: string, active: boolean, label: string) {
  const b = btn(id)
  b.querySelectorAll('svg').forEach((icon, j) => icon.toggleAttribute('hidden', (active ? 1 : 0) !== j))
  b.setAttribute('aria-label', label)
  b.title = label
}
function address() {
  const u = new URL('/story/', location.origin)
  if (view === 'cut') u.searchParams.set('shot', String(index + 1))
  else if (view === 'art' && dialog.open) u.searchParams.set('sheet', String(proof + 1))
  else u.searchParams.set('view', view)
  return u.href
}
function record() {
  if (index >= 0) history.replaceState(null, '', address())
}
function toShot(j: number) {
  pause()
  setView('cut')
  seek(cues[j].start, true)
  window.scrollTo(0, 0)
}
const frames = cues.map((cue, j) => {
  const b = document.createElement('button')
  b.innerHTML = '<img loading="lazy" alt="" src="' + cue.still + '"><span>' + pad(j + 1) + '</span>'
  b.title = cue.name
  b.setAttribute('aria-label', pad(j + 1) + ' · ' + cue.name)
  b.onclick = () => jump(j)
  rail.appendChild(b)
  return b
})
text('counter', '01 / ' + cues.length)
document.querySelector('#logline p')!.textContent = pitch
reels.forEach((reel, j) => {
  const o = new Option(reel.title, String(j))
  chapter.add(o)
  const part = document.createElement('article')
  part.id = 'act-' + (j + 1)
  part.style.setProperty('--color', reel.color)
  part.innerHTML =
    '<header><h2>' +
    reel.title +
    '</h2><span>' +
    stamp(reel.start * fps, false) +
    ' – ' +
    stamp(reel.end * fps, false) +
    ' &nbsp; / &nbsp; ' +
    reel.meter +
    '</span></header>'
  el('pages').append(part)
  const go = document.createElement('a')
  go.href = '#' + part.id
  go.textContent = reel.title
  el('chapters').append(go)
  cues
    .filter((c) => c.reel === j)
    .forEach((c) => {
      const row = document.createElement('section')
      row.innerHTML =
        '<button title="Go to storyboard"><img loading="lazy" src="' +
        c.still +
        '" alt="' +
        c.name +
        '"><span>' +
        pad(c.index + 1) +
        '</span></button>' +
        '<div><small>' +
        stamp(c.start) +
        ' · ' +
        c.mode +
        '</small><h3>' +
        c.name +
        '</h3><p>' +
        c.picture +
        '</p></div><div class="notes"><p><b>Camera</b> ' +
        c.lens +
        '</p><p><b>Sound</b> ' +
        c.sound +
        '</p>' +
        '<a href="/fight/?frame=' +
        heroFrame(c) +
        '">Open frame ' +
        heroFrame(c) +
        ' <i data-lucide="arrow-up-right"></i></a></div>'
      row.querySelector('button')!.onclick = () => toShot(c.index)
      part.append(row)
    })
})
concepts.forEach((c, j) => {
  const card = document.createElement('figure')
  card.innerHTML =
    '<button class="plate"><img loading="lazy" src="' +
    c.src +
    '" alt="' +
    c.alt +
    '"><i data-lucide="maximize"></i></button>' +
    '<figcaption><div><span>PAGE ' +
    pad(j + 1) +
    '</span><h2>' +
    c.name +
    '</h2></div><button title="Go to storyboard">Shot ' +
    pad(c.shot) +
    ' <i data-lucide="arrow-up-right"></i></button></figcaption>'
  const [a, b] = card.querySelectorAll('button')
  a.onclick = () => openProof(j)
  b.onclick = () => toShot(c.shot - 1)
  el('prints').append(card)
})
createIcons({
  icons: {
    AudioLines,
    ArrowUpRight,
    Braces,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Download,
    Link2,
    Maximize,
    Music2,
    Package,
    Pause,
    Play,
    SkipBack,
    SkipForward,
    Video,
    Volume2,
    VolumeX,
    X,
    ZoomIn,
    ZoomOut,
  },
  attrs: { 'aria-hidden': 'true' },
})
function setView(page: View) {
  pause()
  view = page
  for (const b of views) {
    const active = b.dataset.view === view
    b.setAttribute('aria-pressed', String(active))
    el(b.dataset.view!).hidden = !active
  }
  record()
  if (page === 'cut') center()
}
for (const button of views) button.onclick = () => setView(button.dataset.view as View)
function center() {
  const b = frames[index]
  if (b) rail.scrollLeft = b.offsetLeft - (rail.clientWidth - b.offsetWidth) * 0.5
}
function seek(f: number, force = false) {
  frame = bounded(f, length - 1)
  const c = atFrame(frame)
  text('time', stamp(frame, false))
  scrub.value = String(frame)
  el('track').style.setProperty('--now', (100 * frame) / (length - 1) + '%')
  if (c.index === index && !force) return
  frames[index]?.removeAttribute('aria-current')
  index = c.index
  frames[index].setAttribute('aria-current', 'true')
  image.src = c.still
  image.alt = c.picture
  const part = reels[c.reel]
  el('scene').style.setProperty('--color', part.color)
  text('wave', part.title + '  /  BOARD ' + pad(index + 1))
  text('heading', c.name)
  text('at', stamp(c.start) + ' – ' + stamp(c.end))
  text('angle', c.mode)
  text('ratio', c.ratio === 16 / 9 ? '16:9' : c.ratio.toFixed(2) + ':1')
  text('action', c.picture)
  text('lens', c.lens)
  text('music', c.sound)
  text('counter', pad(index + 1) + ' / ' + cues.length)
  link('open').href = '/fight/?frame=' + heroFrame(c)
  chapter.value = String(c.reel)
  btn('prev').disabled = index === 0
  btn('next').disabled = index === cues.length - 1
  center()
  record()
  const preload = new Image()
  if (index < cues.length - 1) preload.src = cues[index + 1].still
}
function jump(j: number) {
  pause()
  seek(cues[bounded(j, cues.length - 1)].start)
}
function pause() {
  ++serial
  audio.pause()
  cancelAnimationFrame(timer)
  playing = false
  toggle('play', false, 'Play with score')
}
function tick(t: number) {
  if (!playing) return
  const f = quiet ? ((t - anchor) * fps) / 1000 + base : audio.currentTime * fps
  seek(f)
  if (f >= length - 1 || (audio.ended && !quiet)) {
    seek(length - 1)
    pause()
    return
  }
  timer = requestAnimationFrame(tick)
}
async function play() {
  if (playing) return pause()
  if (frame >= length - 1) seek(0)
  const current = ++serial
  playing = true
  toggle('play', true, 'Pause')
  if (!quiet) {
    audio.muted = muted
    audio.currentTime = frame / fps
    try {
      await audio.play()
    } catch {
      if (current !== serial) return
      quiet = true
      say('Sound is unavailable. Playing the boards in silence.')
    }
  }
  if (current !== serial) return
  base = frame
  anchor = performance.now()
  tick(anchor)
}
btn('play').onclick = play
scrub.oninput = () => {
  pause()
  seek(scrub.valueAsNumber)
}
btn('sound').onclick = () => {
  audio.muted = muted = !muted
  toggle('sound', muted, muted ? 'Unmute score' : 'Mute score')
}
btn('prev').onclick = () => jump(index - 1)
btn('next').onclick = () => jump(index + 1)
btn('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(address())
    say('Shot link copied')
  } catch {
    window.prompt('Copy', address())
  }
}
chapter.onchange = () => {
  pause()
  seek(reels[+chapter.value].start * fps)
}
function magnify(value: boolean) {
  zoom = value
  el('proof').classList.toggle('zoom', value)
  toggle('enlarge', zoom, value ? 'Zoom out' : 'Zoom in')
}
function openProof(j: number) {
  pause()
  const print = view === 'art'
  proof = bounded(j, (print ? concepts : cues).length - 1)
  const c = cues[proof]
  const panel = print ? concepts[proof] : { name: c.name, alt: c.picture, src: c.still }
  text('caption', pad(proof + 1) + '  /  ' + panel.name)
  const large = el<HTMLImageElement>('sheet')
  large.src = panel.src
  large.alt = panel.alt
  link('download').href = panel.src
  if (!print) seek(c.start)
  magnify(false)
  if (!dialog.open) dialog.showModal()
  document.body.classList.add('proof')
  el('proof').scrollTo(0, 0)
  btn('left').disabled = proof === 0
  btn('right').disabled = proof === (print ? concepts : cues).length - 1
  record()
}
btn('enlarge').onclick = el('sheet').onclick = () => magnify(!zoom)
btn('still').onclick = () => openProof(index)
btn('close').onclick = () => dialog.close()
btn('left').onclick = () => openProof(proof - 1)
btn('right').onclick = () => openProof(proof + 1)
dialog.onclose = () => {
  document.body.classList.remove('proof')
  record()
}
el('proof').onclick = (e) => {
  if (e.target === el('proof')) dialog.close()
}
document.addEventListener('keydown', (e) => {
  if (
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.target instanceof HTMLSelectElement ||
    e.target instanceof HTMLInputElement
  )
    return
  const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
  if (dialog.open) {
    if (dir) {
      openProof(proof + dir)
      e.preventDefault()
    }
    return
  }
  if (view !== 'cut') return
  if (dir) jump(index + dir)
  else if (e.key === ' ') play()
  else if (e.key.toLowerCase() === 'm') btn('sound').click()
  else if (e.key.toLowerCase() === 'f') openProof(index)
  else return
  e.preventDefault()
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause()
})
seek(frame, true)
if (query.has('sheet')) {
  setView('art')
  openProof(Number(query.get('sheet')) - 1)
} else if (query.get('view') === 'art' || query.get('view') === 'script')
  setView(query.get('view') as View)
else setView('cut')
