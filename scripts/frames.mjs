import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { batches, planFrames } from './plan.ts'
import { cues, length as fightFrames } from '../src/battle/story.ts'

const options = {
  ...Object.fromEntries(
    [
      'scene',
      'shot',
      'from',
      'to',
      'step',
      'view',
      'follow',
      'ratio',
      'size',
      'out',
      'provider',
      'timeout',
      'budget-usd',
      'gpu',
      'workers',
      'format',
      'chunk',
      'shutter',
    ].map((name) => [name, { type: 'string' }]),
  ),
  ...Object.fromEntries(
    ['kit', 'modal', 'resume', 'debug', 'trace', 'check', 'probe', 'dry-run', 'submit', 'help'].map(
      (name) => [name, { type: 'boolean' }],
    ),
  ),
}
const { values: flags } = parseArgs({ options })
const home = homedir()
function pythonFor(provider) {
  if (process.env.RGPU_PYTHON) return process.env.RGPU_PYTHON
  const mod = provider === 'modal' ? 'modal' : provider === 'hf' ? 'huggingface_hub' : ''
  if (!mod) return 'python3'
  // The host may have separate system and user Python installations.
  for (const name of ['python3', 'python3.14', 'python3.13', 'python3.12', 'python3.11']) {
    const r = spawnSync(name, ['-c', 'import ' + mod], { stdio: 'ignore' })
    if (r.status === 0) return name
  }
  return 'python3'
}

async function runSequence(plan, output) {
  const format = flags.format ?? (flags.debug ? 'jpg' : plan.to === plan.from ? 'png' : 'webm')
  if (!['jpg', 'png', 'mp4', 'webm'].includes(format)) throw Error('Use jpg, png, mp4 or webm.')
  const video = ['mp4', 'webm'].includes(format)
  if (video && (plan.step !== 1 || plan.width % 2 || plan.height % 2))
    throw Error('Video requires contiguous frames and even dimensions.')
  if (flags.submit && flags['dry-run']) throw Error('Choose either --submit or --dry-run.')
  if (flags.check)
    throw Error(
      'For repeated-frame checks use npm run review -- --frames 2177,2517 --check. The Modal renderer automatically verifies clip timestamps and image checksums.',
    )
  const dir = await mkdtemp(path.join(tmpdir(), 'spring-st-'))
  try {
    const take = path.join(dir, 'take.json')
    const shutter = Number(flags.shutter ?? 0)
    if (!Number.isFinite(shutter) || shutter < 0 || shutter > 360 || (shutter && plan.project.trace.on))
      throw Error('Use a shutter from 0 to 360 degrees without --trace.')
    const chunk = Number(flags.chunk ?? (video ? 12 : 3))
    if (!Number.isInteger(chunk) || chunk < 1 || chunk > 120)
      throw Error('Use 1 to 120 frames per chunk.')
    await writeFile(
      take,
      JSON.stringify({ ...plan, quality: flags.debug ? 'balanced' : 'cinema', format, chunk, shutter }),
    )
    const args = [
      'scripts/modal/sequence.py',
      take,
      '--gpu',
      flags.gpu ?? (flags.debug ? 'A10' : 'RTX-PRO-6000'),
      '--out',
      output,
      '--workers',
      flags.workers ?? 'auto',
    ]
    if (flags.timeout !== undefined) args.push('--timeout', flags.timeout)
    if (flags.resume) {
      if (!flags.out) throw Error('Use --out with the previous take directory when resuming.')
      args.push('--resume')
    }
    if (flags.submit) args.push('--submit', '--budget-usd', flags['budget-usd'] ?? '0')
    const result = spawnSync(pythonFor('modal'), args, {
      stdio: 'inherit',
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
    })
    if (result.error) throw result.error
    process.exitCode = result.status ?? 1
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
function driver() {
  const roots = process.env.REAL_GPU_KIT
    ? [process.env.REAL_GPU_KIT]
    : [
        '.codex/skills/real-gpu-bisect-kit',
        '.agents/skills/real-gpu-bisect-kit',
        'codex/swiss-knife-skills/real-gpu-bisect-kit',
      ].map((p) => path.join(home, p))
  const script = roots
    .map((r) => path.join(r, 'scripts/rented-gpu/gpu-run.py'))
    .find((p) => existsSync(p))
  if (!script) throw Error('Set REAL_GPU_KIT to the real-gpu-bisect-kit directory.')
  return script
}

async function runKit(plan) {
  const provider = flags.provider ?? 'modal'
  if (provider !== 'modal') throw Error('This project runs visual work on Modal. Use --provider modal.')
  const budget = Number(flags['budget-usd'] ?? (flags.submit ? 0 : 3))
  if (flags.submit && flags['dry-run']) throw Error('Use --submit only for a live cloud request.')
  if (!(Number.isFinite(budget) && budget > 0))
    throw Error('A cloud submission needs an explicit positive --budget-usd.')
  const preview = !!flags['dry-run'] || !flags.submit
  const temp = await mkdtemp(path.join(tmpdir(), 'spring-st-'))
  try {
    const args = [
      driver(),
      flags.probe ? 'probe' : 'batch',
      '--provider',
      provider,
      '--out-dir',
      flags.out ?? 'renders/gpu',
      '--timeout',
      flags.timeout ?? (flags.probe ? '3m' : '5m'),
      '--budget-usd',
      String(budget),
      '--parallel',
      '1',
      '--name',
      flags.probe ? 'probe' : 'spring-st',
    ]
    args.push('--flavor', 'l4x1')
    if (preview) args.push('--dry-run', '--list-files')
    if (plan) {
      const spec = path.join(temp, 'jobs.json'),
        take = path.join(temp, 'take.json')
      const jobs = batches(plan)
      await writeFile(spec, JSON.stringify({ name: 'spring-st', jobs }))
      await writeFile(take, JSON.stringify(plan))
      args.push(
        '--root',
        'dist',
        '--require',
        'index.html,take.json,scripts/browser.mjs,scripts/render.mjs',
        '--overlay',
        'scripts/browser.mjs:scripts/browser.mjs',
        '--overlay',
        'scripts/render.mjs:scripts/render.mjs',
        '--overlay',
        take + ':take.json',
        spec,
      )
    }
    const python = pythonFor(provider)
    // Verify the actual NVIDIA renderer inside Chromium before taking frames.
    const result = spawnSync(python, args, {
      stdio: 'inherit',
      env: {
        ...process.env,
        PYTHONDONTWRITEBYTECODE: '1',
        PW_CORE: path.resolve('node_modules/playwright-core'),
      },
    })
    if (result.error) throw result.error
    process.exitCode = result.status ?? 1
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

async function main() {
  if (flags.help) {
    console.log(`npm run frames -- [--scene fight|pressure | --shot file.json | --view block|street|subway] [--follow npc-19]
  [--from N --to N --step N] [--size 1920] [--ratio 16:9] [--trace] [--out DIR]
npm run gpu -- [same frame options] [--provider modal] [--timeout 5m] [--probe]
npm run modal -- [frame options] [--format webm|mp4|png|jpg] [--gpu RTX-PRO-6000|A10|L40S|L4|T4]
  [--workers auto|1..10] [--chunk 12] [--shutter 180] [--timeout SECONDS] [--debug] [--resume --out DIR]
  Fight timeouts scale with the shots, shutter and worker count.
  Cloud defaults to an offline dry run. A live job requires --submit --budget-usd N.
  npm run review -- --frames 2517,2541 --check prepares isolated 1080p stills on Modal.`)
    return
  }
  if (!flags.kit && ['provider', 'probe'].some((k) => k in flags))
    throw Error('Use npm run gpu for provider options.')
  if (
    !flags.modal &&
    ['gpu', 'workers', 'resume', 'format', 'chunk', 'shutter', 'debug'].some((k) => k in flags)
  )
    throw Error('Use npm run modal for sequence options.')
  if (
    !flags.kit &&
    !flags.modal &&
    ['timeout', 'budget-usd', 'dry-run', 'submit'].some((k) => k in flags)
  )
    throw Error('Use npm run gpu or npm run modal for cloud options.')
  if (flags.kit && flags.modal) throw Error('Choose one renderer.')
  if (flags.probe) return runKit(null)
  if (flags.scene && !['pressure', 'fight'].includes(flags.scene)) throw Error('Unknown scene')
  if (flags.scene && ['shot', 'view', 'follow', 'ratio', 'trace'].some((k) => k in flags))
    throw Error('This scene is an authored 16:9 sequence. Use --from/--to/--size to select frames.')
  const shot = flags.shot ? JSON.parse(await readFile(flags.shot, 'utf8')) : undefined
  const size = flags.size ?? (flags.debug ? '1280' : '1920')
  const length = flags.scene === 'fight' ? fightFrames : 1080
  const cut = flags.scene
    ? {
        ...planFrames({ size }).project,
        length,
        fps: 60,
        end: length - 1,
        start: 0,
        ratio: '16:9',
        frame: 0,
      }
    : shot
  const plan = planFrames({ ...flags, size }, cut)
  if (flags.scene) plan.scene = flags.scene
  if (flags.scene === 'fight') plan.cuts = cues.map((c) => c.start)
  if (flags.kit) return runKit(plan)
  const output = flags.out ?? path.join('renders', new Date().toISOString().replaceAll(':', '-'))
  return runSequence(plan, output)
}
main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
