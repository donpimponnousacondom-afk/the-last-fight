# Rendering The Last Fight

The live take runs from frame 0 through 7079 at 60 fps. All camera, rig and cloth sampling uses absolute time. The 36 boards are bookmarks within the take. The 65 action marks in [the review index](../public/downloads/shots.json) include exact times, exposed frames and reversible 90-frame loops.

## Review on Modal

Use an A10 for isolated checks. For long batches where delivery time matters most, the RTX PRO 6000 was fastest in the tests below. Keep all simultaneous jobs together under the ten-GPU cap. The sequence planner chooses up to ten workers automatically, with smaller groups for short ranges.

The fixed review environment uses a 1920 × 1080 canvas, WebGL 2, ANGLE on Vulkan, floating-point targets and MSAA. The worker rejects software rasterizers before rendering. The [real-gpu-bisect-kit preload for this production](../scripts/modal/gpu_preload.cjs) is included. These examples print a plan without renting GPUs.

```sh
npm run review -- --frames 1368,1693,1944,3138,3186,4319,4320,4559,4560 --workers 3 --check
npm run review -- --frames 2172,2276,2405,2509,2781,3137,3156,3186 --clean --workers 2 --check
npm run review -- --frames 3888,3915,5620,6935 --format png --shutter 180 --workers 2 --check
npm run test:browser -- --set all
npm run bench:fight
```

For a funded job append `--submit --budget-usd AMOUNT` using the calculated timeout allowance. Treat this allowance as an estimate for the workers. Container startup, service charges, transfer and storage can change the invoice.

The still reviewer writes the frame, camera, focus, active cast, joints and image digest. During the fire escape exchange it also saves the rail readings under `cloth` in `cameras.json`. Look for the upper trim catching near F3143, the hanging corner below the deck at F3167 and the release by F3199. The `gap` is measured in metres from the same collision surface the cloth solver uses. The optional `steelGap` measures iron directly behind the cloth. At F3156 the scarf fits between bars so only the surface reading is present for that scarf.

With `--check` each worker goes back to its first frame after its last one and compares the image, pose and any cloth readings. Use several different poses per worker. A JPG tests the delivered preview. A lossless PNG also detects small differences that can disappear during compression. The shutter angle sets the maximum exposure during travel. The renderer averages three samples in linear light and finishes on the exact centre pose. On the first frame of a registered hit it exposes that drawing once. It then opens the shutter over eleven frames as the camera recoils. The cut to the title at F7008 always uses a single exposure to keep the previous image out of the black field. Use a shutter angle of zero to inspect an entire motion without blur.

The desktop test runs the playback controls, frame stepping, camera, gear inspector, contact loop, exposure overlays, cast viewer, pressure study and storyboard on NVIDIA hardware. Local `npm test` only evaluates geometry and timing.

## Full film

The [release](https://github.com/donpimponnousacondom-afk/the-last-fight/releases/tag/v1.0.0) is ready to watch. To inspect the work offline, open the [included viewing copy](../film/The-Last-Fight-1080p60-review.mp4). The repository includes all source assets and baked data needed by the renderer. The 7,080 PNG captures are regenerated during the render.

### Prepare a checkout

These commands were tested on Linux with Node 25.9.0, npm 11, Python 3.14 and FFmpeg 7.1.5. Install FFmpeg and ffprobe on the host. The finishing script uses the `libx264` encoder and `zscale` filter. Allow around 25 GiB of free space for a full take. The shader work happens on Modal and the host encodes the resulting PNGs.

```sh
git clone https://github.com/donpimponnousacondom-afk/the-last-fight.git
cd the-last-fight
npm ci
python3.14 -m venv .venv-modal
. .venv-modal/bin/activate
python -m pip install -r scripts/modal/requirements.txt
npm run verify:film
npm run render:film
```

`verify:film` decodes the included MP4, checks every timestamp and compares the embedded AAC with the stereo score. It also checks the frame, subtitle, pose and sound records. `render:film` builds the site and prints a dry run. These commands do not start a GPU.

### Rent GPUs and finish the film

Run `modal setup` if you have no Modal profile. Use your own credentials and keep them outside the checkout. The worker receives a selection of built assets and render scripts. It checks NVIDIA WebGL 2 before opening the scene. The optional `REAL_GPU_KIT` environment variable selects a separate installation of the same preload. Leave it unset to use the included one.

**The first command below starts paid GPU work.** Read the dry-run estimate first. The example allows $6.85 of estimated worker compute at the configured timeout. The tool rejects an insufficient amount. The estimate excludes charges such as startup, data transfer and storage. It is not a billing limit.

```sh
npm run render:film -- --submit --budget-usd 6.85
npm run encode:film
npm run verify:film -- renders/The-Last-Fight-1080p60.mp4 --take renders/take
```

The production preset uses a 180° maximum shutter, ten RTX PRO 6000 workers, ranges of twelve PNGs and a 660-second worker timeout. See the [complete preset](../package.json) and the [actual capture plan](../film/motion/plan.json). If a render is interrupted, repeat the paid command with `--resume`. Completed ranges are verified before reuse. A completed take stays in `renders/take`. To start a different take use `npm run modal` with a fresh `--out` path.

The [finisher](../scripts/finish.py) makes an H.264 High MP4 with BT.709 colour, the original 48 kHz stereo AAC packets and ten chapters. The output is `renders/The-Last-Fight-1080p60.mp4`. For a lower-bandwidth copy from the same frames, run the following command.

```sh
python3 scripts/finish.py renders/take renders/The-Last-Fight-1080p60-review.mp4 --compact
```

Upload and render timing from the original job appear in [the render report](../film/motion/render.json). Drawing and transferring 590 ranges took 192 seconds after setup. The job took 255 seconds including checksum verification, before MP4 encoding. The worker log estimates $1.91 in compute for this take.

### Verify a small range

To try a short section, run the following dry plan. To execute it, add `--submit --budget-usd AMOUNT` using the printed estimate. Once the images arrive, compare against the original with `npm run verify:film -- --take renders/orbit`.

```sh
npm run modal -- --scene fight --size 1920 --from 3912 --to 4103 --format png --gpu RTX-PRO-6000 --shutter 180 --workers 1 --chunk 12 --timeout 150 --out renders/orbit
```

The comparison checks the camera and focus, visible cast joints, cloth readings and the freshly downloaded image digests. It also counts byte-identical PNGs against [the original frames](../film/motion/frames.csv). Pixel values can vary with GPU, browser, driver and drawing order. The original film and its checksums remain available even if a future renderer differs.

Load [Frames.srt](../film/review/Frames.srt) as external subtitles to see each shot name and zero-based frame number. For example, pause on F3167 and open the [corresponding camera](https://the-last-fight.vercel.app/fight/?frame=3167&panel=camera). Regenerate the track with `python3 scripts/frame_track.py renders/Frames.srt`.

## Timing study

The [measurement file](render-times.json) lists the GPUs, raw samples, frame numbers, rate assumptions and statistics for the December 12 development build. Choreography has changed since the study. Re-run the benchmark on the exact approved build before estimating a final delivery time.

Each battle entry reports median milliseconds per synchronous draw, first at one sample and then at a 180° shutter. Three runs used six frames per section per exposure, for 90 samples of each exposure per GPU. The benchmark includes the browser draw and a synchronization readback. It excludes browser setup, output encoding, stitching and download.

| Battle section | RTX PRO 6000 | L40S | A10 |
| --- | ---: | ---: | ---: |
| M6 collapse | 72.30 / 103.90 | 103.45 / 195.15 | 120.85 / 152.00 |
| Hand close-up | 28.45 / 60.65 | 56.80 / 134.65 | 61.10 / 121.85 |
| Domain expansion | 56.65 / 116.60 | 101.20 / 237.65 | 107.25 / 215.25 |
| Six tails | 82.20 / 120.85 | 123.70 / 208.10 | 140.75 / 236.60 |
| City lift | 33.05 / 80.25 | 68.15 / 182.15 | 68.50 / 124.15 |
| Pooled median | 51.60 / 93.00 | 80.90 / 192.35 | 96.75 / 152.00 |

For cost, use mean draw time. The right columns multiply the measured mean by 1,000 draws and the assumed hourly cost of that worker, including its CPU and memory. The figures cover rendering only. Check [Modal pricing](https://modal.com/pricing) before booking.

| GPU | Assumed USD/h | Mean ms, single / shutter | USD per 1,000 single | USD per 1,000 shutter |
| --- | ---: | ---: | ---: | ---: |
| RTX PRO 6000 | 3.6432 | 90.19 / 96.16 | 0.0913 | 0.0973 |
| L40S | 2.2432 | 124.15 / 188.26 | 0.0774 | 0.1173 |
| A10 | 1.2432 | 128.86 / 171.00 | 0.0445 | 0.0591 |

## Why batch size matters

A separate baseline used the [unoccupied diorama camera move](benchmark-shot.json) before the combat layers were added. Values below are milliseconds per frame, using the median of three worker means. JPEG, PNG and VP9 include the respective output paths.

| GPU | 720p draw | 720p JPEG | 1080p draw | 1080p PNG | 1080p VP9 |
| --- | ---: | ---: | ---: | ---: | ---: |
| RTX PRO 6000 | 8.263 | 33.058 | 9.363 | 135.124 | 23.573 |
| L40S | 12.727 | 38.539 | 14.906 | 142.776 | 29.813 |
| A10 | 15.892 | 37.595 | 13.857 | 142.756 | 32.010 |
| L4 | 26.840 | 72.660 | 30.506 | 240.198 | 62.960 |

In a 120-frame baseline run on the RTX PRO 6000, one worker took 23.42 seconds. With ten requested workers, five picked up work before the queue emptied and the run took 22.44 seconds. Provisioning can dominate these small reviews. Batch multiple frames into one warmed process and reserve wide parallelism for substantial ranges.

A sequence run checkpoints completed ranges. Resumption checks the source build and GPU type before reusing them. The joins verify frame counts, dimensions, cadence and decoded timestamps. The frame bounds of command-line exports are inclusive. The end frame in a storyboard interval is exclusive.
