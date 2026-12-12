import { readFile, mkdir, writeFile, rm, copyFile, readdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { profiles, actions, cycle } from '../src/battle/company.ts'
import { relics } from '../src/battle/relics.ts'
import { contacts } from '../src/cast/vehicle-take.ts'
import { signature } from '../src/cast/take.ts'

const dir = 'renders/kit'
const file = (f) => path.join(dir, f)
async function put(f, content) {
  await mkdir(path.dirname(file(f)), { recursive: true })
  await writeFile(file(f), content)
}
const json = (f, value) => put(f, JSON.stringify(value, null, 2) + '\n')
const copy = async (from, to = from) => {
  await mkdir(path.dirname(file(to)), { recursive: true })
  await copyFile(from, file(to))
}
await rm(dir, { recursive: true, force: true })
const pkg = JSON.parse(await readFile('package.json', 'utf8'))
const { typescript, '@types/three': declarations } = pkg.devDependencies
await json('package.json', {
  name: 'last-fight-cast',
  version: '1.0.0',
  private: true,
  type: 'module',
  exports: './index.ts',
  scripts: { check: 'tsc --noEmit' },
  dependencies: { three: pkg.dependencies.three },
  devDependencies: { typescript, '@types/three': declarations },
})
await json('tsconfig.json', {
  compilerOptions: {
    target: 'ES2023',
    module: 'ESNext',
    moduleResolution: 'Bundler',
    allowJs: true,
    strict: true,
    types: [],
    skipLibCheck: true,
    noEmit: true,
    verbatimModuleSyntax: true,
  },
  include: ['index.ts', 'src', 'examples'],
})
// The guide is the source of each example. Ship and check the same code
// an artist copies, using only the public entry point of the unpacked kit.
const guide = await readFile('docs/prop-kit.md', 'utf8')
await put('README.md', guide)
const examples = []
for (const [, name, source] of guide.matchAll(
  /^```ts\r?\n\/\/ (examples\/[a-z-]+\.ts)\r?\n([\s\S]*?)^```/gm,
)) {
  assert(!examples.includes(name), 'Duplicate example ' + name)
  await put(name, source)
  examples.push(name)
}
await copy('public/three-license.txt', 'notices/three-license.txt')
await copy('public/shots/vehicles.bin', 'motion/vehicles.bin')
const base = 'https://the-last-fight.vercel.app'
const cast = Object.entries(profiles).map(([role, profile]) => ({
  role,
  ...profile,
  defaultGear: signature[role],
  thumbnail: 'roster/' + role + '.png',
  cutout: 'roster/' + role + '-full.png',
  preview: base + '/cast/?role=' + role + '&frame=42',
}))
const props = relics.map((item) => ({
  ...item,
  cutout: 'gear/' + item.id + '.png',
  preview: base + '/cast/?role=' + item.wave + '&gear=' + item.id + '&frame=48',
}))
const models = ['bus', 'taxi', 'cat', 'mail'].map((model, i) => ({
  model,
  cutout: 'roster/' + model + '.png',
  preview: base + '/cast/?model=' + model + '&frame=' + [108, 201, 156, 114][i],
}))
const taxi = contacts.map(({ title }, i) => ({
  id: i + 1,
  part: title,
  preview: base + '/cast/?model=taxi&variant=' + (i + 1) + '&frame=201',
}))
// Require every listed view, including both portrait sizes. Unrelated
// images in public/ never belong in the download.
const images = [...cast.map((c) => c.thumbnail), ...[...cast, ...props, ...models].map((c) => c.cutout)]
for (const image of images) await copy('public/' + image, image)
await json('catalog.json', {
  title: 'The Last Fight',
  fps: 60,
  units: 'metres',
  examples,
  cast,
  props,
  models,
  taxi,
  actions: actions.map((action) => ({
    action,
    seconds: cycle[action],
    preview: base + '/cast/?role=hero&move=' + action + '&frame=' + Math.round(30 * cycle[action]),
  })),
})
const exclude = new Set([
  'evacuation.ts',
  'scenery.ts',
  'panel-renderer.ts',
  'story.ts',
  'marks.ts',
  'fixtures.ts',
])
for (const name of (await readdir('src/battle')).sort()) {
  if (!exclude.has(name) && name.endsWith('.ts')) await copy('src/battle/' + name)
}
for (const name of [
  'drape',
  'dye',
  'patterns',
  'solve',
  'sampling',
  'surface',
  'fray',
  'span',
  'direction',
])
  await copy('src/silk/' + name + '.ts')
for (const relative of [
  'arrival/contour.ts',
  'arrival/cutline.ts',
  'review/chrono.ts',
  'action/platform-damage.ts',
  'action/mortar.ts',
  'action/motion.ts',
  'action/poses.ts',
  'action/support-load.ts',
])
  await copy('src/' + relative)
await put(
  'src/diorama/construction.js',
  `export function seededRandom(state=21){
  return () => (state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296
}
`,
)
await put('src/diorama/paths.js', 'export const halfTrack=.794, halfWheelbase=1.359, tireRadius=.336\n')
await put('src/studio/tracks.ts', 'export type Vec3=[number,number,number]\n')
await put(
  'index.ts',
  `export * from './src/battle/company'
export * from './src/battle/performer-frame'
export * from './src/action/motion'
export * from './src/action/poses'
export {supportLoad} from './src/action/support-load'
export {runPhase, runStride, samplePose, proportions, ease} from './src/battle/cast-motion'
export * from './src/battle/relics'
export * from './src/battle/arcade-gear'
export type {CrownWear} from './src/battle/relic-red'
export * from './src/battle/hand'
export * from './src/battle/rescue'
export * from './src/battle/miniatures'
export * from './src/battle/pressure'
export * from './src/battle/crush'
export * from './src/battle/motor'
export * from './src/battle/fleet'
export * from './src/battle/landings'
export * from './src/battle/ironwork'
export * from './src/battle/lens'
export * from './src/battle/taxi-damage'
export * from './src/battle/facade-damage'
export * from './src/battle/peel'
export * from './src/silk/direction'
export * from './src/silk/patterns'
export * from './src/silk/solve'
export * from './src/silk/surface'
export {tornWeave, cuts as tearCount} from './src/silk/fray'
export * from './src/silk/span'
export * from './src/arrival/contour'
export type {Iris} from './src/arrival/cutline'
export * from './src/action/platform-damage'
export * from './src/review/chrono'
export type {Action,Role,Blend,RigPose} from './src/battle/cast-motion'
export type {Vec3} from './src/studio/tracks'

export const signature = ${JSON.stringify(signature, null, 2)} as const
`,
)
execFileSync('node_modules/.bin/tsc', ['-p', dir], { stdio: 'inherit' })
const module = await import(path.resolve(dir, 'index.ts'))
for (const role of module.roles) {
  const model = module.performer(role)
  const cloth = module.dress(
    model,
    module.makeTake(role, () => ({ action: 'idle', phase: 0.25, wind: 0.7 }), 0.41),
  )
  cloth.seek(0.3)
  if (role === 'hero') {
    const sign = module.makeSign(model)
    if (!sign.sample(10.3).toArray().every(Number.isFinite) || !sign.hand.visible)
      throw Error('The hand seal is missing')
    sign.dispose()
  }
  model.wardrobe(module.signature[role])
  cloth.seek(0.125)
  const snapshot = module.performerFrame(model)
  if (!Object.values(snapshot.joints).flat().every(Number.isFinite))
    throw Error('Missing socket positions')
  for (const id of signature[role]) if (!snapshot.powers.includes(id)) throw Error('Missing ' + id)
  for (const { id, socket, wave } of props) {
    if (wave !== role) continue
    const item = model.equip(id)
    if (socket !== 'head') model.present(socket, 0.62, 0.4, -0.3)
    assert.equal(module.performerFrame(model).equipment[socket], id)
    const positions = item.body.children[0].geometry.getAttribute('position')
    assert(
      positions.count > 0 && positions.array.every(Number.isFinite),
      'Empty or invalid drawing ' + id,
    )
  }
  if (role === 'hero') {
    const from = module.silhouette('gather'),
      to = module.silhouette('high')
    model.pose(0.38, 'leap', 0.38, 0, undefined, module.bridge(from, to, 0.38))
  }
  cloth.dispose()
  model.dispose()
}
const bus = module.makeBus('crush')
bus.pose(0.153, 0.09)
bus.pose(2, 1)
bus.pose(0, 0)
bus.dispose()
const bank = module.readMotor(Uint8Array.from(await readFile(file('motion/vehicles.bin'))).buffer)

// Exercise the two documented studies with the shipped meshes. A pinned
// solver node by itself doesn't prove the final smooth cape still touches.
const { createRun } = await import(path.resolve(dir, 'examples/run.ts'))
const running = createRun()
running.seek(60)
const wrist = () => module.performerFrame(running.lead).joints.right
const atOne = wrist()
assert(atOne.every(Number.isFinite))
running.seek(120)
assert(wrist()[0] > atOne[0] + 3, 'Runner stopped moving')
running.seek(60)
assert.deepEqual(wrist(), atOne)
running.dispose()

const { createCape } = await import(path.resolve(dir, 'examples/cape.ts'))
const pinned = createCape(),
  free = createCape(false)
function hem(study, frame) {
  study.silk.seek(frame / 60)
  const { position, fray } = study.silk.group.children[0].geometry.attributes
  const [x, y, z] = study.pin
  let gap = Infinity
  for (let i = 0; i < position.count; i++) {
    assert(position.getZ(i) >= -0.31001, 'Cape penetrated the wall')
    gap = Math.min(gap, Math.hypot(position.getX(i) - x, position.getY(i) - y, position.getZ(i) - z))
  }
  return { gap, torn: fray.array.some((v) => v > 0), vertices: position.array.slice() }
}
const held = hem(pinned, 60)
assert(held.gap < 0.03 && !held.torn && hem(free, 60).gap > 0.12, 'Missing cape catch')
const released = hem(pinned, 96)
assert(released.gap > 0.2 && released.torn, 'Missing cape release or tear')
assert.deepEqual(hem(pinned, 30).vertices, hem(free, 30).vertices, 'Premature snag')
assert.deepEqual(hem(pinned, 60), held, 'Cape did not rewind')
assert.deepEqual(hem(pinned, 96), released, 'Torn cape changed on replay')
pinned.dispose()
free.dispose()
console.log(
  'Verified the running stride, cape catch, tear, release and reverse seeks in',
  examples.join(', '),
)
console.log(
  'Kit smoke test passed for',
  module.roles.length,
  'roles,',
  props.length,
  'designs,',
  images.length,
  'PNGs, M6 and',
  bank.events.length,
  'collision cues.',
)
await mkdir('public/downloads', { recursive: true })
execFileSync(
  'python3',
  [
    '-c',
    `from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import hashlib
root=Path("renders/kit")
files=sorted(i for i in root.rglob("*") if i.is_file())
checks="".join(hashlib.sha256(i.read_bytes()).hexdigest()+"  "+i.relative_to(root).as_posix()+"\\n" for i in files)
(root/"SHA256SUMS").write_text(checks)
with ZipFile("public/downloads/cast-kit.zip","w") as archive:
 for f in files+[root/"SHA256SUMS"]:
  entry=ZipInfo("last-fight-cast/"+f.relative_to(root).as_posix(), (2026,1,1,0,0,0))
  entry.external_attr=0o100644<<16
  archive.writestr(entry,f.read_bytes(),compress_type=ZIP_DEFLATED,compresslevel=8)
`,
  ],
  { stdio: 'inherit' },
)
