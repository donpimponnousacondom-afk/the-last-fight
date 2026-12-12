# The Last Fight · cast and effects

Start with [catalog.json](catalog.json) for the five performers, twelve animated designs, sixteen actions, four miniature previews and five cab variants. Each entry links to the live cast viewer. The `roster` and `gear` folders contain 26 transparent PNGs, including a portrait and a full figure for each role.

For animation, run `npm install` and `npm run check` in the extracted `last-fight-cast` folder. Import from `index.ts` using a TypeScript bundler. Three.js is the only runtime dependency. The two examples below ship as editable files under `examples` and are included in the type check. The full street, original sedan mesh, station artwork and film timeline live in the main project.

## A running figure with two tails

[examples/run.ts](examples/run.ts) covers a three-second pass. Distance drives the feet. A gust starts just behind the runner and travels through both tails. At 60 frames per second, try frames 55, 60 and 68 to see the response.

```ts
// examples/run.ts
import { Group, Vector3 } from 'three'
import type { DepthTexture, PerspectiveCamera, WebGLRenderer } from 'three'
import { Contour, dress, makeTake, performer, runPhase, type Iris } from '../index'

export function createRun() {
  const ink = new Group()
  const lead = performer('hero')
  ink.add(lead.body)
  const take = makeTake(
    'hero',
    (t) => {
      const x = 3.2 * t
      return {
        action: 'run',
        phase: runPhase(x),
        root: [x, 0, 0],
        wind: 1.17,
        seed: 0.46,
        gusts: [{ start: 0.96, centre: [2.41, 0.32, 0], strength: 1.4 }],
      }
    },
    3,
  )
  const silk = dress(lead, take)
  const edge = new Contour()
  const core = new Vector3()

  function seek(frame: number) {
    const key = silk.seek(frame / 60)
    lead.body.position.fromArray(key.root!)
    return ink
  }

  function draw(
    renderer: WebGLRenderer,
    camera: PerspectiveCamera,
    depth: DepthTexture | null = null,
    iris?: Iris,
  ) {
    const { width, height } = renderer.domElement
    const alpha = renderer.getClearAlpha()
    lead.sockets.core.getWorldPosition(core).applyMatrix4(camera.matrixWorldInverse)
    try {
      renderer.setClearAlpha(0)
      edge.render(renderer, camera, ink, depth, width, height, -core.z, 1, false, 0, iris)
    } finally {
      renderer.setClearAlpha(alpha)
    }
  }

  function dispose() {
    silk.dispose()
    lead.dispose()
    edge.dispose()
  }
  return { lead, seek, draw, dispose }
}
```

1. Create `const shot = createRun()` once. Keep its ink group separate from the opaque scene. Use a perspective camera on the +Z side, looking towards −Z. Y is up. At 1920 × 1080, a 35° camera about 5 m from the runner makes a useful starting view.
2. Call `shot.seek(frame)`, track the runner's X coordinate with the camera and draw the background. Call `shot.draw(renderer, camera)` to composite the outlined figure onto the canvas. For occlusion, supply the background's matching depth texture as the third argument.
3. For an aura, put `shot.lead.aura?.mesh` in a separate effects layer if present and call `shot.lead.light(camera, frame / 60)` before drawing that layer. Call `shot.dispose()` at the end.

## Cloth that catches and releases

In [examples/cape.ts](examples/cape.ts), a cobalt cape brushes a small projection, stretches, tears and slips free. Create `const study = createCape()` once and add `study.blue.body` to your ink group. Call `study.silk.seek(frame / 60)` at each exposure and `study.dispose()` at the end. Compare frames 30, 60, 75 and 96 with `createCape(false)`. Both samples have the same wind and seam animation, so the difference comes from the catch.

```ts
// examples/cape.ts
import { dress, ease, makeTake, performer, type Track, type Vec3 } from '../index'

export function createCape(withPin = true) {
  const blue = performer('blue')
  const pin: Vec3 = [-2.09, 1.26, 0.49]
  const at: Track = (t) => ({
    action: 'brace',
    phase: 0.42,
    wind: 0.87,
    seed: 0.81,
    barrier: { x: 0, z: 1, depth: (_x, _y, z) => Math.max(0, -0.31 - z) },
    snag:
      withPin && t >= 0.55 && t < 1.3
        ? {
            point: pin,
            radius: 0.042,
            open: t < 0.75,
            tension: 1 - ease(1.2, 1.3, t),
          }
        : undefined,
    damage: ease(1.11, 1.51, t),
  })
  const take = makeTake('blue', at, 2)
  const silk = dress(blue, take)
  function dispose() {
    silk.dispose()
    blue.dispose()
  }
  return { blue, pin, take, silk, dispose }
}
```

The point marks the projection on the set. It adds no visible geometry. A snag can begin only when a node in the trailing section of the outer edge comes within `radius` metres while `open` is true. Setting `open` to false keeps an existing catch. Ease `tension` from 1 to 0, then omit `snag` to clear the latch. A distant pin has no effect. If the projecting part of the set disappears, omit `snag` at that time.

| Track control          | What to animate                                                                                                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `root`, `roll`         | Use unmirrored metres for the moving root and radians for roll. Apply the corresponding position and rotation to the displayed body after seeking.                                                                                       |
| `barrier`              | Set a unit horizontal normal `{x, z}` and return a nonnegative penetration distance in metres from `depth(x, y, z)`. The solver and the smooth display mesh both use it.                                                                 |
| `allowance`, `passage` | Raise floor clearance in metres around bolts. Ramp `passage` from 0 to 1 to compress deep folds between the railing and wrist.                                                                                                           |
| `acceleration`         | Supply a local inertial load for moving supports. `supportLoad(t, position, yaw, path, weight)` samples a world path on both sides of the current time, then rotates the result into the cloth frame.                                    |
| `wind`, `lift`, `drop` | Set steady airflow and upward motion. Increasing `drop` to 1 takes the support out of a suspended sheet so it settles on the floor.                                                                                                      |
| `fork`                 | Raise this to divide the wake above and below the knot. The long tail lifts while the shorter tail falls. Ease it down again as the fabric settles.                                                                                      |
| `limbDepth`            | Return the nonnegative distance to push a vertex along local −Z so it rounds a moving elbow or knee. The arguments `(x, y, z)` are in metres in the unrolled drawing. Both cloth grids apply the correction before checking the scenery. |
| `gusts`                | Each pulse has a start time, centre in the same frame as `root` and strength. The pressure front travels at `pressureSpeed` metres per second.                                                                                           |
| `damage`               | A directed value from 0 to 1 opens four independent cuts in Blue's hem. The display mesh separates paired vertices and curls each lip. Hold the value to keep the tears.                                                                 |

For a moving figure, compute `snag.point` relative to the body origin, in its yaw frame before roll. Subtract the body position from the set point and rotate by the inverse yaw. Use that same frame for `barrier`. For `limbDepth`, undo the roll as well. The solver adds `root` internally. In the example the body stays at the origin. Put the point on the accessible side of the barrier so the cloth can reach it.

`makeTake(role, track, duration, extraTails, seamless)` integrates at 120 Hz and interpolates subframes. Keep `track(t)` deterministic, including negative times during warm-up. Recreate the take after editing a key or collision field. `take.read(t)` returns the coarse grids in actor coordinates. Treat them as read-only. To blend two garments, type the take as `Take` and set `take.transfer(time, key, layer, vertices, rows, columns)` as a callback. Edit only the supplied display vertices, before tear separation and barrier correction.

`makePart('burst')` supplies a six-tail study. For your own take, pass `true` as the fourth argument to `makeTake('hero', ...)` and raise `key.power` from 0 to 1. For a ribbon with both ends fixed, add `tether(actor, width, 'chord').mesh` to the world and animate the returned object's `pose(seconds, worldTarget, sag, wave, progress, height)`.

## Poses and exposure

`silk.seek(t)` poses its performer. For an actor without a cloth take, call `actor.pose(seconds, action, phase, power)` directly. A cycle spans one phase unit. `runPhase(distance, role, scale)` also works for mirrored actors when distance increases along the facing direction. For the staircase gait, pass a fractional four-tread bound as the final argument to `samplePose('hero', 'run', 0, 0, undefined, bound)`.

For a custom silhouette, set `key.drawing` to `bridge(silhouette('gather'), silhouette('high'), 0.6)` or pass it as the sixth argument to `actor.pose`. The bridge solves elbows and knees again as endpoints move. It edits the first drawing, so create fresh poses per sample. After posing, call `actor.finish(wear, flash)` with values from 0 to 1 for scuffs and a contact accent. `performerFrame(actor)` returns world-space joints and the IDs of visible attachments.

- `lens(rows)` interpolates a camera path and holds the endpoints. Each row gives seconds, eye XYZ, target XYZ, vertical field of view, roll and blur. Camera angles are in degrees.
- For a focus pull, pass an `Iris` such as `{ focus: 5, aperture: 12, limit: 6 }` to `shot.draw` as its fourth argument. Focus is depth along the camera axis in metres. The aperture and blur cap scale from 1080p pixels. `focusTravel(near, far, fraction)` interpolates reciprocal depth. The ink pass uses a positive group distance and WebGL 2 floating-point targets. The plain contour remains available without the extension. Set the ninth argument of `Contour.render` to `true` for a dark edge on White.
- For chronophotography, use `const trail = new Chrono()` and `trail.gather(renderer, camera, 1920, 1080, [48, 54, 66, 72], n => [shot.seek(n)], 60, true)`. Keep the camera fixed. Seek frame 60 again, draw the normal shot, then call `trail.overlay(renderer)`. Earlier exposures are blue and later ones amber. The last flag isolates movement. Call `trail.dispose()` when done.

## The hand seal

Create `const seal = makeSign(lead)` once, leaving the right slot free. Pose the lead first, then call `seal.sample(seconds)` for the folded hand and elbows. Copy the returned spark position if keeping it between frames. Call `seal.dispose()` when finished.

Local time starts at 54.5 seconds in the film. The index rises at 8.784, the second finger folds behind it from 9.397 to 9.916 and a glint peaks at 9.927. The drawing holds a 22.5° crossing. `seal.sample(seconds, 25)` changes the angle. The inspector accepts 15° to 30° in half-degree steps through the `seal` query parameter. Compare [frame 3888 in the fight](https://the-last-fight.vercel.app/fight/?frame=3888) with [frame 213 in the cast viewer](https://the-last-fight.vercel.app/cast/?role=hero&mode=cross&frame=213).

## Designs, handoffs and rescues

`actor.wardrobe(signature[actor.role])` loads the cast defaults. For a custom set, pass an array of IDs. The last item assigned to a slot replaces the previous one. These are the current drawings, grouped by their attachment in the rig.

| Cast   | Right                                            | Left                    | Forehead                  |
| ------ | ------------------------------------------------ | ----------------------- | ------------------------- |
| White  | Twin Moons `double-take` or Shiver `transfer`    | Third Rail `third-rail` |                           |
| Yellow | Daybreak `daybreak` or Afterburn `rush-hour`     | Sundown `express`       |                           |
| Blue   | Blue Hour `blue-hour` or Stillwater `stillwater` | Undertow `afterimage`   |                           |
| Red    | Redline `redline`                                | Eclipse `eclipse`       | Black Crown `black-crown` |

`actor.present('right', angle, bend, follow, amount)` overrides an attachment after posing. Angle is the drawing's rotation in radians. Bend and follow are signed animation offsets from −1 to 1. Amount scales the drawing. `makeArcade(id)` and `makeRelic(id)` create the same independent art.

For Red's crest, create `const crown = red.equip('black-crown')` once. After every pose, call `crown.animate(seconds, power, wear)`. `CrownWear` takes five values from 0 to 1. `unfurl` opens the curls, `fracture` cracks the band and jewel, `impulse` lights the edges, `orbit` lifts ink flecks from the broken areas and `split` retracts the outer points. The mounted band stays in front of the head. Omitting `wear` restores an intact crown.

For a handoff, create `const pass = relay('transfer', scout, lead, ink)`. Pose both figures, then call `pass.sample(progress, seconds)`. At 0 and 1 the same mesh belongs to its starting and ending owners respectively. Between them it follows a world-space arc. Leave that slot to the relay and dispose it before the figures. [Platform](https://the-last-fight.vercel.app/fight/?contact=1368&panel=camera&frames=1) · [Curb](https://the-last-fight.vercel.app/fight/?contact=1944&panel=camera&frames=1) · [Handoff](https://the-last-fight.vercel.app/fight/?contact=2262&panel=camera&frames=1) · [Fire escape](https://the-last-fight.vercel.app/fight/?contact=3137&panel=camera&frames=1)

`recover(config, t)` gives two synchronized placements. Place and pose both characters, then call `holdOn(carrier, fallen, grip)`. For the cape drag, pair `blueExitAt(t)` with `makePart('blue', true)`.

## Set pieces

**Fire escapes.** Add `makeLandings().root` to the scene and sample the returned rig with `pose(seconds)`. `deckPose(seconds, i)` returns the position and YXZ rotation for the canopy, sliding step and two upper bays, indexed 0–3. It includes spring travel and `serviceReach(seconds)`. `stairField(block)` samples the static Spring St frontage separately. Its `depth(x, y)` supplies a smoothed front boundary for cloth. Use `steel(x, y)` to check for a surviving projection before enabling a hook. Rebuild the field when the source geometry changes. Its grid covers X from −14 to 11 and Y from 3 to 17 in block-local metres, facing +Z.

**Pressure and surface damage.** Add `makePressure(tint, seed).body` at pavement level in the lit scene. Sample the returned effect with `sample(seconds - start, strength)` and use the same start for the cloth gust. `makePeel().pose(seconds, amount, sweep)` animates the crosswalk and street surface. `createFacadeDamage(root)` expects the named block layers in the Spring St model.

**M6 and cabs.** Add `makeBus('crush').body` to the scene and drive the returned bus with `pose(seconds, amount, doorOpen)`. Ramp `amount` from 0 to 1 over 1.7 seconds and hold the final value to keep the crease. If the bus moves, the fourth argument takes a function of progress returning the Z displacement of the coach, in metres, to keep loose glass in world space. `busAt(seconds)` and `skidZ` supply the street motion. For a custom deformation field, use `makeCrush(options)` and sample from undeformed coordinates each time.

Pass the `ArrayBuffer` from `motion/vehicles.bin` to `readMotor`. Call `motor.place(id, seconds, object)` on the 118-second clock. The 240 Hz data covers five cabs, IDs 0–4, and three detached wheels, IDs 5–7. The reader interpolates fractional frames and holds the gap between the two recorded intervals. The cab adapters expect the original model hierarchy and dimensions. `makeWindowCat()` and `makeMailbox()` are self-contained.

**Station.** `platformDamage(glazed, fittings, hits)` expects a mounted 45.5 m × 4.2 m wall with 25 staggered rows, lamp pivots with independent materials and six timed cues in seconds. Use `pose(seconds)` for the platform and `wall.contacts()` for ceramic sound cues. Call `dispose()` on each rig when removing it. The station adapter also restores the original wall.
