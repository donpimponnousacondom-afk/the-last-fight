# Last Stop, Home

The [high-quality MP4](https://github.com/donpimponnousacondom-afk/the-last-fight/releases/download/v1.0.0/The-Last-Fight-1080p60.mp4) and the [viewing copy in this folder](The-Last-Fight-1080p60-review.mp4) use the same 7,080 original frames and the same stereo AAC audio. Both run for 118 seconds at 1920 × 1080 and 60 fps. The larger file preserves more detail during fast movement, rain and bursts of debris.

The film contains rapid flashes and strong camera motion. [The interactive version has an impact-flash switch](https://the-last-fight.vercel.app/fight/?impact=0).

## Find an exact frame

Load [Frames.srt](review/Frames.srt) as an external subtitle track. It displays the frame number and the current shot. For example, [F3167](https://the-last-fight.vercel.app/fight/?contact=3137&frame=3167&panel=camera&impact=0&cloth=1) is 52 seconds and 47 frames in. The interactive camera can stop there, show the cloth measurements and step the action forward or back.

| File | What it contains |
| --- | --- |
| [Frame index](motion/frames.csv) | One row per exposure. Timecode is minutes, seconds and frame number. Positions and focus are in metres. The field of view is vertical. The SHA-256 column identifies the source PNG before video compression. |
| [Pose log](motion/poses.json.gz) | Camera, actor joints, focus, depth blur and available cloth measurements at the centre of each exposure. Use a gzip reader to get a JSON array in frame order. |
| [Capture plan](motion/plan.json) · [render summary](motion/render.json) · [worker manifest](motion/manifest.json.gz) | Exact settings, GPU timings, range assignments, NVIDIA renderer strings, multisampling, poses and checksums from the full job. |
| [Shot ledger](../public/downloads/shots.json) · [sound cues](../public/sound/cues.json) | 36 storyboard sections, 65 review marks and 119 sound events. Each frame spans 800 audio samples at 48 kHz. |
| [Camera and cloth studies](https://github.com/donpimponnousacondom-afk/the-last-fight/releases/download/v1.0.0/The-Last-Fight-studies.zip) | The early camera move, silent arrival, 223 reference JPEGs, 34 inspector views and pre-production measurement logs. |
| [Original arrival](../public/films/red-scarf.mp4) · [shot](arrival/shot.json) · [poses](arrival/poses.json) | The original 18-second train study and its camera and actor data. |

The [render guide](../docs/rendering.md#full-film) explains how to regenerate and check a take. The captured PNG sequences are excluded from Git. The production assets in [public](../public) include the textures and the rendered storyboard stills used by the website.

## Rebuild the score

The [48 kHz stereo WAV](audio/last-stop.wav) is the original uncompressed mix. The [AAC version](../public/sound/last-stop.m4a) plays in the browser and both film exports. The [instrument manifest](../scripts/score/samples.json) identifies the [145 source recordings](audio/vsco2) by note, filename and Git blob hash. A full checkout can rebuild the score without contacting a sample server.

From the repository root, install the Node dependencies with `npm ci`. With Python 3.13 and FFmpeg on the path, run the following in a fresh shell.

```sh
python3.13 -m venv .venv-score
. .venv-score/bin/activate
python -m pip install -r scripts/score/requirements.txt
python scripts/score/library.py
npm run vehicles
npm run score
```

The vehicle bake updates [the collision data](../public/shots/vehicles.bin). The score uses those contacts, writes the WAV and platform effects to `renders/score/`, and updates the AAC and cue list under `public/sound/`. Compare `renders/score/last-stop.wav` with the published WAV to check the mix.

## Verification

Run `npm run verify:film` from the repository root with Python 3.11 or newer, FFmpeg and ffprobe. Use `sha256sum -c film/SHA256SUMS` to check the production data against the published fingerprints. The [release checksums](https://github.com/donpimponnousacondom-afk/the-last-fight/releases/download/v1.0.0/SHA256SUMS) cover the standalone downloads.

See the [source credits](../THIRD_PARTY.md) before redistribution.
