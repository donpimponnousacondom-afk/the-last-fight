// Pick a single exact NVIDIA frame per shot, then archive the camera and
// acting marks beside it. Reuse an existing review directory for a recut.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { cues, pad, heroFrame } from '../src/battle/story.ts'

const { values } = parseArgs({
  options: {
    ...Object.fromEntries(
      ['out', 'source', 'shots', 'workers', 'gpu', 'budget-usd', 'timeout'].map((name) => [
        name,
        { type: 'string' },
      ]),
    ),
    submit: { type: 'boolean' },
  },
})
const dest = 'public/story'
const out = path.resolve(
  values.source ??
    values.out ??
    path.join('renders/boards', new Date().toISOString().replaceAll(':', '-')),
)
const selection = values.shots ? values.shots.split(',').map((s) => cues[Number(s) - 1]) : cues
if (selection.some((c) => !c) || new Set(selection).size !== selection.length)
  throw Error('Choose distinct valid shot numbers')
const frames = selection.map(heroFrame)
if (values.source && values.submit) throw Error('Supply an existing review or submit a new one.')
if (!values.source) {
  const args = [
    '-B',
    'scripts/modal/review.py',
    '--frames',
    frames.join(','),
    '--out',
    out,
    '--workers',
    values.workers ?? '3',
    '--gpu',
    values.gpu ?? 'A10',
    '--timeout',
    values.timeout ?? '170',
    '--check',
  ]
  if (values.submit) args.push('--submit', '--budget-usd', values['budget-usd'] ?? '0')
  const result = spawnSync(process.env.RGPU_PYTHON ?? 'python3.14', args, { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
  if (!values.submit) process.exit(0)
}
const json = async (file) => JSON.parse(await readFile(file, 'utf8'))
const summary = await json(path.join(out, 'summary.json'))
const source = await json(path.join(out, 'cameras.json'))
const cameras = values.shots ? await json(path.join(dest, 'cameras.json')) : []
const writes = []
for (const cue of selection) {
  const frame = heroFrame(cue),
    pose = source.find((v) => v.frame === frame)
  const report = summary.workers.find((w) => w.job.frames.includes(frame))
  const gpu = report?.result.info.renderer
  if (
    !report?.ok ||
    !/NVIDIA/i.test(gpu) ||
    report.job.scene !== 'fight' ||
    report.job.format !== 'jpg' ||
    !pose ||
    pose.width !== 1920 ||
    pose.height !== 1080
  )
    throw Error('Expected a 1080p NVIDIA battle frame at ' + frame)
  const bytes = await readFile(path.join(out, String(frame).padStart(4, '0') + '.jpg'))
  if (createHash('sha256').update(bytes).digest('hex') !== pose.sha256)
    throw Error('Image changed at ' + frame)
  if (!report.result.poses.some((p) => p.frame === frame && p.sha256 === pose.sha256))
    throw Error('Bad worker report at ' + frame)
  const { shot, focus, blur, actors, sha256 } = pose
  if (
    !shot ||
    ![...shot.position, ...shot.target, shot.fov, shot.roll, focus, blur].every(Number.isFinite)
  )
    throw Error('Bad camera at ' + frame)
  cameras[cue.index] = {
    id: cue.index + 1,
    frame,
    shot,
    focus,
    blur,
    actors: actors.filter((a) => a.visible !== false),
    sha256,
    renderer: gpu,
  }
  writes.push([path.join(dest, pad(cue.index + 1) + '.jpg'), bytes])
}
await mkdir(dest, { recursive: true })
for (const [file, bytes] of writes) await writeFile(file, bytes)
await writeFile(path.join(dest, 'cameras.json'), JSON.stringify(cameras, null, 2) + '\n')
console.log('Installed', selection.length, 'verified panels with exact camera marks.')
