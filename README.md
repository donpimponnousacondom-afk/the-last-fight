# The Last Fight

A sticker with a crimson scarf steps off the 6 train. All he wants is to get home to his cat. The city has other plans.

**[Download the film · 1080p60 · 559 MB](https://github.com/donpimponnousacondom-afk/the-last-fight/releases/download/v1.0.0/The-Last-Fight-1080p60.mp4)** · [Smaller MP4 · 93 MB](https://github.com/donpimponnousacondom-afk/the-last-fight/releases/download/v1.0.0/The-Last-Fight-1080p60-review.mp4) · [Play the interactive scene](https://the-last-fight.vercel.app/fight/)

[![Six crimson tails above the broken Spring Street model at frame 5848. Open the film release.](public/story/31.jpg)](https://github.com/donpimponnousacondom-afk/the-last-fight/releases/tag/v1.0.0)

**Last Stop, Home** is a 118-second continuous take. Three.js draws the flat fighters and the 3D miniature on the same timeline. The camera, cloth, vehicles, collapsing facades and original stereo score share a clock of 60 frames per second. Both MP4s contain all 7,080 frames and ten chapters.

The film contains rapid flashes and strong camera motion. [Turn off impact flashes in the interactive scene](https://the-last-fight.vercel.app/fight/?impact=0). Some bright lighting and camera motion remain.

## Watch, inspect or rebuild

- **Watch offline.** The [viewing copy](film/The-Last-Fight-1080p60-review.mp4) is in the checkout. Load [Frames.srt](film/review/Frames.srt) as optional subtitles to identify any frame. The [release](https://github.com/donpimponnousacondom-afk/the-last-fight/releases/tag/v1.0.0) includes the higher-bitrate film, soundtrack and production studies.
- **Inspect a frame.** Open [F3167](https://the-last-fight.vercel.app/fight/?contact=3137&frame=3167&panel=camera&impact=0&cloth=1) and press **,** or **.** to step through the cape catching on the fire escape. Press **C** for chronophotography. The [frame index](film/motion/frames.csv) records the camera, hero position, sound marks and original PNG digest for every frame.
- **Explore the source.** [Spring Street editor](https://the-last-fight.vercel.app/) · [Cast](https://the-last-fight.vercel.app/cast/) · [Storyboard](https://the-last-fight.vercel.app/story/) · [Film files and production data](film/README.md) · [Source credits](THIRD_PARTY.md)

For the browser project, use Node 25.9.0 and npm. The score and vehicle trajectories are included. From the repository root, run the following and open the printed development URL with `/fight/` appended on a WebGL 2 machine.

```sh
npm ci
npm run dev
```

For the offline film, [follow the render instructions](docs/rendering.md#full-film). `npm run render:film` prints the production plan for free. `npm run verify:film` checks the included MP4 and the published animation records locally with Python 3 and FFmpeg.

## Review marks

| View | What to check |
| --- | --- |
| [Arrival editor](https://the-last-fight.vercel.app/?move=arrival&studio=camera) · [original film](https://the-last-fight.vercel.app/watch/) | Train arrival, step down, pause, gust, exit and precise camera controls |
| [Cloth study](https://the-last-fight.vercel.app/pressure/?frame=565) | Motion transfer, cape drag and the rescue |
| [F1368](https://the-last-fight.vercel.app/fight/?contact=1368&panel=camera&frames=1) · [F1428](https://the-last-fight.vercel.app/fight/?contact=1428&panel=camera&frames=1) | White hands off Twin Moons and Third Rail. Step through the airborne intervals to change ownership. |
| [F1641](https://the-last-fight.vercel.app/fight/?frame=1641) · [F1693](https://the-last-fight.vercel.app/fight/?frame=1693) · [F1761](https://the-last-fight.vercel.app/fight/?frame=1761) | Ten bounds on the forty real steps from the platform to Lafayette Street |
| [F1919](https://the-last-fight.vercel.app/fight/?frame=1919) · [F1944](https://the-last-fight.vercel.app/fight/?contact=1944&panel=camera&frames=1) · [F1971](https://the-last-fight.vercel.app/fight/?frame=1971) | Three Yellow interceptions in succession, with the two black sticks and three ivory sections moving independently |
| [F2177](https://the-last-fight.vercel.app/fight/?frame=2177) · [taxi viewer](https://the-last-fight.vercel.app/cast/?model=taxi&variant=5&frame=201) | Fifth roof landing and the cocked beacon |
| [F2517](https://the-last-fight.vercel.app/fight/?frame=2517) · [F2630](https://the-last-fight.vercel.app/fight/?frame=2630&panel=camera) · [M6 viewer](https://the-last-fight.vercel.app/cast/?model=bus&frame=108) | Buckling frame, glass, suspension rebound, two rescue crews |
| [F3038](https://the-last-fight.vercel.app/fight/?frame=3038&panel=camera) · [F3137](https://the-last-fight.vercel.app/fight/?frame=3137) · [F3154](https://the-last-fight.vercel.app/fight/?contact=3154&panel=camera) · [F3167](https://the-last-fight.vercel.app/fight/?contact=3137&frame=3167&panel=camera&impact=0&cloth=1) · [F3186](https://the-last-fight.vercel.app/fight/?frame=3186) | Blue blocks, the hero plants a palm on the flexing grate, the torn cape snags on the rail and slips free |
| [F3383](https://the-last-fight.vercel.app/fight/?frame=3383) · [F3412](https://the-last-fight.vercel.app/fight/?contact=3412&panel=camera) · [F3707](https://the-last-fight.vercel.app/fight/?contact=3707&panel=camera) | The hero ducks under three silver streaks. His palm takes his weight, then his heel comes down as the camera passes the crowd. |
| [F3866](https://the-last-fight.vercel.app/fight/?frame=3866) · [F3888](https://the-last-fight.vercel.app/fight/?frame=3888) · [isolated pose](https://the-last-fight.vercel.app/cast/?role=hero&mode=cross&frame=213) | Contact spark and a 22.5° crossing with the upright index in front |
| [F4038](https://the-last-fight.vercel.app/fight/?frame=4038) · [F4480](https://the-last-fight.vercel.app/fight/?frame=4480) | Street plates lift, the circle clears and the last Blue is hauled away |
| [F4269](https://the-last-fight.vercel.app/fight/?contact=4269&panel=camera&frames=1) · [F4320](https://the-last-fight.vercel.app/fight/?contact=4320&panel=camera&frames=1) | Blue checks the first motion. A planted second contact sends the captain across the street. |
| [F4559](https://the-last-fight.vercel.app/fight/?frame=4559) · [F4560](https://the-last-fight.vercel.app/fight/?contact=4560&panel=camera&frames=1) · [F4652](https://the-last-fight.vercel.app/fight/?frame=4652) | The glint on the pavement motivates the turn from Blue to Red across the chapter marker. |
| [F5044](https://the-last-fight.vercel.app/fight/?frame=5044) · [F5651](https://the-last-fight.vercel.app/fight/?frame=5651) | Damage on the return to the station and the six-tail release |
| [F6935](https://the-last-fight.vercel.app/fight/?frame=6935) · [cast viewer](https://the-last-fight.vercel.app/cast/?role=red&mode=launch&frame=139) | Red leaves the tabletop and his crown tumbles separately |
| [F6962](https://the-last-fight.vercel.app/fight/?frame=6962) · [F6986](https://the-last-fight.vercel.app/fight/?frame=6986) · [score](https://the-last-fight.vercel.app/sound/last-stop.m4a) | The last fragment lands, Pip taps the glass and the train fades out |

### Controls

In the battle, press **Space** to play, **,** or **.** to move one frame and **Shift** with either to move ten. **C** toggles chronophotography, **T** opens the camera inspector, **L** loops the active shot, **R** restores the authored camera and **H** hides the controls. Click a shot to jump to it. Drag to orbit, Shift-drag to pan and scroll to dolly. The inspector accepts exact position, target, roll, vertical FOV and focus blur. The share button preserves the frame, camera override, selected resolution, impact setting and any visible cloth guides. A link from a prepared loop opens the same 1080p frame in live view.

The inspector has 65 action marks. Use **[** and **]** to step between them. The 1.5-second loop starts 36 frames before the selected moment and plays through 53 frames after it. **Play every frame** waits for each GPU draw and pauses the score. Turn it off for music and real-time playback. Wrist labels open the live prop model in a new tab. At the hand close-up, the angle slider adjusts the crossing in half degrees.

For a motion check, open a mark and choose **Prepare loop**. The browser draws all 90 exposures once into GPU memory. Play the silent loop at speed or scrub one frame at a time. **Esc** restores the live camera. The [window exchange](https://the-last-fight.vercel.app/fight/?contact=3137&panel=camera&impact=0) and [the final hit](https://the-last-fight.vercel.app/fight/?contact=6853&panel=camera&impact=0) are good places to check the silhouette with the impact pass disabled.

The fight API’s `window.lastFight.actor()` returns the active cast for the displayed frame. The index is stable within its cast pool. Hidden actors are omitted so earlier seeks cannot leak stale transforms. Each entry includes `joints` with head, torso centre and both wrists in world metres. Read `equipment` for current socket ownership, including catches and drops. For the complete index, [shots.json](public/downloads/shots.json) contains the live camera for every board and the contact review links.

In the Spring Street editor, **1**, **2** and **3** select block, street and platform. **T** opens the editor. Select a character, train or car to freeze, shift, follow or retime it. **K** records a key. **I** and **O** set the shot range. Save the project JSON to keep camera and actor tracks. The fight inspector is for shot overrides. The authored fight blocking lives in the source.

At the [fire escape](https://the-last-fight.vercel.app/fight/?contact=3137&frame=3167&panel=camera&impact=0&cloth=1), use **Rail clearance → Points** to locate the closest scarf and cape vertices on each frame. The millimetres measure the smallest gap to the rail’s collision surface toward the street. That surface bridges the gaps between bars so a fast fold cannot pass through one between frames. The optional `steelGap` reading measures the actual ironwork where it lies directly behind the cloth. The amber diamond appears when the upper trim reaches the padded hook. The mint point follows the lower tip, with its height relative to the moving outer corner of the grating. The guides stay out of captures. The same set-space measurements in metres are available through `lastFight.state().cloth` in the live drawing and the prepared loop.

## Working in the project

Run `npm ci`, `npm run build` and `npm test`. The current toolchain uses Node 25, Three.js r186 and Vite. The numerical tests exercise geometry, constraint solves, repeat seeking, camera marks, crew exits and effect timing. `npm run test:modal` checks the range planner without booking a GPU.

The [Modal renderer](scripts/modal) uses Chromium with ANGLE on NVIDIA Vulkan. It verifies WebGL 2, floating-point targets and MSAA before drawing. The required [NVIDIA preload](scripts/modal/gpu_preload.cjs) ships in this repo. A funded render needs Python 3.14, the [pinned Modal package](scripts/modal/requirements.txt) and your own Modal login. See [the render guide](docs/rendering.md#full-film) for setup, cost controls and resuming a take.

These commands **only print plans** by default.

```sh
npm run review -- --frames 3835,3866,3888,3913 --workers 2 --check
npm run test:browser
npm run bench:fight
npm run boards -- --shots 19,20,21,22,23
npm run modal -- --scene fight --from 3866 --to 3866 --format png --workers 1
```

Actual GPU work requires `--submit --budget-usd AMOUNT`. The gate covers the maximum estimated worker compute at the requested timeout. The invoice can include startup, memory and transfers. Keep the sum of all concurrent workers at or below ten. A10 is the default for stills. The sequence tool can distribute ranges, resume a partially completed job, verify the frame and camera log and check decoded timestamps. The frame range on a capture command includes both endpoints. Storyboard shot ends are exclusive.

Use `npm run bench:fight` for synchronized 1080p measurements over five effects-heavy shots. It samples individual frames with and without a three-sample 180° shutter. It does not encode or save a movie. See [measurements](docs/rendering.md) for timing and cost context.

### Rebuild the deliverables

- `npm run vehicles` bakes the 240 Hz Rapier trajectories and collision log into [vehicles.bin](public/shots/vehicles.bin). Run this before rebuilding the score if contact timing changes.
- `npm run score` writes the stereo mix and [119 sound cues](public/sound/cues.json). Each cue records its zero-based 48 kHz sample and the first 60 Hz frame at or after the event, matching the inspector. The mix uses Python 3, NumPy, SciPy, FFmpeg and the pinned CC0 samples listed in [samples.json](scripts/score/samples.json). The local WAV master goes in `renders/score`.
- `npm run catalog` prepares the two transparent asset sheets as individual PNGs on Modal. `npm run kit` packages the assets, motion data, source and usage notes. It type-checks and exercises the extracted modules.
- `npm run boards -- --source PATH --shots 22` reuses a matching Modal review folder with its camera log, worker record and checksummed JPEG. Omit the selection for a complete set. `npm run book` checks the camera and image pairs, writes the script and JSON and lays out the PDF with FFmpeg and uv. Every shot panel links to the live camera.

[Storyboard PDF](public/downloads/storyboard.pdf) · [Script](public/downloads/last-stop.md) · [Shot data](public/downloads/shots.json) · [Asset kit](public/downloads/cast-kit.zip) · [Kit guide](docs/prop-kit.md) · [Score](public/sound/last-stop.m4a)

### Source map

- [Studio API](src/studio/api.ts) exposes `window.lastFight` with frame seeking, camera keys, actor tracks and motion samples in metres. The [fight controller](src/action/main.ts) exposes its own inspection and capture API at the same name.
- [The edit](src/battle/story.ts) gives every shot its bounds, view, picture and audio notes. [Show](src/action/show.ts) keeps state across continuous moves and poses the geometry at arbitrary times.
- [Cast](src/battle/company.ts) provides five roles, five attachment slots and twelve swappable arcade props. [Hand](src/battle/hand.ts) draws the seal at the live wrist. [Silk](src/silk/solve.ts) solves the featured garments at 120 Hz. The distant crowd uses deterministic secondary motion.
- [M6](src/battle/bus-frame.ts) integrates yielding frame members. [Cab damage](src/battle/crush.ts) samples an inelastic lattice and [the pileup](scripts/pileup.ts) couples it to chassis and released wheels. Vehicle, masonry, tile and fabric responses combine targeted simulations with authored timing. The models are tuned to the staged impacts in this film.
- [Facade](src/battle/facade-damage.ts), [station](src/action/platform-damage.ts) and [street](src/action/rupture.ts) share damage history across shots. [The score](scripts/score/last_stop.py) follows contacts and changes in tempo.

The 3D frames are generated by the scene code. The illustrated early concept boards are kept separately in the storyboard. See [source acknowledgements](THIRD_PARTY.md) before redistribution.
