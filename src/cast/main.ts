import { contacts } from './vehicle-take'
import {
  ArrowRightLeft,
  ArrowUpRight,
  Blend,
  Clapperboard,
  Download,
  Link2,
  Minus,
  Pause,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Scan,
  StepBack,
  StepForward,
  Wind,
  Zap,
  createIcons,
} from 'lucide'
import { mountHeader } from '../review/shell'
import { sealControl } from '../review/seal-control'
import { actions, roles, profiles, type RelicId } from '../battle/company'
import type { Action, Role } from '../battle/cast-motion'
import { relics } from '../battle/relics'
import { makeBench, type Model, type Camera } from './stage'
import { defaultFocus, signature, captions, special, inBattle, type Wardrobe, type Cue } from './take'
import './main.css'

mountHeader('cast')
createIcons({
  icons: {
    ArrowRightLeft,
    ArrowUpRight,
    Blend,
    Clapperboard,
    Download,
    Link2,
    Minus,
    Pause,
    Play,
    Plus,
    Radio,
    RotateCcw,
    Scan,
    StepBack,
    StepForward,
    Wind,
    Zap,
  },
  attrs: { 'aria-hidden': 'true' },
})
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const input = (id: string) => el<HTMLInputElement>(id)
const btn = (id: string) => el<HTMLButtonElement>(id)
const canvas = el<HTMLCanvasElement>('figure'),
  stage = el('stage')
const move = el<HTMLSelectElement>('move'),
  rate = el<HTMLSelectElement>('rate')
const air = input('air'),
  power = input('power'),
  timeline = input('frame')
const link = el<HTMLAnchorElement>('open')
const params = new URLSearchParams(location.search)
const seal = sealControl(params, () => {
  // The fingers are still closed during the first half of this study.
  // Cut to the hold once, then allow any detail frame in it to be compared.
  seek(frame < 190 || frame > 239 ? 213 : frame)
  link.href = seal.apply(new URL(link.href)).href
})
const avatar: Record<Role, string> = {
  hero: 'Red Scarf',
  white: 'White',
  yellow: 'Yellow',
  blue: 'Blue',
  red: 'Red',
}
const take: Record<Role, number> = { hero: 534, white: 1377, yellow: 1951, blue: 4356, red: 5207 }
const props = {
  bus: {
    name: 'M6 bus',
    frame: 2544,
    caption:
      'A pressure wave caves in the roof. Follow the crease through the window posts, then watch the chassis settle on its springs. Scrub back to inspect first contact.',
  },
  taxi: {
    name: 'Yellow cab',
    frame: 2177,
    caption:
      'Each cab takes the first footfall on its roof. The second impact bends a different part of each body. Here the hubs stay attached so you can inspect the suspension.',
  },
  cat: {
    name: 'Pip',
    frame: 930,
    caption:
      'The cat taps the window and curls its tail. The same pane detaches from the fourth floor and survives the collapse.',
  },
  mail: {
    name: 'Collection box',
    frame: 1070,
    caption: 'A little wobble, a bounce on one corner and a final delivery from the white scouts.',
  },
}
const selected = (ids: readonly string[], v: string | null) => ids.find((x) => x === v)
const bounded = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
function numeric(k: string, def: number, a: number, b: number) {
  const n = Number(params.get(k))
  return params.has(k) && Number.isFinite(n) ? bounded(n, a, b) : def
}
const focus = (id: RelicId) => relics.find((v) => v.id === id)!
const ids = relics.map((x) => x.id)
function loadout(role: Role): Wardrobe {
  return {
    role,
    action: 'idle',
    mode: 'cycle',
    items: [...signature[role]],
    energy: 0,
    wind: 100,
    focus: defaultFocus[role],
  }
}
function insert(item: RelicId) {
  state.items = state.items.filter((v) => focus(v).socket !== focus(item).socket)
  state.items.push(item)
}
const state: Wardrobe = loadout((selected(roles, params.get('role')) ?? 'hero') as Role)
state.action = (selected(actions, params.get('move')) ?? 'idle') as Action
state.wind = numeric('wind', 100, 0, 185)
state.energy = numeric('energy', 0, 0, 100)
state.mode = (selected(Object.keys(captions), params.get('mode')) ?? 'cycle') as Cue
if (
  Object.values(special).includes(state.mode as (typeof special)[Role]) &&
  state.mode !== special[state.role]
)
  state.mode = 'cycle'
if (params.has('gear')) {
  state.items = []
  for (const item of params.get('gear')!.split(',')) {
    const id = selected(ids, item) as RelicId | undefined
    if (id) {
      insert(id)
      state.focus = id
    }
  }
}
state.focus = (selected(ids, params.get('focus')) ?? state.focus) as RelicId
let model = (selected(Object.keys(props), params.get('model')) ?? 'cast') as Model
let variant = Math.round(numeric('variant', 5, 1, 5)) - 1
const zone = el<HTMLSelectElement>('variant')
contacts.forEach(({ title }, i) => zone.add(new Option('0' + (i + 1) + ' · ' + title, String(i))))
zone.onchange = () => {
  variant = Number(zone.value)
  view = normal()
  rebuild(frame, playing)
}
const normal = (): Camera =>
  model === 'taxi'
    ? { yaw: contacts[variant].yaw, pitch: contacts[variant].pitch, scale: 1.088 }
    : {
        yaw: model === 'cast' ? 0.091 : model === 'bus' ? 0.549 : 0.214,
        pitch: model === 'cast' ? 0.07 : 0.194,
        scale: 1.04,
      }
let view: Camera = normal()
view.yaw = numeric('yaw', view.yaw, -360, 360)
view.pitch = numeric('pitch', view.pitch, -1.23, 1.35)
view.scale = numeric('zoom', view.scale, 0.47, 3.8)
let bench: ReturnType<typeof makeBench> | undefined
let badgeTimer = 0
function notice(msg: string) {
  const badge = el('badge')
  badge.hidden = false
  badge.textContent = msg
  clearTimeout(badgeTimer)
  badgeTimer = window.setTimeout(() => (badge.hidden = true), 2210)
}
let count = 1,
  frame = 0,
  playing = false,
  trace = params.has('trace'),
  base = 0,
  start = 0,
  lastDraw = -1,
  request = 0,
  dirty = false
let rateValue = 1,
  pending = 0
function slider(field: HTMLInputElement) {
  field.style.setProperty('--value', (100 * Number(field.value)) / Number(field.max) + '%')
}
function output() {
  timeline.value = String(frame)
  el('index').textContent = String(frame).padStart(3, '0') + ' / ' + String(count - 1).padStart(3, '0')
  slider(timeline)
  btn('prev').disabled = frame === 0
  btn('next').disabled = frame === count - 1
}
function refresh() {
  dirty = true
  if (!request) request = requestAnimationFrame(tick)
}
let fence: WebGLSync | null = null
function draw() {
  if (!bench) return
  const gl = bench.renderer.getContext() as WebGL2RenderingContext
  if (fence) {
    if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) return
    gl.deleteSync(fence)
    fence = null
  }
  const density = Math.min(window.devicePixelRatio, 1.75, 1680 / Math.max(1, stage.clientWidth))
  const w = Math.max(2, Math.round(stage.clientWidth * density)),
    h = Math.max(2, Math.round(stage.clientHeight * density))
  bench.draw(frame, w, h, view, { trace, sealAngle: seal.value })
  fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  gl.flush()
  output()
  dirty = false
  lastDraw = frame
}
function tick(t: number) {
  request = 0
  if (playing) {
    const f = Math.max(0, base + Math.floor((t - start) * 0.06 * rateValue))
    const loop = model === 'cast' && state.mode === 'cycle' && !['fall', 'rise'].includes(state.action)
    frame = loop ? f % count : Math.min(count - 1, f)
    if (!loop && f >= count - 1) play(false)
  }
  if (lastDraw !== frame || dirty) draw()
  if (!request && bench && (dirty || lastDraw !== frame || playing))
    request = requestAnimationFrame(tick)
}
function play(go: boolean) {
  playing = go && !!bench
  if (playing) {
    if (frame === count - 1) frame = 0
    start = performance.now()
    base = frame
  }
  const p = btn('play')
  p.querySelectorAll('svg').forEach((svg, j) => svg.toggleAttribute('hidden', j !== (playing ? 1 : 0)))
  p.setAttribute('aria-label', playing ? 'Pause' : frame === count - 1 ? 'Replay' : 'Play')
  if (!request) request = requestAnimationFrame(tick)
}
function seek(n: number) {
  play(false)
  frame = Math.round(bounded(n, 0, count - 1))
  refresh()
}
function adjustZoom(factor: number) {
  view.scale = bounded(view.scale * factor, 0.47, 3.8)
  refresh()
}
const choose = (role: Role) => {
  Object.assign(state, loadout(role))
  model = 'cast'
  view = normal()
  rebuild()
}
const buttons = roles.map((role) => {
  const b = document.createElement('button')
  b.style.setProperty('--tag', profiles[role].color)
  b.title = profiles[role].name
  b.innerHTML = '<img src="/roster/' + role + '.png" alt=""><span>' + avatar[role] + '</span>'
  b.onclick = () => choose(role)
  el('roster').append(b)
  return b
})
const propChoices = Object.entries(props).map(([id, p]) => {
  const b = document.createElement('button')
  b.innerHTML = '<img src="/roster/' + id + '.png" alt="">' + p.name
  b.onclick = () => {
    model = id as Model
    view = normal()
    rebuild()
  }
  el('props').append(b)
  return b
})
for (const action of actions) {
  move.add(new Option(action[0].toUpperCase() + action.slice(1), action))
}
function changeItem(id: RelicId) {
  const had = state.items.includes(id)
  state.focus = id
  if (had) state.items = state.items.filter((v) => v !== id)
  else insert(id)
  if (state.mode === 'pass' || state.mode === special[state.role]) state.mode = 'cycle'
  rebuild(Math.min(frame, count - 1), playing)
}
const items = relics.map((item) => {
  const button = document.createElement('button')
  button.title = item.name + ' · ' + item.socket
  button.setAttribute('aria-label', item.name)
  button.style.setProperty('--item', profiles[item.wave].color)
  button.innerHTML = '<img src="/gear/' + item.id + '.png" alt="">'
  button.onclick = () => changeItem(item.id)
  el('rack').append(button)
  return button
})
const events = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-mode]'))
function trigger(mode: Cue) {
  if (!(mode in captions)) return
  if ((mode === 'launch' || mode === 'rescue' || mode === 'cross') && special[state.role] !== mode)
    return
  state.mode = mode
  if (mode === 'pass' || mode === special[state.role]) view = normal()
  rebuild()
}
function ui() {
  const active = model === 'cast'
  const profile = profiles[state.role]
  const item = focus(state.focus)
  const equipped = state.items.includes(state.focus)
  const passing = state.mode === 'pass'
  const signatureMode = special[state.role]
  const isSpecial = state.mode === signatureMode
  btn('special').dataset.mode = signatureMode
  btn('special').querySelector('span')!.textContent = captions[signatureMode]
  const asset = model === 'cast' ? null : props[model]
  const title = asset?.name ?? (passing ? 'Handoff' : profile.name)
  el('name').textContent = title
  document.title = title + ' · The Last Fight'
  el('rank').textContent = asset
    ? 'Set piece'
    : passing
      ? profiles[state.role === 'hero' ? item.wave : state.role].name + ' → Red Scarf'
      : profile.rank + '  /  ' + state.role
  el('cast-tab').hidden = !active
  el('model-tab').hidden = active
  link.href =
    '/fight/?frame=' +
    (asset?.frame ??
      (isSpecial
        ? inBattle[state.role]
        : state.mode === 'ascend' && state.role === 'hero'
          ? 5613
          : take[state.role]))
  const crossing = active && state.mode === 'cross'
  seal.show(crossing)
  if (crossing) link.href = seal.apply(new URL(link.href)).href
  el('contact-zone').hidden = model !== 'taxi'
  el('damage-marks').hidden = model !== 'taxi' && model !== 'bus'
  zone.value = String(variant)
  if (model === 'taxi') link.href = '/fight/?frame=' + [2302, 2290, 2275, 2259, 2177][variant]
  if (asset) el('prop-text').textContent = asset.caption
  el('fighters').setAttribute('aria-pressed', String(active))
  el('models').setAttribute('aria-pressed', String(!active))
  document.documentElement.style.setProperty('--accent', asset ? '#fac683' : profile.color)
  buttons.forEach((v, i) => {
    if (active && roles[i] === state.role) v.setAttribute('aria-current', 'true')
    else v.removeAttribute('aria-current')
  })
  propChoices.forEach((b, j) => b.setAttribute('aria-pressed', String(model === Object.keys(props)[j])))
  items.forEach((v, i) => {
    v.setAttribute('aria-pressed', String(state.items.includes(relics[i].id)))
    v.toggleAttribute('data-focus', state.focus === relics[i].id)
  })
  events.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === state.mode)))
  el('slot').textContent =
    { left: 'Left hand', right: 'Right hand', core: 'Core', back: 'Back', head: 'Forehead' }[
      item.socket
    ] +
    ' · ' +
    profiles[item.wave].rank
  el('item-title').textContent = item.name
  el('about').textContent = item.description
  el('equipped').textContent = state.items.length + ' / 3'
  btn('clear').disabled = !state.items.length
  el<HTMLImageElement>('item').src = '/gear/' + item.id + '.png'
  const download = el<HTMLAnchorElement>('download')
  download.href = '/gear/' + item.id + '.png'
  download.download = item.id + '.png'
  download.querySelector('span')!.textContent = 'Download ' + item.name
  el('fit').textContent = equipped ? 'Remove' : 'Equip'
  el('cue').querySelector('span')!.textContent = asset
    ? 'Miniature'
    : state.mode === 'cycle'
      ? move.options[actions.indexOf(state.action)].text
      : captions[state.mode]
  if (passing) btn('pass').lastChild!.textContent = ' Return to fighter'
  else btn('pass').lastChild!.textContent = ' Pass to Red Scarf'
  move.value = state.mode === 'cycle' ? state.action : ''
  if (state.mode !== 'cycle') {
    if (move.options.length === actions.length) move.add(new Option('Movement…', ''))
    move.options[actions.length].disabled = true
    move.value = ''
  }
  el('trace').setAttribute('aria-pressed', String(trace))
  btn('trace').disabled = false
  power.value = String(state.energy)
  air.value = String(state.wind)
  el('energy').textContent = state.energy + '%'
  el('wind').textContent = state.wind + '%'
  slider(air)
  slider(power)
}
function rebuild(at = 0, go = true) {
  clearTimeout(pending)
  ui()
  if (!bench) {
    el<HTMLImageElement>('fallback').src =
      '/roster/' + (model === 'cast' ? state.role + '-full' : model) + '.png'
    el('fallback').hidden = false
    return
  }
  count = bench.reset(state, model, variant)
  timeline.max = String(count - 1)
  frame = Math.round(bounded(at, 0, count - 1))
  lastDraw = -1
  play(go)
  output()
  refresh()
}
let pointer: { x: number; y: number; yaw: number; pitch: number } | undefined
canvas.onwheel = (e) => {
  e.preventDefault()
  adjustZoom(Math.exp(-e.deltaY * 0.0012))
}
canvas.onpointerdown = (e) => {
  pointer = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch }
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove = (e) => {
  if (!pointer) return
  view.yaw = pointer.yaw + (pointer.x - e.clientX) * 0.009
  view.pitch = bounded(pointer.pitch + (e.clientY - pointer.y) * 0.007, -1.23, 1.35)
  refresh()
}
canvas.onlostpointercapture = canvas.onpointerup = () => (pointer = undefined)
btn('centre').onclick = canvas.ondblclick = () => {
  view = normal()
  refresh()
}
btn('near').onclick = () => adjustZoom(1.19)
btn('less').onclick = () => adjustZoom(1 / 1.19)
btn('trace').onclick = () => {
  trace = !trace
  ui()
  refresh()
  notice(trace ? 'Past in blue · Future in amber' : 'Exposures off')
}
btn('play').onclick = () => play(!playing)
btn('prev').onclick = () => seek(frame - 1)
btn('next').onclick = () => seek(frame + 1)
timeline.oninput = () => seek(timeline.valueAsNumber)
rate.onchange = () => {
  rateValue = Number(rate.value)
  play(playing)
}
events.forEach((b) => (b.onclick = () => trigger(b.dataset.mode as Cue)))
btn('pass').onclick = () => trigger(state.mode === 'pass' ? 'cycle' : 'pass')
btn('fit').onclick = () => changeItem(state.focus)
btn('clear').onclick = () => {
  state.items = []
  if (state.mode === 'pass' || state.mode === special[state.role]) state.mode = 'cycle'
  rebuild(frame, playing)
}
btn('models').onclick = () => {
  model = 'bus'
  view = normal()
  rebuild()
}
btn('fighters').onclick = () => {
  model = 'cast'
  view = normal()
  rebuild()
}
btn('prop-play').onclick = () => rebuild()
for (const [i, name] of ['before', 'buckled', 'settled'].entries()) {
  btn('mark-' + name).onclick = () => seek((model === 'taxi' ? [0, 201, 321] : [0, 108, 348])[i])
}
move.onchange = () => {
  state.action = move.value as Action
  trigger('cycle')
}
air.oninput = power.oninput = () => {
  state.wind = air.valueAsNumber
  state.energy = power.valueAsNumber
  slider(air)
  slider(power)
  el('energy').textContent = state.energy + '%'
  el('wind').textContent = state.wind + '%'
  clearTimeout(pending)
  pending = window.setTimeout(() => rebuild(frame, playing), 95)
}
function address() {
  const u = new URL('/cast/', location.href)
  const q = u.searchParams
  for (const [k, v] of Object.entries({
    role: state.role,
    mode: state.mode,
    move: state.action,
    wind: state.wind,
    energy: state.energy,
    gear: state.items.join(','),
    focus: state.focus,
    model,
    frame,
    yaw: view.yaw,
    pitch: view.pitch,
    zoom: view.scale,
  }))
    q.set(k, String(v))
  if (model === 'taxi') q.set('variant', String(variant + 1))
  if (model === 'cast' && state.mode === 'cross') seal.apply(u)
  if (trace) q.set('trace', '1')
  return u.href
}
btn('share').onclick = async () => {
  const url = address()
  try {
    await navigator.clipboard.writeText(url)
    notice('Pose link copied')
  } catch {
    prompt('Pose link', url)
  }
}
btn('still').onclick = () => {
  if (!bench) return
  play(false)
  const asset = bench.draw(frame, 2048, 1536, view, { transparent: true, sealAngle: seal.value })
  const a = document.createElement('a')
  a.download = (model === 'cast' ? state.role : model) + '-' + String(frame).padStart(3, '0') + '.png'
  a.href = asset.toDataURL()
  a.click()
  refresh()
}
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLSelectElement || e.ctrlKey || e.altKey || e.metaKey) return
  const key = e.key.toLowerCase(),
    amount = e.shiftKey ? 10 : 1
  if (key === ' ') play(!playing)
  else if (key === 'arrowleft' || key === ',') seek(frame - amount)
  else if (key === 'arrowright' || key === '.') seek(frame + amount)
  else if (key === 'c') btn('trace').click()
  else if (key === 'r') btn('centre').click()
  else if (Number(key) > 0 && Number(key) < 6) choose(roles[Number(key) - 1])
  else return
  e.preventDefault()
})
new ResizeObserver(refresh).observe(stage)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) play(false)
})
try {
  bench = makeBench(canvas)
} catch {
  notice('Static view · WebGL 2 unavailable')
}
const playOnLoad = !params.has('frame') && !matchMedia('(prefers-reduced-motion: reduce)').matches
rebuild(numeric('frame', 0, 0, 600), playOnLoad)
Object.assign(window, {
  wardrobe: {
    seek,
    address,
    state: () => ({
      frame,
      count,
      playing,
      trace,
      sealAngle: seal.value,
      variant: variant + 1,
      view: { ...view },
      ...structuredClone(bench?.summary()),
    }),
    choose,
    trigger,
    draw,
  },
})
