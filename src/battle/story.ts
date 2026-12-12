// One master clock for the print boards, pitch player, orchestra and edit list.
// Cue starts are inclusive. Frame numbers are zero-based, at 60 fps.
export const fps = 60
export const length = 118 * fps
export const titleStart = length - 72
export const showTitle = 'Last Stop, Home'
export const pitch = 'A sticker with a red scarf wants to get home to his cat. The city has other plans.'
export const reels = [
  { title: 'The 6', color: '#62e4a5', start: 0, end: 15, meter: 'Free time' },
  { title: 'All clear', color: '#ebdfc9', start: 15, end: 21, meter: '80 BPM' },
  { title: 'White', color: '#f1f3fc', start: 21, end: 30, meter: '133⅓ BPM · 5/4' },
  { title: 'Yellow', color: '#ffe254', start: 30, end: 52, meter: '144 → 160 BPM' },
  { title: 'Blue', color: '#5cbfff', start: 52, end: 57.125, meter: '160 BPM' },
  { title: 'Domain', color: '#9af9f4', start: 57.125, end: 76, meter: 'Suspended → 160 BPM' },
  { title: 'Red', color: '#ff5a59', start: 76, end: 88, meter: '180 BPM' },
  { title: 'Hold', color: '#d3baff', start: 88, end: 92, meter: 'Four seconds' },
  { title: 'Overdrive', color: '#ffd697', start: 92, end: 107, meter: '192 BPM' },
  { title: 'Ring out', color: '#ff816c', start: 107, end: 118, meter: '192 BPM → silence' },
] as const
export type Language = '3D' | '2.5D' | '2D' | 'Insert'
export type Cue = {
  index: number
  start: number
  end: number
  name: string
  picture: string
  lens: string
  sound: string
  mode: Language
  ratio: number
  reel: number
  still: string
  ref?: number
}
type Mark = [number, string, Language, number, string, string, string, number?]
// Tighten only on the approach of a new wave. The final aperture
// fractures in the picture itself when the six streamers separate.
const wide = 16 / 9
const platformCrop = 1.9
const streetCrop = 2.02
const rivalCrop = 2.2
const marks: Mark[] = [
  [
    0,
    'Spring Street after dark',
    '3D',
    wide,
    'Steam curls off the roof. A taxi idles. Deep under six apartment buildings, two headlights find the platform.',
    'Float around the entire model. Leave enough black for the eye to discover the little train.',
    'Tires on wet asphalt. The first low D slips under a far-off horn.',
    0,
  ],
  [
    3.75,
    'Brooklyn Bridge local',
    '3D',
    wide,
    'The 6 glides into Spring St. For a moment a streak of red is all we can see through the first door.',
    'Descend through the cutaway, slip past the headlights and find car 7431 in profile.',
    'Steel on steel falls in pitch. A sharp release of air.',
    324,
  ],
  [
    5.875,
    'A sticker walks out',
    '2.5D',
    wide,
    'A flat black figure steps out of the lit car. Two ragged crimson tails drag over the threshold. Nobody looks up.',
    'Track four planted contacts across the yellow strip. Let the door frame draw his outline.',
    'Four sole clicks. The first is on metal, the next three on tile.',
    464,
  ],
  [
    9.5 / 1.2,
    'The knot',
    'Insert',
    wide,
    'He stops and tucks a hand under his scarf. The doors chime behind him. A gust lifts the torn ends.',
    'Push to a shoulder portrait. Stay close for a breath, then let the train drift back into focus.',
    'Hold the descending door chime in memory. It will come back as the melody.',
    630,
  ],
  [
    12.4 / 1.2,
    'Lafayette Street',
    '2.5D',
    wide,
    'He turns as the last car clears the frame. The tails change sides half a beat after his shoulders. He heads for the stairs.',
    'Pull back to a clean full figure, then travel beside him toward the red Exit sign.',
    'Rubber soles and rolled thunder. Let the train take the sound away.',
    903,
  ],
  [
    15,
    'Two taps',
    '2.5D',
    wide,
    'Two taps reach him over the departing train. He slows by the bench. Beyond the green column, a commuter breaks for the Lafayette stairs.',
    'Swing around his shoulder. Let the post pass between us and the scarf as he turns toward the exit.',
    'Two high notes pick out the door chime. Leave air between them.',
  ],
  [
    16.5,
    'Everybody out',
    '3D',
    wide,
    'The platform empties. Above it, the M6 stops short behind five cabs. The hazard lights keep blinking as the last passengers hurry away.',
    'Back out through the open side of the model. Hold both levels in view, with one red thread moving below.',
    'A scattering of footsteps. Relay clicks settle into a pulse.',
  ],
  [
    19.5,
    'Please stand clear',
    '2.5D',
    platformCrop,
    'White bands spill down the stairs against the stream of commuters. The first scout catches him at the bench. For an instant the two wrists lock.',
    'Follow the moving scarf back down. Close in along the tile line as the mattes tighten.',
    'A dry crack under a fluorescent hum. Five clipped notes answer it.',
  ],
  [
    21,
    'Fare inspection',
    '2D',
    platformCrop,
    'A second wave drives him west. Tiles spit off the wall. A black pair of nunchaku changes hands. On the turn he catches three ivory sticks on two silver chains.',
    'Keep the bench in view through the turn. Leave a patch of white tile behind each exchange so the links read.',
    'The five-beat figure passes from bass to wood. A shower of broken tile rattles down.',
  ],
  [
    25.5,
    'Free transfer',
    '2D',
    platformCrop,
    'The line breaks. One scout skids under the sign. Fresh white bands double back for the fallen. Both sets of sticks swing low as the scarf streaks past the bench.',
    'Widen just enough to see the pickups. Overtake him on the way back to the stairs.',
    'Let the last crack ring out over the accelerating footfalls.',
  ],
  [
    26.75,
    'Lafayette stairs',
    '3D',
    platformCrop,
    'He rounds the end of the rail and takes the forty steps in ten bounds. The crimson tails brush the banister. Street steam blows in between the green globes.',
    'Swing alongside the stairwell. Climb with his feet, then come over his shoulder as he turns into the crosswalk.',
    'Ten rising footfalls, then the hollow sound of the street.',
  ],
  [
    30,
    'Yellow means go',
    '2D',
    streetCrop,
    'Three runners arrive one after another. He goes low, takes the second high and springs off the third. The first is still in the air as the last one leaves the curb.',
    'Drop from the crosswalk to the curb. Keep the two colors clear of the taxi signs and lift into the vault.',
    'Three sharp answers to the new four-beat pulse. Amber brass rises into the jump.',
  ],
  [
    30 + 10 / 3,
    'Five yellow cabs',
    '2D',
    streetCrop,
    'Four cabs bounce on their springs, each with a shallow footprint in its roof. On the fifth, the steel gives under his foot. The roof light tips. He looks down.',
    'Track the roofline from the curb. Push toward his foot as the last windscreen cracks. Hold for the squeak.',
    'Four hollow log drums. A soft rubber squeak where the fifth should be.',
  ],
  [
    30 + 20 / 3,
    'He paid for the whole ride',
    '2.5D',
    streetCrop,
    'He spins on the dented roof to face the pack. The five cabs kick up in reverse. Daybreak, a gold-hilted sword, turns once in the air. He catches it and drops onto the M6.',
    'Swing off axis as the cabs collide. Track the gold arc, then compress with his knees on the bus roof.',
    'Four knocks in reverse. Steel crumples around the drum hits. One thin note under his heel.',
  ],
  [
    40,
    'Express service',
    '2D',
    streetCrop,
    'A yellow blur meets him at the curb. The empty M6 folds behind them. Glass pours out. The short baton lands in his other hand as two pairs drag their teammates clear.',
    'Stay low for the first buckle. Follow the crease through the window posts, then widen to hold both rescue pairs.',
    'Three brass accents, a grinding low chord and a bell that rings long after the bus stops moving.',
  ],
  [
    44.5,
    'One last fare',
    '2.5D',
    streetCrop,
    'Four runners charge past the wreck. A kick sends them tumbling into one another. He catches the spinning staff on the rise. The steel canopy bows under his weight.',
    'Start close enough to read the catch. Crane up with the scarf until the bus drops out of sight.',
    'At 160 BPM the strings chase their own echoes. Drop the low end for the leap.',
  ],
  [
    49,
    'Next door',
    '2.5D',
    streetCrop,
    'The iron landings flex under each footfall. A black cat with a red collar waits at a warm fourth-floor pane. He makes it to the window just as a blue cape drops from above.',
    'Rise past the bent brackets and settle level with the sill. Give the cat one quiet beat before the blue arrives.',
    'The two harp notes return. A single high harmonic keeps climbing under them.',
  ],
  [
    52,
    'Mind the gap',
    '2.5D',
    streetCrop,
    'Blue drops in with twin swords. Sparks rain through the grate. The long staff slips away. The hero ducks, plants his palm on the steel and drives forward. A torn corner of blue silk catches on the rail, stretches and slips free.',
    'Push in on the locked hands. Ease back as the grating drops, then follow the red scarf down between the broken brackets.',
    'Two close cracks. The iron tears free with a long steel groan.',
  ],
  [
    54.5,
    'Between raindrops',
    '2.5D',
    streetCrop,
    'Thirty-six figures close in. Three silver streaks fly from a blue hand. He drops beneath them, one heel planted. His palm hits a puddle. The ripples slow with the rain.',
    'Skim the street at ankle height. Follow the three glints through the rain into the first quarter turn.',
    'A low string slide. Three glassy pings cross the stereo field in quick succession.',
  ],
  [
    57.125,
    'Closing circle',
    '3D',
    streetCrop,
    'Blue capes block out the sky. A wall of hands is less than a stride away. The droplets turn to little mirrors. His two crimson tails are still moving.',
    'Slip between two ranks. Climb behind him, high enough to see the back half of the circle closing in.',
    'Stretch the low note while the rain falls silent. A heavy sail snaps once behind him.',
  ],
  [
    60.3,
    'The other side',
    '3D',
    streetCrop,
    'The whole street seems to stop. A single red route unspools through the dark. Stations light up overhead in the same pattern as the crowd.',
    'Finish a full turn around the hero. Keep his head near center and let the crowd exchange places in depth.',
    'The train chime returns as two distant overtones. The last echo plays backward.',
  ],
  [
    62.85,
    'The crossing',
    'Insert',
    streetCrop,
    'He lifts a hand. One finger curls behind the upright index. A thread of crimson draws tight and a point of white light slips through the seam.',
    'Settle at eye level. Fill the frame with the knot, two fingertips and a sliver of crimson. Hold the sign.',
    'The city goes silent for a third of a second. A dry click breaks the silence.',
  ],
  [
    65.25,
    'Domain expansion',
    '3D',
    streetCrop,
    'His white outline springs free. Rings race through the street, lifting the road in plates. The entire pack sails outward. For one breath the intersection becomes a map of itself.',
    'Punch straight back through the widening circle, rise above the block, then follow the last blue cape down.',
    'A deep implosion, a sharp plaster crack, then a second rolling impact as the slabs hit the ground.',
  ],
  [
    70,
    'The last echo',
    '2.5D',
    streetCrop,
    'One blue cape is still moving. The captain rushes in. They lock wrists, separate, then the hero plants low and connects. Blue skips across the asphalt. A runner comes back for him.',
    'Hang on the point of contact. Ease wider with the tumbling cape. Stay with the hero as the pair slip out to the left.',
    'The train rhythm slips under two dry contacts and a long scrape of cloth on stone.',
  ],
  [
    76,
    'Wrong reflection',
    '2.5D',
    rivalCrop,
    'He watches the last blue cape go. A glint at his heel turns the puddle red. He looks back. A taller figure rises behind him, a black scarf twisting in the rain.',
    'Lower the lens to the glow. Give him time to turn before revealing the rival at the far end of the puddle.',
    'One breath of silence. The door chime returns two octaves down in the brass.',
  ],
  [
    76 + 8 / 3,
    'Express downtown',
    '2.5D',
    rivalCrop,
    'Red closes the gap. The road buckles at their feet and bursts apart. With the whole crosswalk folding in after them, the rivals drop straight back into Spring Street station.',
    'Tip over the broken curb. Keep the two scarves apart against the light of the platform as they fall.',
    'A rolling staircase of toms. The station hum returns under the 180 BPM pulse.',
  ],
  [
    82,
    'No space left',
    '2D',
    rivalCrop,
    'Six exchanges, each a fraction faster. A ceiling light swings loose. Porcelain skitters along the platform as black silk closes over the top and bottom of the frame.',
    'Lock flat. Use the actual frame edges as scenery. Squeeze enough to make both figures crouch.',
    'Brass and low strings at each contact. A last electrical buzz and the rattle of falling tile.',
  ],
  [
    85 + 1 / 3,
    'Black Crown',
    '2.5D',
    rivalCrop,
    'Red unfolds a jagged crown of ink. The subway roof, the six facades and the street lift apart. He brings the borders together. The hero catches the last slit of light.',
    'Start tight on the crown. Rush backward until the model is small enough to hold in two hands.',
    'A roll of gathering weight. Cut the entire orchestra on the next downbeat.',
  ],
  [
    88,
    'Four seconds',
    '3D',
    2.39,
    'A wheel, the folded M6 and both figures hang still. Only the black and crimson scarves move. Between two sheets of suspended metal, the cat taps the pane.',
    'Travel one full circle in four seconds. Begin and end on precisely the same silhouette. Save the last quarter turn for the window.',
    'Hold 240 frames. A faint room tone, a knot creaking and two tiny taps.',
  ],
  [
    92,
    'Six tails',
    '2.5D',
    2.39,
    'He draws his arms in. Both fists drop. The black borders split down the middle. Six crimson streamers unfurl against a column of gold and Red tumbles away.',
    'Hold on the black silhouette as the bars crack. Pull back into the full 16:9 picture to find Red in flight.',
    'One full-band impact. The four familiar rhythms lock together at 192 BPM.',
  ],
  [
    95.75,
    'Unlimited transfer',
    '2D',
    wide,
    'Each piece of gear returns for a beat, from the black sticks to the bright steel. Red answers in black and scarlet. Twelve pulses later the street spins around them.',
    'Keep both wrists clear of the six tails. Ease wide enough for the gold and red arcs to meet over the model.',
    'Twelve color accents over an unbroken rising horn line.',
  ],
  [
    99.5,
    'The city comes off',
    '3D',
    wide,
    'The giant scarf hooks the edge of the picture. He peels the entire street off the model in one impossible sweep. Red tumbles through a halo of yellow cabs. The train circles them like a second hand.',
    'Roll through the hole and level out on the opposite side. Now the whole diorama is the arena.',
    'A snare rush, the 6 chime, then a full orchestra holding one rising chord.',
  ],
  [
    103.25,
    'One thing stays',
    '3D',
    wide,
    'Six buildings burst into a ring of toy parts. The last warm window starts to fall. Two crimson ribbons catch it by the corners. Red drops through the wreckage.',
    'Keep the tiny warm square in focus. Let the street and station drop past it. Stay with the cat for one beat.',
    'Full orchestra gives way to a descending shower of little wooden pieces.',
  ],
  [
    107,
    'No time to land',
    '2.5D',
    wide,
    'The window lands safely. The cat taps. Red drops from above and splits the bare tabletop. Back to two tails, the hero folds under the rush, plants and sends Red into a skipping tumble.',
    'Start on the pane. Swing right at the impact. Catch the first bounce at the height of the table.',
    'Two harp notes from the window. A floor drum cuts off the second as the brass rushes back.',
  ],
  [
    111,
    'One step left',
    '2D',
    wide,
    'Red digs in. A counter sends the hero skidding past the debris. He springs back. The rival tumbles again, scrapes across the wood and finds only a sliver of table underfoot.',
    'Track the gap between them. Hang on each contact for a few frames, then catch up with the recoil.',
    'Short brass stabs, breath, a ticking rim. The bass stops just before the last contact.',
  ],
  [
    114,
    'Ring out',
    '2.5D',
    wide,
    'One last hit tears the crown loose. Red skips twice and sails over the brass rim. The crown breaks on the wood. The torn scarf settles. Pip taps the glass. THE LAST FIGHT.',
    'Follow Red off the edge, then glide back to the lit pane as the hero turns. Hold the paw against the glass. Give the last 72 frames to the title.',
    'A low drum and two hard skips. The crown clinks. A glass tap over the fading subway hum. One last downbeat.',
  ],
]

export const cues: Cue[] = marks.map(([time, name, mode, ratio, picture, lens, sound, ref], index) => {
  const start = Math.round(time * fps)
  return {
    index,
    start,
    end: Math.round((marks[index + 1]?.[0] ?? length / fps) * fps),
    name,
    mode,
    ratio,
    picture,
    lens,
    sound,
    reel: reels.findIndex((r) => start >= Math.round(r.start * fps) && start < Math.round(r.end * fps)),
    still: '/story/' + String(index + 1).padStart(2, '0') + '.jpg',
    ref,
  }
})
export function atFrame(frame: number) {
  const n = Math.max(0, Math.min(length - 1, Math.floor(frame)))
  return cues.find((c) => n < c.end) ?? cues[0]
}
export const pad = (n: number) => String(n).padStart(2, '0')
export function stamp(frame: number, includeFrames = true) {
  return (
    pad(Math.floor(frame / (60 * fps))) +
    ':' +
    pad(Math.floor(frame / fps) % 60) +
    (includeFrames ? ':' + pad(frame % fps) : '')
  )
}

// Chosen staging frames are shared by the illustrated script, printable
// boards and the exact-frame jump into the live set.
const offsets = [
  0, 0.616, 0.538, 0.441, 0.711, 0.556, 0.381, 0.887, 0.407, 0.731, 0.821, 0.816, 0.654, 0.339, 0.715,
  0.616, 0.629, 0.564, 0.878, 0.527, 0.533, 0.819, 0.345, 0.46, 0.799, 0.538, 0.496, 0.565, 0.043, 0.507,
  0.649, 0.51, 0.504, 0.511, 0.756, 0.571,
]
const selects: Record<number, number> = {
  6: 918,
  7: 1094,
  8: 1231,
  9: 1444,
  10: 1541,
  11: 1693,
  12: 1944,
  13: 2168,
  14: 2261,
  15: 2630,
  16: 2781,
  17: 3031,
  18: 3138,
  19: 3412,
  20: 3617,
  21: 3707,
  22: 3888,
  23: 3957,
  24: 4324,
  25: 4652,
  26: 4840,
  27: 5044,
  28: 5207,
  30: 5651,
  31: 5848,
  33: 6268,
  34: 6510,
  35: 6773,
  36: 6938,
}
export function heroFrame(c: Cue) {
  return selects[c.index + 1] ?? Math.round(c.start + (c.end - c.start) * offsets[c.index])
}
