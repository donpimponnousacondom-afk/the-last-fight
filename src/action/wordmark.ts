// The last frame has to be identical on every render host. Draw the
// title from a common 100-unit cap height, including the cut corners,
// counters and slightly different spaces on each side of the A.
const letters = {
  T: [62, 'M0 0H62V20H42V100H20V20H0Z'],
  H: [64, 'M0 0H22V39H42V0H64V100H42V59H22V100H0Z'],
  E: [56, 'M0 0H56L52 20H22V39H49V58H22V80H56L52 100H0Z'],
  L: [51, 'M0 0H22V80H51L47 100H0Z'],
  A: [68, 'M0 100L20 0H48L68 100H45L42 80H25L22 100ZM28 62H39L33.5 24Z'],
  S: [
    62,
    'M13 0H51L62 11V30H40V20H22V35L52 47Q62 51 62 61V87L49 100H12L0 88V69H22V80H40V64L10 52Q0 48 0 38V13Z',
  ],
  F: [55, 'M0 0H55L51 20H22V41H48V61H22V100H0Z'],
  I: [22, 'M0 0H22V100H0Z'],
  G: [65, 'M14 0H52L65 13V31H43V20H22V80H43V63H32V45H65V86L51 100H13L0 87V14Z'],
} as const

const title = 'THE LAST FIGHT'
const spaces: Record<string, number> = { LA: 2, AS: 4, ST: 5, FI: 3, HT: 5 }

export function drawWordmark(c: CanvasRenderingContext2D) {
  const glyphs: { x: number; path: string }[] = []
  let x = 0
  for (const [i, ch] of Array.from(title).entries()) {
    if (ch === ' ') {
      x += 22
      continue
    }
    const [width, path] = letters[ch as keyof typeof letters]
    glyphs.push({ x, path })
    x += width + (spaces[title.slice(i, i + 2)] ?? 6)
  }
  c.save()
  const scale = 1.81
  c.fillStyle = '#f9f5ef'
  c.translate(1024, 533)
  c.transform(scale, 0, -0.183 * scale, scale, 0, 0)
  c.translate(-(x - 6) / 2, -50)
  for (const glyph of glyphs) {
    c.save()
    c.translate(glyph.x, 0)
    c.fill(new Path2D(glyph.path), 'evenodd')
    c.restore()
  }
  c.restore()

  // Two quick strokes share the same root. Their torn ends recall the
  // two tails that come to rest a beat before we cut to the card.
  c.fillStyle = '#fa1331'
  c.fill(
    new Path2D(
      'M291 660C706 671 1343 629 1750 652L1593 666L1612 661Q1536 667 1412 664C1068 664 513 695 291 660Z',
    ),
  )
  c.fill(new Path2D('M353 662Q1085 645 1699 683L1615 683L1633 689C1273 656 592 687 353 662Z'))
  c.fill(new Path2D('M1730 651L1783 652L1750 656ZM1650 688L1675 690L1641 691Z'))

  // Same six and green as the little round station light in public/6.svg.
  c.save()
  c.translate(975, 273)
  c.scale(98 / 64, 98 / 64)
  c.fillStyle = '#009453'
  c.beginPath()
  c.arc(32, 32, 32, 0, 2 * Math.PI)
  c.fill()
  c.fillStyle = '#ffffff'
  c.fill(
    new Path2D(
      'M37 12H28L18 29C16 32 15 35 15 39A16 16 0 1 0 31 23L30 23.1ZM31 30A8 8 0 1 1 31 46A8 8 0 0 1 31 30Z',
    ),
    'evenodd',
  )
  c.restore()

  c.save()
  c.letterSpacing = '13px'
  c.font = '700 25px Arial,Helvetica,sans-serif'
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  c.fillStyle = '#efedef'
  c.fillText('SPRING ST   /   NYC', 1030.5, 767)
  c.restore()
}
