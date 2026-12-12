import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { concepts } from '../src/story/data.ts'
import { beats, contactRange } from '../src/action/review.ts'
import {
  cues,
  pad,
  stamp,
  showTitle,
  length,
  pitch,
  reels,
  heroFrame,
  fps,
} from '../src/battle/story.ts'

const base = 'https://the-last-fight.vercel.app'
const read = async (file) => JSON.parse(await readFile(file, 'utf8'))
const [cameras, score] = await Promise.all([
  read('public/story/cameras.json'),
  read('public/sound/cues.json'),
])
const output = 'public/downloads'
await mkdir(output, { recursive: true })
const shots = []
let section = -1
const lines = [
  '# ' + showTitle,
  '',
  pitch,
  '',
  'The Last Fight  ·  One continuous take  ·  36 boards  ·  1 min 58 sec  ·  60 frames per second',
  '',
  '[Play the storyboard with sound](' +
    base +
    '/story/)  ·  [Inspect the live set](' +
    base +
    '/fight/)  ·  [Download the score](' +
    base +
    '/sound/last-stop.m4a)',
  '',
  'Each board marks a moment in the same camera move. Times use minutes, seconds and frames. Select a title to open that frame on the set.',
]
for (const cue of cues) {
  const { index, start, end, reel, name, mode, picture, lens, sound, still, ratio } = cue
  const frame = heroFrame(cue),
    view = cameras[index],
    id = index + 1
  if (
    view?.id !== id ||
    view.frame !== frame ||
    start > frame ||
    end <= frame ||
    !/NVIDIA/i.test(view.renderer)
  )
    throw Error('Refresh storyboard shot ' + id + ' on Modal. Expected frame ' + frame)
  const image = await readFile(path.join('public', still))
  if (createHash('sha256').update(image).digest('hex') !== view.sha256)
    throw Error('Still changed in shot ' + id)
  const url = base + '/fight/?frame=' + frame
  const marks = score.filter((m) => m.frame >= start && m.frame < end)
  const { shot: camera, actors, blur, focus, renderer, sha256 } = view
  shots.push({
    id,
    start,
    end,
    in: stamp(start),
    out: stamp(end),
    name,
    chapter: reel + 1,
    mode,
    ratio,
    picture,
    lens,
    sound,
    marks,
    keyframe: { frame, url, still, sha256, renderer, camera, blur, focus, actors },
  })
  const contacts = beats.filter((b) => b.frame >= start && b.frame < end)
  const area = reels[reel]
  if (section !== reel) {
    lines.push(
      '',
      '## ' + pad(reel + 1) + ' · ' + area.title,
      '',
      area.meter + '  ·  ' + stamp(area.start * fps) + ' – ' + stamp(area.end * fps),
    )
    section = reel
  }
  lines.push(
    '',
    '### [' + pad(id) + ' · ' + name + '](' + url + ')',
    '',
    stamp(start) + ' – ' + stamp(end) + '  ·  ' + mode + '  ·  Frame ' + frame,
    '',
    picture,
    '',
    '**Camera**  ' + lens,
    '',
    '**Sound**  ' + sound,
  )
  if (contacts.length)
    lines.push(
      '',
      contacts
        .map(
          ({ name, frame }) =>
            '[' +
            name +
            ' · F' +
            frame +
            '](' +
            base +
            '/fight/?contact=' +
            frame +
            '&panel=camera&frames=1)',
        )
        .join('  ·  '),
    )
}
const doc = {
  title: showTitle,
  pitch,
  base,
  format: {
    width: 1920,
    height: 1080,
    fps,
    audioSampleRate: 48000,
    frames: length,
    units: 'metres',
    angles: 'degrees',
    convention:
      'One continuous take. Zero-based frames, exclusive range ends. Vertical FOV. Camera looks from position toward target. Y is up. Actor joints are in world metres. Review and sound marks use the first exposed frame at or after each event. Each sound mark also gives the zero-based sample in the 48 kHz master.',
  },
  reels,
  review: beats.map(({ name, time, frame }) => ({
    name,
    time,
    frame,
    ...contactRange(frame),
    url: base + '/fight/?contact=' + frame + '&panel=camera&frames=1',
  })),
  shots,
  concepts: concepts.map((c) => c.src),
  conceptNotes: concepts,
}
await writeFile(output + '/last-stop.md', lines.join('\n') + '\n')
await writeFile(output + '/shots.json', JSON.stringify(doc, null, 2) + '\n')
console.log(
  'Verified and published the',
  shots.length,
  'shot descriptions, frame checksums, cameras and',
  score.length,
  'sound marks.',
)
