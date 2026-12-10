/**
 * Checks the pure logic that screenshots cannot cover.
 *
 * Deliberately dependency-free and run through Node's TypeScript stripping, so
 * there is no test framework to keep current. Anything needing a DOM belongs in
 * `npm run shots` instead, where it can actually be looked at.
 */
const load = (path) => import(`@/${path.replace(/\.tsx?$/, '')}`)

let passed = 0
const failures = []

const check = (name, actual, expected) => {
  const a = JSON.stringify(actual)
  const e = JSON.stringify(expected)
  if (a === e) passed += 1
  else failures.push(`${name}\n    expected ${e}\n    actual   ${a}`)
}

const truthy = (name, value) => check(name, Boolean(value), true)

/* ------------------------------------------------------------- calculator */

{
  const { calculate } = await load('features/search/calculator.ts')
  check('calc: addition', calculate('2+2'), '4')
  check('calc: precedence', calculate('2 + 3 * 4'), '14')
  check('calc: groups', calculate('(2 + 3) * 4'), '20')
  check('calc: right-associative power', calculate('2^3^2'), '512')
  check('calc: unary minus', calculate('-5 + 3'), '-2')
  check('calc: modulo', calculate('17 % 5'), '2')
  check('calc: x as multiply', calculate('5 x 6'), '30')
  check('calc: thousands separators', calculate('1,200 * 3'), '3,600')
  check('calc: function call', calculate('sqrt(144)'), '12')
  check('calc: constant', calculate('pi * 0'), '0')
  check('calc: leading decimal', calculate('.5 + .25'), '0.75')
  check('calc: plain number is not a sum', calculate('2024'), null)
  check('calc: words are not a sum', calculate('hello world'), null)
  check('calc: hostname is not a sum', calculate('netflix.com'), null)
  check('calc: incomplete expression', calculate('2 +'), null)
  check('calc: division by zero', calculate('1/0'), null)
  check('calc: unknown function', calculate('frobnicate(2)'), null)
  check('calc: no code execution', calculate('constructor'), null)
}

/* ---------------------------------------------------------- web suggestions */

{
  const { parseTerms } = await load('features/search/suggest.ts')
  const { calculate } = await load('features/search/calculator.ts')
  const { asDestination } = await load('features/search/destination.ts')

  check('suggest: opensearch payload', parseTerms(['ca', ['cat', 'car']]), ['cat', 'car'])
  check('suggest: non-string entries dropped', parseTerms(['a', ['ok', 3, null]]), ['ok'])
  check('suggest: malformed payload', parseTerms({ nope: true }), [])
  check('suggest: missing completions', parseTerms(['solo']), [])

  // The SearchBar gate: arithmetic and addresses must never reach the network.
  const asks = (value) => Boolean(!calculate(value) && !asDestination(value) && value.length > 1)
  check('suggest: arithmetic is not sent', asks('2+2*7'), false)
  check('suggest: an address is not sent', asks('netflix.com'), false)
  check('suggest: a url is not sent', asks('https://example.com/x'), false)
  check('suggest: a plain query is sent', asks('weather in berlin'), true)
  check('suggest: a bare number is sent', asks('2024'), true)
}

/* ------------------------------------------------ addresses versus queries */

{
  const { asDestination } = await load('features/search/destination.ts')

  check('url: bare host', asDestination('github.com'), 'https://github.com')
  check('url: with path', asDestination('github.com/anthropics'), 'https://github.com/anthropics')
  check('url: explicit scheme', asDestination('http://example.org'), 'http://example.org')
  check('url: localhost with port', asDestination('localhost:3000'), 'http://localhost:3000')
  check('url: a sentence is not a url', asDestination('what is a github'), null)
  check('url: a single word is not a url', asDestination('github'), null)
  check('url: no bare tld', asDestination('foo.'), null)
  // A bang is no longer special: the browser's default engine gets it verbatim.
  check('url: a bang is not a url', asDestination('!yt cats'), null)
}

/* ------------------------------------------------------- settings and paths */

{
  const { getPath, setPath } = await load('core/util/path.ts')
  check('path: read nested', getPath({ a: { b: { c: 7 } } }, 'a.b.c'), 7)
  check('path: read missing', getPath({ a: {} }, 'a.b.c'), undefined)
  check('path: write nested', setPath({ a: { b: 1 } }, 'a.b', 2), { a: { b: 2 } })
  check('path: write preserves siblings', setPath({ a: { b: 1, z: 9 } }, 'a.b', 2), { a: { b: 2, z: 9 } })

  const original = { a: { b: 1 } }
  setPath(original, 'a.b', 2)
  check('path: write does not mutate', original, { a: { b: 1 } })
}

{
  const { SETTINGS_VERSION, defaultSettings, Settings } = await load('core/settings/schema.ts')
  const { migrate } = await load('core/settings/migrations.ts')

  const defaults = defaultSettings()
  check('settings: version', defaults.version, SETTINGS_VERSION)
  truthy('settings: round-trips through JSON', Settings.safeParse(JSON.parse(JSON.stringify(defaults))).success)

  check(
    'slideshow: turning with the tab is off by default',
    Settings.parse({}).background.slideshow.onNewTab,
    false,
  )
  const interval = (v) => Settings.safeParse({ background: { slideshow: { intervalMinutes: v } } })
  check('slideshow: zero is not an interval', interval(0).success, false)

  // The old zero-interval "every new tab" becomes the switch, not a lost setting.
  {
    const old = migrate({
      version: 5,
      background: { type: 'slideshow', slideshow: { blobIds: ['a'], intervalMinutes: 0 } },
    })
    truthy('migrate: zero interval becomes the switch', old.background.slideshow.onNewTab)
    check('migrate: and a real interval', old.background.slideshow.intervalMinutes, 30)
    check('migrate: pictures kept', old.background.slideshow.blobIds, ['a'])
  }

  // One bad leaf must not cost the reader the pictures they uploaded.
  {
    const hurt = migrate({
      version: SETTINGS_VERSION,
      background: {
        type: 'slideshow',
        slideshow: { blobIds: ['keep-me'], intervalMinutes: 0, shuffle: false },
      },
    })
    check('salvage: the pictures survive a bad interval', hurt.background.slideshow.blobIds, [
      'keep-me',
    ])
    check('salvage: the bad interval falls back', hurt.background.slideshow.intervalMinutes, 30)
    check('salvage: its neighbours survive', hurt.background.slideshow.shuffle, false)
    check('salvage: the section is kept', hurt.background.type, 'slideshow')
  }

  const { pickForTab, nextSlide } = await load('features/background/slideshow.ts')
  check('slideshow: next in order', nextSlide(1, 4, false), 2)
  check('slideshow: next wraps', nextSlide(3, 4, false), 0)
  check('slideshow: one image has no next', nextSlide(0, 1, true), 0)
  truthy(
    'slideshow: a shuffled next is never the one on screen',
    Array.from({ length: 50 }, () => nextSlide(2, 5, true)).every((i) => i !== 2 && i >= 0 && i < 5),
  )

  check('slideshow: ordered tab steps the stored cursor', pickForTab(2, 5, false), 3)
  check('slideshow: ordered tab wraps', pickForTab(4, 5, false), 0)
  check('slideshow: ordered tab starts from nothing', pickForTab(null, 5, false), 1)
  check('slideshow: one image never moves', pickForTab(0, 1, true), 0)
  truthy(
    'slideshow: a shuffled tab stays in range',
    Array.from({ length: 50 }, () => pickForTab(null, 4, true)).every((i) => i >= 0 && i < 4),
  )

  const fontOf = (family) => migrate({ version: 6, appearance: { fontFamily: family } }).appearance.fontFamily
  check('migrate: Grotesk becomes Inter', fontOf('grotesk'), 'inter')
  check('migrate: Condensed returns to the system font', fontOf('condensed'), 'system')
  check('migrate: other fonts are kept', fontOf('mono'), 'mono')
  check('migrate: sync starts on for a fresh profile', migrate(undefined).sync.enabled, true)
  check('migrate: sync stored off before 8 is turned on', migrate({ version: 7, sync: { enabled: false, auto: false } }).sync.enabled, true)
  check('migrate: sync turned on is automatic', migrate({ version: 7, sync: { enabled: false, auto: false } }).sync.auto, true)
  check('migrate: sync switched off from 8 on stays off', migrate({ version: 8, sync: { enabled: false } }).sync.enabled, false)
  check('migrate: empty gives defaults', migrate(undefined).appearance.mode, 'auto')
  check('migrate: null gives defaults', migrate(null).tiles.labelVisibility, 'hover')
  check('migrate: unknown fields are dropped', migrate({ nonsense: true }).version, SETTINGS_VERSION)
  check(
    'migrate: a partial section is filled in',
    migrate({ appearance: { radius: 0 } }).appearance.radius,
    0,
  )
  // Against the schema's own default rather than a literal: the point is that
  // the untouched field survives, not which preset happens to be default.
  check(
    'migrate: a partial section keeps other defaults',
    migrate({ appearance: { radius: 0 } }).appearance.preset,
    defaults.appearance.preset,
  )
  // A section that fails validation must not take the whole config with it.
  // This deliberately triggers the "[settings] falling back to defaults" warning.
  const salvaged = migrate({ appearance: { radius: 'purple' }, search: { placeholder: 'Find' } })
  check('migrate: invalid section falls back', salvaged.appearance.radius, 16)
  check('migrate: valid sections survive', salvaged.search.placeholder, 'Find')
}

/* ----------------------------------------------------------- theme codes */

{
  const { defaultSettings } = await load('core/settings/schema.ts')
  const { encodeTheme, applyTheme } = await load('core/settings/themeCode.ts')
  const { Tile } = await load('core/settings/schema.ts')

  const source = defaultSettings()
  source.appearance.radius = 0
  source.appearance.preset = 'ember'
  source.tiles.width = 240
  source.background.dim = 0.6

  const withContent = defaultSettings()
  withContent.tiles.items = [Tile.parse({ id: 'keep-me', url: 'https://example.com' })]
  withContent.background.image = { blobId: 'local-only', url: '' }

  const code = encodeTheme(source)
  truthy('theme: code is prefixed', code.startsWith('nt1.'))
  truthy('theme: code is url-safe', /^[A-Za-z0-9._-]+$/.test(code))

  const applied = applyTheme(withContent, code)
  check('theme: radius carried', applied.appearance.radius, 0)
  check('theme: palette carried', applied.appearance.preset, 'ember')
  check('theme: tile style carried', applied.tiles.width, 240)
  check('theme: wallpaper treatment carried', applied.background.dim, 0.6)
  check('theme: tiles are not carried', applied.tiles.items.length, 1)
  check('theme: tiles are the originals', applied.tiles.items[0].id, 'keep-me')
  check('theme: local media reference kept', applied.background.image.blobId, 'local-only')

  let rejected = false
  try {
    applyTheme(withContent, 'not-a-theme')
  } catch {
    rejected = true
  }
  truthy('theme: garbage is rejected', rejected)

  let damagedRejected = false
  try {
    applyTheme(withContent, 'nt1.@@@@')
  } catch {
    damagedRejected = true
  }
  truthy('theme: damaged payload is rejected', damagedRejected)
}

/* ------------------------------------------------------------------ time */

{
  const { timeParts } = await load('core/util/time.ts')
  const noon = new Date('2026-06-15T12:00:00Z')

  check('time: utc hours', timeParts(noon, 'UTC').hours24, 12)
  check('time: 12-hour noon', timeParts(noon, 'UTC').hours12, 12)
  check('time: meridiem at noon', timeParts(noon, 'UTC').meridiem, 'pm')
  check('time: half-hour offset zone', timeParts(noon, 'Asia/Kolkata').minutes, 30)
  check('time: half-hour offset hour', timeParts(noon, 'Asia/Kolkata').hours24, 17)

  const midnight = new Date('2026-06-15T00:00:00Z')
  check('time: midnight is hour zero', timeParts(midnight, 'UTC').hours24, 0)
  check('time: midnight reads as 12', timeParts(midnight, 'UTC').hours12, 12)
  check('time: midnight meridiem', timeParts(midnight, 'UTC').meridiem, 'am')

  // Daylight saving: New York is UTC-4 in June and UTC-5 in January.
  check('time: dst in summer', timeParts(noon, 'America/New_York').hours24, 8)
  check(
    'time: dst in winter',
    timeParts(new Date('2026-01-15T12:00:00Z'), 'America/New_York').hours24,
    7,
  )
}

/* ----------------------------------------------------------------- colour */

{
  const { hexToRgb, readableOn, contrast, ensureContrast, mix, isDark } = await load('core/theme/color.ts')

  check('colour: parse short hex', hexToRgb('#fff'), { r: 255, g: 255, b: 255 })
  check('colour: parse long hex', hexToRgb('#102030'), { r: 16, g: 32, b: 48 })
  check('colour: reject nonsense', hexToRgb('nope'), null)
  check('colour: white reads dark text', readableOn('#ffffff'), '#0b0d12')
  check('colour: black reads light text', readableOn('#000000'), '#ffffff')
  check('colour: mix midpoint', mix('#000000', '#ffffff', 0.5), '#808080')
  check('colour: dark detection', isDark('#101010'), true)
  check('colour: light detection', isDark('#f0f0f0'), false)

  // The whole point of ensureContrast: a low-contrast pairing must improve.
  const before = contrast(hexToRgb('#181717'), hexToRgb('#0b0d12'))
  const after = contrast(hexToRgb(ensureContrast('#181717', '#0b0d12', 3)), hexToRgb('#0b0d12'))
  truthy('colour: contrast is raised', after > before)
  truthy('colour: contrast reaches the target', after >= 3)

  const { themePresets } = await load('core/theme/presets.ts')
  for (const preset of themePresets) {
    for (const mode of ['dark', 'light']) {
      const { bg, fgMuted, fgSubtle } = preset[mode]
      truthy(`theme: ${preset.id} ${mode} secondary text reads`, contrast(hexToRgb(fgMuted), hexToRgb(bg)) >= 4.5)
      truthy(`theme: ${preset.id} ${mode} tertiary text reads`, contrast(hexToRgb(fgSubtle), hexToRgb(bg)) >= 4.5)
    }
  }
}

/* ------------------------------------------------------------------ google fonts */
{
  const { parseGoogleFont, googleFontUrl, resolveFontStack } = await load('core/theme/fonts.ts')
  check('fonts: plain name', parseGoogleFont('Space Mono'), 'Space Mono')
  check('fonts: specimen page', parseGoogleFont('https://fonts.google.com/specimen/Open+Sans?query=open'), 'Open Sans')
  check('fonts: embed link', parseGoogleFont('https://fonts.googleapis.com/css2?family=Roboto+Slab:wght@400;700&display=swap'), 'Roboto Slab')
  check('fonts: first of several families', parseGoogleFont('https://fonts.googleapis.com/css2?family=Lato&family=Inter'), 'Lato')
  check('fonts: weights after a colon are dropped', parseGoogleFont('Inter:wght@400'), 'Inter')
  check('fonts: another site is refused', parseGoogleFont('https://example.com/css?family=Inter'), null)
  check('fonts: markup is refused', parseGoogleFont('Inter;}body{x:y'), null)
  check('fonts: empty is refused', parseGoogleFont('  '), null)
  check('fonts: url encodes spaces', googleFontUrl('Open Sans', false), 'https://fonts.googleapis.com/css2?family=Open+Sans&display=swap')
  truthy('fonts: a google id resolves by name', resolveFontStack('google:Space Mono').startsWith("'Space Mono'"))
}

/* ------------------------------------------------------------------ scenes */
{
  const { sceneFor } = await load('core/settings/scenes.ts')
  const scene = (days, from, to) => ({ id: 's', name: 'S', code: 'x', schedule: { days, from, to } })
  const at = (day, hh, mm) => new Date(2026, 9, 11 + day, hh, mm) // 11 October 2026 is a Sunday

  const work = [scene([1, 2, 3, 4, 5], '09:00', '18:00')]
  check('scenes: weekday inside the window', sceneFor(work, at(1, 10, 0))?.id, 's')
  check('scenes: weekday before the window', sceneFor(work, at(1, 8, 59)), null)
  check('scenes: end of the window is exclusive', sceneFor(work, at(1, 18, 0)), null)
  check('scenes: weekend is outside', sceneFor(work, at(0, 10, 0)), null)

  const night = [scene([5], '22:00', '02:00')] // Fridays, running past midnight
  check('scenes: overnight evening', sceneFor(night, at(5, 23, 0))?.id, 's')
  check('scenes: overnight small hours belong to the day before', sceneFor(night, at(6, 1, 0))?.id, 's')
  check('scenes: overnight not on the wrong morning', sceneFor(night, at(5, 1, 0)), null)
  check('scenes: no schedule never matches', sceneFor([{ id: 'x', name: 'X', code: 'x', schedule: null }], at(1, 10, 0)), null)
}

/* ------------------------------------------------------------------ brands */

{
  const { hostOf, monogram } = await load('features/tiles/brand.ts')
  check('brand: host of a url', hostOf('https://www.youtube.com/watch?v=1'), 'youtube.com')
  check('brand: host of a bare string', hostOf('youtube.com'), '')
  check('brand: monogram from a title', monogram('https://news.ycombinator.com', 'Hacker News'), 'HN')
  check('brand: monogram from a host', monogram('https://github.com'), 'GI')
}

/* ------------------------------------------------------------- tile titles */

{
  const { formatHostTitle } = await load('features/tiles/title.ts')
  check('title: clean domain', formatHostTitle('linear.com'), 'Linear')
  check('title: clean subdomain', formatHostTitle('app.linear.com'), 'Linear')
  check('title: compound tld', formatHostTitle('my-site.co.uk'), 'My Site')
  check('title: hyphenated domain', formatHostTitle('super-cool-tool.io'), 'Super Cool Tool')
  check('title: uppercase acronym', formatHostTitle('my-api.dev'), 'My API')
  check('title: empty', formatHostTitle(''), '')
}

/* ----------------------------------------------------- standard widget sizes */

{
  const { WIDGET_SIZES, SIZE_ORDER, snapSize, sizesFitting, orderSizes, nameOfSize } =
    await load('core/widgets/sizes.ts')
  const all = SIZE_ORDER

  check('size: an exact footprint stays put', snapSize({ w: 2, h: 2 }, all), 'large')
  check('size: a near miss rounds to the nearest', snapSize({ w: 3, h: 2 }, all), 'large')
  check('size: a wide drag reaches the wide size', snapSize({ w: 4, h: 1 }, all), 'wide')
  check('size: a tie goes to the smaller footprint', snapSize({ w: 1, h: 2 }, all), 'small')
  check('size: a huge drag is capped at the largest', snapSize({ w: 9, h: 9 }, all), 'xlarge')
  check(
    'size: undeclared sizes are never chosen',
    snapSize({ w: 1, h: 1 }, ['medium', 'large']),
    'medium',
  )
  check(
    'size: a narrow canvas rules out wide footprints',
    snapSize({ w: 4, h: 2 }, all, 2),
    'large',
  )
  check('size: nothing fits, so the narrowest wins', sizesFitting(['wide', 'xlarge'], 1), ['wide'])
  check('size: declared order does not matter', orderSizes(['xlarge', 'small']), ['small', 'xlarge'])
  check('size: a stored footprint is named', nameOfSize({ w: 4, h: 2 }, all), 'xlarge')
  check('size: every name has a footprint', Object.keys(WIDGET_SIZES).length, SIZE_ORDER.length)
}

/* ------------------------------------------------- widget canvas packing */

{
  const { normalizeLayout, nudgeDown, hasOverlap, stackVertically } =
    await load('core/widgets/layout.ts')
  const { SIZE_ORDER } = await load('core/widgets/sizes.ts')
  const anySize = () => SIZE_ORDER
  const box = (i, x, y, w, h) => ({ i, x, y, w, h })
  const at = (items, i) => items.find((item) => item.i === i)

  // The bug this module exists for: a layout stored against six columns is
  // clamped into two, which used to pile every widget onto the same cell.
  {
    const wide = [box('a', 0, 0, 2, 1), box('b', 2, 0, 2, 1), box('c', 4, 0, 2, 1)]
    const narrow = normalizeLayout(wide, 2, anySize, 'vertical')
    check('pack: a clamped layout does not overlap', hasOverlap(narrow), false)
    check('pack: clamping stacks in reading order', narrow.map((item) => item.y), [0, 1, 2])
  }

  // Growing a widget from the config dialog has to move its neighbours.
  {
    const grown = [box('a', 0, 0, 2, 2), box('b', 0, 1, 2, 1), box('c', 2, 0, 2, 1)]
    const packed = normalizeLayout(grown, 6, anySize, 'vertical')
    check('pack: a grown widget pushes the one below it', hasOverlap(packed), false)
    check('pack: the grown widget keeps its place', at(packed, 'a'), box('a', 0, 0, 2, 2))
    check('pack: the neighbour beside it does not move', at(packed, 'c'), box('c', 2, 0, 2, 1))
    check('pack: the one underneath drops clear', at(packed, 'b').y, 2)
  }

  // Free placement: positions are kept, overlaps are not.
  {
    const stacked = [box('a', 1, 1, 2, 1), box('b', 1, 1, 2, 1)]
    const free = nudgeDown(stacked, 6)
    check('pack: free mode keeps the first where it was', at(free, 'a'), box('a', 1, 1, 2, 1))
    check('pack: free mode does not pull it to the top', at(free, 'a').y, 1)
    check('pack: free mode drops the second clear', at(free, 'b'), box('b', 1, 2, 2, 1))
  }

  check(
    'pack: free mode clamps to the column count',
    nudgeDown([box('a', 5, 0, 2, 1)], 4),
    [box('a', 2, 0, 2, 1)],
  )

  // Left gravity has to wrap rather than run off the right-hand edge.
  {
    const row = [box('a', 0, 0, 4, 1), box('b', 0, 0, 4, 1), box('c', 0, 0, 4, 1)]
    const packed = normalizeLayout(row, 6, anySize, 'horizontal')
    check('pack: left gravity does not overlap', hasOverlap(packed), false)
    check('pack: left gravity wraps at the edge', at(packed, 'b'), box('b', 0, 1, 4, 1))
  }

  check('pack: order is preserved for react keys', normalizeLayout(
    [box('z', 0, 4, 2, 1), box('a', 0, 0, 2, 1)], 6, anySize, 'vertical',
  ).map((item) => item.i), ['z', 'a'])

  check('pack: a pinned widget is never moved', nudgeDown(
    [{ ...box('a', 0, 0, 2, 2), static: true }, box('b', 0, 0, 2, 1)], 6,
  ).map((item) => item.y), [0, 2])

  check('pack: an empty layout is fine', normalizeLayout([], 6, anySize, 'vertical'), [])
  /*
   * Stacking is the one thing a too-narrow window does. Every widget spans the
   * band, keeps its height, and follows the one before it in reading order.
   */
  {
    const wide = [box('a', 0, 0, 2, 1), box('b', 2, 0, 2, 2), box('c', 4, 0, 2, 1)]
    const stack = stackVertically(wide, 1)

    check('stack: everything starts at the left edge', stack.every((i) => i.x === 0), true)
    check('stack: everything spans the band', stack.every((i) => i.w === 1), true)
    check('stack: heights are kept', stack.map((i) => i.h), [1, 2, 1])
    check('stack: rows follow each other with no gaps', stack.map((i) => i.y), [0, 1, 3])
    check('stack: nothing overlaps', hasOverlap(stack), false)
    check('stack: order is preserved for react keys', stack.map((i) => i.i), ['a', 'b', 'c'])

    // Reading order decides the sequence, not the order the array happens in.
    const jumbled = [box('c', 0, 2, 2, 1), box('a', 0, 0, 2, 1), box('b', 2, 0, 2, 1)]
    const ordered = stackVertically(jumbled, 1)
    check(
      'stack: reading order decides the sequence',
      [...ordered].sort((p, q) => p.y - q.y).map((i) => i.i),
      ['a', 'b', 'c'],
    )

    check('stack: an empty layout is fine', stackVertically([], 1), [])
    check('stack: stacking twice changes nothing', stackVertically(stack, 1), stack)
  }

  /*
   * Narrowing has to carry the reader's arrangement down rather than invent a
   * new one. A layout clamped into fewer columns keeps its reading order -
   * top row first, then left to right - which is what makes the narrow view
   * recognisably the same dashboard rather than the same widgets reshuffled.
   */
  {
    const wide = [box('a', 0, 0, 2, 1), box('b', 2, 0, 2, 1), box('c', 4, 0, 2, 1)]
    const readingOrder = (items) =>
      [...items].sort((p, q) => p.y - q.y || p.x - q.x).map((item) => item.i)

    for (const cols of [2, 3, 4, 6]) {
      const narrowed = normalizeLayout(wide, cols, anySize, 'vertical')
      check(`derive: ${cols} columns keeps reading order`, readingOrder(narrowed), ['a', 'b', 'c'])
      check(`derive: ${cols} columns does not overlap`, hasOverlap(narrowed), false)
      check(
        `derive: ${cols} columns stays in the band`,
        narrowed.every((item) => item.x >= 0 && item.x + item.w <= cols),
        true,
      )
    }

    // Narrowing then widening again must land back on the original layout.
    const roundTrip = normalizeLayout(
      normalizeLayout(wide, 6, anySize, 'vertical'),
      6,
      anySize,
      'vertical',
    )
    check('derive: normalising twice is stable', roundTrip, wide)
  }

  /*
   * The resize round-trip, which is the whole reason there is one layout now.
   *
   * A narrow window renders a stack, and renders it from the stored layout
   * every time rather than writing it back. So no sequence of resizes changes
   * what is on disk, and widening always returns the arrangement intact - the
   * failure that used to need a reload, and survived one.
   */
  {
    const wide = [box('a', 0, 0, 2, 2), box('b', 2, 0, 2, 2), box('c', 4, 0, 2, 2)]

    /** What the canvas commits, given whether the band is too narrow to fit. */
    const toStore = (isStacked, stored, emitted) => (isStacked ? stored : emitted)

    let disk = wide
    for (const isStacked of [true, true, false, true, false]) {
      const emitted = isStacked ? stackVertically(disk, 1) : disk
      disk = toStore(isStacked, disk, emitted)
    }
    check('resize: no sequence of resizes rewrites the layout', disk, wide)

    // A stacked canvas emits the stack; storing it would be the old bug.
    check(
      'resize: a stacked canvas never stores what it renders',
      toStore(true, wide, stackVertically(wide, 1)),
      wide,
    )

    // A genuine rearrange at full width is still committed.
    const rearranged = [box('a', 2, 0, 2, 2), box('b', 0, 0, 2, 2), box('c', 4, 0, 2, 2)]
    check('resize: a real rearrangement is stored', toStore(false, wide, rearranged), rearranged)
  }
}

/* ------------------------------------------------- widget layout migration */

{
  const { migrate } = await load('core/settings/migrations.ts')

  const stored = {
    version: 1,
    widgets: {
      columns: 24,
      rowHeight: 56,
      margin: 14,
      instances: [{ id: 'a', type: 'clock' }, { id: 'b', type: 'notes' }],
      layouts: {
        lg: [
          { i: 'a', x: 8, y: 0, w: 8, h: 3 },
          { i: 'b', x: 0, y: 3, w: 6, h: 5 },
        ],
      },
    },
  }
  const after = migrate(stored).widgets

  check('migrate: version is current', migrate(stored).version >= 4, true)
  check('migrate: columns become widgets across', after.columns, 6)
  check('migrate: row height is gone', 'rowHeight' in after, false)
  check('migrate: per-breakpoint layouts are gone', 'layouts' in after, false)
  check('migrate: a wide short widget becomes medium', after.layout[0], {
    i: 'a',
    x: 2,
    y: 0,
    w: 2,
    h: 1,
  })
  // The 2 -> 3 step packs whatever the 1 -> 2 step produced, so the gap the
  // rescale left under the clock is closed on the way through.
  check('migrate: a tall widget becomes large', after.layout[1], {
    i: 'b',
    x: 0,
    y: 0,
    w: 2,
    h: 2,
  })
  truthy('migrate: junk still parses', Boolean(migrate({ version: 1, widgets: { layouts: 7 } })))

  // The 2 -> 3 step separated layouts nothing had ever checked; the 3 -> 4 step
  // then folds them down to the one the reader actually arranged.
  {
    const { hasOverlap } = await load('core/widgets/layout.ts')
    const folded = migrate({
      version: 2,
      widgets: {
        columns: 6,
        instances: [{ id: 'a', type: 'clock' }, { id: 'b', type: 'notes' }],
        layouts: {
          lg: [{ i: 'a', x: 0, y: 0, w: 2, h: 2 }, { i: 'b', x: 2, y: 0, w: 2, h: 1 }],
          sm: [{ i: 'a', x: 0, y: 0, w: 2, h: 2 }, { i: 'b', x: 0, y: 0, w: 2, h: 1 }],
        },
      },
    }).widgets

    check('migrate: the widest layout is the one kept', folded.layout, [
      { i: 'a', x: 0, y: 0, w: 2, h: 2 },
      { i: 'b', x: 2, y: 0, w: 2, h: 1 },
    ])
    check('migrate: the folded layout does not overlap', hasOverlap(folded.layout), false)
    check('migrate: the narrow layouts are dropped', 'layouts' in folded, false)

    // Nothing at `lg` falls through to whatever else was stored.
    const fallback = migrate({
      version: 3,
      widgets: {
        columns: 6,
        instances: [{ id: 'a', type: 'clock' }],
        layouts: { lg: [], sm: [{ i: 'a', x: 0, y: 0, w: 2, h: 1 }] },
      },
    }).widgets
    check('migrate: an empty widest layout falls back', fallback.layout, [
      { i: 'a', x: 0, y: 0, w: 2, h: 1 },
    ])
  }
}

/* -------------------------------------------------------- calendar feeds */

{
  const { parseCalendar, calendarName } = await load('features/widgets/calendar/ics.ts')
  const { normaliseUrl, colorOf, isFreeBusyOnly, probeMessage } = await load(
    'features/widgets/calendar/api.ts',
  )

  const wrap = (body) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:Work\r\n${body}\r\nEND:VCALENDAR`
  const event = (lines) => wrap(`BEGIN:VEVENT\r\n${lines.join('\r\n')}\r\nEND:VEVENT`)
  // A whole month, so expansion has somewhere to land.
  const from = new Date(2026, 2, 1).getTime()
  const to = new Date(2026, 3, 1).getTime()
  const read = (ics) => parseCalendar(ics, from, to)
  const at = (y, m, d, hh = 0, mm = 0) => new Date(y, m - 1, d, hh, mm).getTime()

  check('ics: calendar name', calendarName(wrap('')), 'Work')

  {
    const events = read(
      event(['UID:a', 'SUMMARY:Standup', 'DTSTART:20260304T090000', 'DTEND:20260304T093000']),
    )
    check('ics: one timed event', events.length, 1)
    check('ics: title', events[0].title, 'Standup')
    check('ics: local start', events[0].start, at(2026, 3, 4, 9))
    check('ics: not all day', events[0].allDay, false)
  }

  // Folded lines are the norm from real producers, not an edge case.
  check(
    'ics: folded lines rejoin',
    read(event(['UID:b', 'SUMMARY:A very long meet', ' ing title', 'DTSTART:20260304T090000']))[0]
      .title,
    'A very long meeting title',
  )

  check(
    'ics: escapes are unescaped',
    read(event(['UID:c', 'SUMMARY:Lunch\\, then\; talk', 'DTSTART:20260304T120000']))[0].title,
    'Lunch, then; talk',
  )

  {
    const events = read(event(['UID:d', 'SUMMARY:Off', 'DTSTART;VALUE=DATE:20260310', 'DTEND;VALUE=DATE:20260312']))
    check('ics: all day flag', events[0].allDay, true)
    check('ics: all day starts at local midnight', events[0].start, at(2026, 3, 10))
    check('ics: all day end is exclusive', events[0].end, at(2026, 3, 12))
  }

  check(
    'ics: DURATION sets the end',
    read(event(['UID:e', 'SUMMARY:Call', 'DTSTART:20260304T090000', 'DURATION:PT1H30M']))[0].end,
    at(2026, 3, 4, 10, 30),
  )

  // A VALARM carries its own DTSTART/DURATION; reading them would move the event.
  check(
    'ics: an alarm does not move the event',
    read(
      event([
        'UID:f',
        'SUMMARY:Review',
        'DTSTART:20260304T140000',
        'DTEND:20260304T150000',
        'BEGIN:VALARM',
        'TRIGGER:-PT10M',
        'ACTION:DISPLAY',
        'END:VALARM',
      ]),
    )[0].start,
    at(2026, 3, 4, 14),
  )

  check(
    'ics: cancelled events are dropped',
    read(event(['UID:g', 'SUMMARY:Gone', 'DTSTART:20260304T090000', 'STATUS:CANCELLED'])).length,
    0,
  )

  {
    // A weekly meeting started long before the window still fills this month.
    const weekly = read(
      event([
        'UID:h',
        'SUMMARY:Weekly',
        'DTSTART:20250106T100000',
        'DTEND:20250106T110000',
        'RRULE:FREQ=WEEKLY;BYDAY=MO',
      ]),
    )
    check('ics: weekly recurrence fills the month', weekly.length, 5)
    truthy(
      'ics: every weekly occurrence is a Monday',
      weekly.every((e) => new Date(e.start).getDay() === 1),
    )
    truthy(
      'ics: recurrence keeps the clock time',
      weekly.every((e) => new Date(e.start).getHours() === 10),
    )
  }

  check(
    'ics: BYDAY makes several days a week',
    read(
      event([
        'UID:i',
        'SUMMARY:Gym',
        'DTSTART:20260302T070000',
        'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR',
      ]),
    ).length,
    13,
  )

  check(
    'ics: COUNT stops the series',
    read(event(['UID:j', 'SUMMARY:Three', 'DTSTART:20260302T090000', 'RRULE:FREQ=DAILY;COUNT=3']))
      .length,
    3,
  )

  check(
    'ics: UNTIL stops the series',
    read(
      event(['UID:k', 'SUMMARY:Til', 'DTSTART:20260302T090000', 'RRULE:FREQ=DAILY;UNTIL=20260305T000000Z']),
    ).length,
    3,
  )

  check(
    'ics: INTERVAL skips',
    read(event(['UID:l', 'SUMMARY:Alt', 'DTSTART:20260302T090000', 'RRULE:FREQ=DAILY;INTERVAL=10']))
      .length,
    3,
  )

  check(
    'ics: EXDATE removes one occurrence',
    read(
      event([
        'UID:m',
        'SUMMARY:Daily',
        'DTSTART:20260302T090000',
        'RRULE:FREQ=DAILY;COUNT=4',
        'EXDATE:20260303T090000',
      ]),
    ).length,
    3,
  )

  // A monthly series on the 31st has no February, and must not slide to the 1st.
  check(
    'ics: a monthly 31st skips short months',
    parseCalendar(
      event(['UID:n', 'SUMMARY:Rent', 'DTSTART:20260131T090000', 'RRULE:FREQ=MONTHLY']),
      new Date(2026, 1, 1).getTime(),
      new Date(2026, 2, 1).getTime(),
    ).length,
    0,
  )

  {
    // The moved instance of a weekly meeting replaces its generated occurrence.
    const moved = parseCalendar(
      wrap(
        [
          'BEGIN:VEVENT',
          'UID:o',
          'SUMMARY:Sync',
          'DTSTART:20260302T090000',
          'DTEND:20260302T093000',
          'RRULE:FREQ=WEEKLY;COUNT=3',
          'END:VEVENT',
          'BEGIN:VEVENT',
          'UID:o',
          'RECURRENCE-ID:20260309T090000',
          'SUMMARY:Sync (moved)',
          'DTSTART:20260309T140000',
          'DTEND:20260309T143000',
          'END:VEVENT',
        ].join('\r\n'),
      ),
      from,
      to,
    )
    check('ics: an override does not duplicate its occurrence', moved.length, 3)
    truthy(
      'ics: the override replaces that occurrence',
      moved.some((e) => e.start === at(2026, 3, 9, 14)) &&
        !moved.some((e) => e.start === at(2026, 3, 9, 9)),
    )
  }

  check(
    'ics: an unsupported rule still shows once',
    read(event(['UID:p', 'SUMMARY:Odd', 'DTSTART:20260304T090000', 'RRULE:FREQ=SECONDLY'])).length,
    1,
  )

  {
    // The join link is almost never in URL; it is buried in the description.
    const url = (lines) => read(event(['UID:u', 'SUMMARY:Call', 'DTSTART:20260304T090000', ...lines]))[0].url
    check('ics: URL property is read', url(['URL:https://example.com/a']), 'https://example.com/a')
    check(
      'ics: a link is found in the description',
      url(['DESCRIPTION:Join at https://meet.example.com/abc-def to talk']),
      'https://meet.example.com/abc-def',
    )
    check(
      'ics: URL wins over the description',
      url(['URL:https://example.com/a', 'DESCRIPTION:see https://other.example.com/b']),
      'https://example.com/a',
    )
    check(
      'ics: a sentence full stop is not part of the link',
      url(['DESCRIPTION:Join https://meet.example.com/abc.']),
      'https://meet.example.com/abc',
    )
    check('ics: no link is empty', url(['DESCRIPTION:Bring a pen']), '')
    // These values come off the network and are handed to the browser to open.
    check('ics: a script url is not a link', url(['URL:javascript:alert(1)']), '')
    check(
      'ics: a script url in the description is not a link',
      url(['DESCRIPTION:click javascript:alert(1) now']),
      '',
    )
  }

  /*
   * A calendar shared as free/busy really does send `SUMMARY:Busy` and nothing
   * else. That is indistinguishable from our own placeholder unless the parser
   * says which it was, and the widget needs to know so it can explain the
   * missing titles rather than looking like it failed to read them.
   */
  {
    const named = read(event(['UID:n', 'SUMMARY:Standup', 'DTSTART:20260304T090000']))
    check('ics: a real title is not flagged', named[0].untitled, false)

    const busy = read(event(['UID:f', 'SUMMARY:Busy', 'DTSTART:20260304T090000']))
    check('ics: a free/busy title still reads Busy', busy[0].title, 'Busy')
    truthy('ics: a free/busy event is flagged untitled', busy[0].untitled)

    const blank = read(event(['UID:b', 'DTSTART:20260304T090000']))
    truthy('ics: a missing title is flagged too', blank[0].untitled)
    check('ics: a missing title falls back', blank[0].title, 'Busy')

    // Hidden details means no join link either, so the row must not be clickable.
    check('ics: a free/busy event has no link', busy[0].url, '')
  }

  /*
   * A whole calendar of placeholders is the free/busy case, and the widget says
   * so instead of showing a column of "Busy" that looks like a bug. One real
   * title anywhere means the feed does send details.
   */
  {
    const of = (events) => ({ url: 'https://example.com/c.ics', name: 'Work', color: 0, events })
    const busy = read(event(['UID:f', 'SUMMARY:Busy', 'DTSTART:20260304T090000']))
    const named = read(event(['UID:n', 'SUMMARY:Standup', 'DTSTART:20260304T090000']))

    truthy('cal: an all-placeholder calendar is free/busy', isFreeBusyOnly(of(busy)))
    check('cal: a named calendar is not', isFreeBusyOnly(of(named)), false)
    check('cal: a mixed calendar is not', isFreeBusyOnly(of([...busy, ...named])), false)
    // An empty month is not evidence of anything; it must not accuse the feed.
    check('cal: an empty calendar is not', isFreeBusyOnly(of([])), false)
  }

  /*
   * A work calendar that answers with a sign-in page has a perfectly correct
   * address, so "check the address" is the one thing not worth telling the
   * reader. Each reason has to say something different.
   */
  {
    const url = 'https://calendar.google.com/calendar/ical/x/basic.ics'
    const reasons = ['private', 'missing', 'not-a-calendar', 'unreachable']
    const messages = reasons.map((reason) => probeMessage(reason, url))
    check('probe: every reason says something', messages.filter(Boolean).length, 4)
    check('probe: the reasons differ', new Set(messages).size, 4)
    truthy('probe: a refused feed names the host', messages[0].includes('calendar.google.com'))
    truthy('probe: a refused feed does not blame the address', !/check the address/i.test(messages[0]))
  }

  check('ics: junk is not a calendar', read('not a calendar at all').length, 0)
  check('ics: an empty document is empty', read(''), [])

  check('cal url: webcal becomes https', normaliseUrl('webcal://example.com/a.ics'), 'https://example.com/a.ics')
  check('cal url: a bare host gets a scheme', normaliseUrl('example.com/a.ics'), 'https://example.com/a.ics')
  check('cal url: https survives', normaliseUrl('https://example.com/a.ics'), 'https://example.com/a.ics')
  check('cal url: rubbish is rejected', normaliseUrl('javascript:alert(1)'), '')
  check('cal url: empty is rejected', normaliseUrl('   '), '')
  check('cal colour: wraps', colorOf(8), colorOf(0))
  check('cal colour: a negative index still resolves', colorOf(-1), colorOf(7))
}

/* ------------------------------------------------------ task shorthand */

{
  const { parseDraft, parseDue, dueLabel, daysUntil, addDays, startOfDay, sortItems,
    matchesFilter, dueBucket, toggleFacet, isFilterEmpty, activeFacetCount,
    EMPTY_FILTER } = await load('features/widgets/todo/parse.ts')

  // A Wednesday, so weekday arithmetic has somewhere to go in both directions.
  const today = startOfDay(new Date(2026, 7, 26))
  const draft = (input) => parseDraft(input, today)
  const dayOf = (input) => {
    const due = parseDue(input, today)
    return due === null ? null : daysUntil(due, today)
  }

  check('todo: plain text is just text', draft('buy milk'), { text: 'buy milk', priority: 0, due: 0 })
  check('todo: one bang is high', draft('ship it !').priority, 1)
  check('todo: two bangs are medium', draft('ship it !!').priority, 2)
  check('todo: three bangs are low', draft('ship it !!!').priority, 3)
  check('todo: p-notation works too', draft('ship it p2').priority, 2)
  check('todo: the marker leaves the title', draft('ship it !').text, 'ship it')
  check('todo: a mid-sentence marker still parses', draft('call ! the bank').text, 'call the bank')
  check('todo: a bang inside a word is text', draft('wow!! really').priority, 0)

  check('todo: today', dayOf('today'), 0)
  check('todo: tomorrow', dayOf('tomorrow'), 1)
  check('todo: a span in days', dayOf('3d'), 3)
  check('todo: a span in weeks', dayOf('2w'), 14)
  check('todo: a weekday ahead', dayOf('friday'), 2)
  check('todo: an abbreviated weekday', dayOf('fri'), 2)
  check("todo: today's own weekday means next week", dayOf('wednesday'), 7)
  check('todo: next pushes a week out', dayOf('next friday'), 9)
  check('todo: a day-first date', dayOf('25/12'), daysUntil(startOfDay(new Date(2026, 11, 25)), today))
  check('todo: a past date rolls to next year', dayOf('1/1'), daysUntil(startOfDay(new Date(2027, 0, 1)), today))
  check('todo: an explicit year is respected', dayOf('1/1/2027'), daysUntil(startOfDay(new Date(2027, 0, 1)), today))
  check('todo: an impossible day is not a date', dayOf('32/1'), null)
  check('todo: an impossible month is not a date', dayOf('1/13'), null)
  check('todo: words are not a date', dayOf('the bank'), null)

  check('todo: a date leaves the title', draft('pay rent @ tomorrow').text, 'pay rent')
  check('todo: a date and a priority together', draft('pay rent ! @ friday').priority, 1)
  check('todo: both markers leave the title', draft('pay rent ! @ friday').text, 'pay rent')
  check(
    'todo: unparseable @ text is left alone',
    draft('email @ the bank'),
    { text: 'email @ the bank', priority: 0, due: 0 },
  )
  check('todo: a leading date', draft('@today hello'), { text: 'hello', priority: 0, due: today })
  check('todo: no space after the marker', draft('hello @tomorrow').text, 'hello')
  check('todo: a date mid-line leaves the rest', draft('@today hello there').text, 'hello there')
  check('todo: a two-word date takes both words', draft('@ next friday ship it').due, parseDue('next friday', today))
  check('todo: a two-word date leaves the rest', draft('@ next friday ship it').text, 'ship it')
  check('todo: an unparseable leading @ is text', draft('@bank call them').text, '@bank call them')
  check('todo: an address survives', draft('mail sam@example.com').text, 'mail sam@example.com')
  check(
    'todo: markers are inert while the features are off',
    parseDraft('ship it ! @ friday', today, { priorities: false, dueDates: false }),
    { text: 'ship it ! @ friday', priority: 0, due: 0 },
  )
  check(
    'todo: a date parses while priorities are off',
    parseDraft('ship it @ friday', today, { priorities: false, dueDates: true }).text,
    'ship it',
  )


  /* Ordering. `manual` is the old behaviour and must stay it. */
  {
    const task = (id, priority, due, done = false) => ({ id, priority, due, done })
    const ids = (items) => items.map((item) => item.id).join('')

    const mixed = [
      task('a', 3, addDays(today, 5)),
      task('b', 1, addDays(today, 9)),
      task('c', 0, 0),
      task('d', 2, addDays(today, 1)),
    ]
    check('todo sort: manual keeps insertion order', ids(sortItems(mixed, 'manual')), 'abcd')
    check('todo sort: by priority', ids(sortItems(mixed, 'priority')), 'bdac')
    check('todo sort: by due date', ids(sortItems(mixed, 'due')), 'dabc')
    check('todo sort: undated tasks sort last', ids(sortItems([task('x', 0, 0), task('y', 0, addDays(today, 1))], 'due')), 'yx')
    check(
      'todo sort: unprioritised tasks sort last',
      ids(sortItems([task('x', 0, 0), task('y', 3, 0)], 'priority')),
      'yx',
    )

    const withDone = [task('a', 1, 0, true), task('b', 3, 0), task('c', 2, 0)]
    check('todo sort: done sinks under manual', ids(sortItems(withDone, 'manual')), 'bca')
    check('todo sort: done sinks under priority', ids(sortItems(withDone, 'priority')), 'cba')
    check('todo sort: sorting does not mutate', ids(withDone), 'abc')
  }


  /* Filters. */
  {
    const task = (text, priority, due, done = false) => ({ text, priority, due, done })
    const overdue = task('overdue', 2, addDays(today, -2))
    const dueNow = task('today', 3, today)
    const soon = task('soon', 2, addDays(today, 4))
    const later = task('later', 1, addDays(today, 40))
    const undated = task('undated', 0, 0)
    const finished = task('finished', 1, today, true)
    const all = [overdue, dueNow, soon, later, undated, finished]
    const shown = (filter) =>
      all.filter((item) => matchesFilter(item, { ...EMPTY_FILTER, ...filter }, today))
        .map((item) => item.text).join(',')

    check('todo bucket: overdue', dueBucket(addDays(today, -1), today), 'overdue')
    check('todo bucket: today', dueBucket(today, today), 'today')
    check('todo bucket: this week', dueBucket(addDays(today, 7), today), 'week')
    check('todo bucket: later', dueBucket(addDays(today, 8), today), 'later')
    check('todo bucket: undated', dueBucket(0, today), 'none')

    check('todo filter: empty shows everything', shown({}), 'overdue,today,soon,later,undated,finished')
    check('todo filter: one status', shown({ status: ['done'] }), 'finished')
    check('todo filter: both statuses is everything', shown({ status: ['active', 'done'] }), 'overdue,today,soon,later,undated,finished')
    check('todo filter: one priority', shown({ priority: [2] }), 'overdue,soon')
    check('todo filter: priorities are ORed', shown({ priority: [1, 3] }), 'today,later,finished')
    check('todo filter: priority zero is "none"', shown({ priority: [0] }), 'undated')
    check('todo filter: one bucket', shown({ due: ['overdue'] }), 'overdue')
    check('todo filter: buckets are ORed', shown({ due: ['overdue', 'today'] }), 'overdue,today,finished')
    check('todo filter: facets are ANDed', shown({ priority: [1], due: ['later'] }), 'later')
    check('todo filter: an impossible combination is empty', shown({ priority: [3], due: ['later'] }), '')
    check('todo filter: text matches a substring', shown({ text: 'over' }), 'overdue')
    check('todo filter: text ignores case', shown({ text: 'OVER' }), 'overdue')
    check('todo filter: text combines with a facet', shown({ text: 'e', priority: [1] }), 'later,finished')
    check('todo filter: whitespace is not a search', shown({ text: '   ' }), 'overdue,today,soon,later,undated,finished')

    check('todo filter: empty is empty', isFilterEmpty(EMPTY_FILTER), true)
    check('todo filter: a set facet is not empty', isFilterEmpty({ ...EMPTY_FILTER, due: ['today'] }), false)
    check('todo filter: blank text is still empty', isFilterEmpty({ ...EMPTY_FILTER, text: '  ' }), true)
    check('todo filter: counts the facets in use', activeFacetCount({ status: ['done'], priority: [1], due: [], text: 'x' }), 3)
    check('todo filter: no facets counts zero', activeFacetCount(EMPTY_FILTER), 0)

    check('todo facet: toggling adds', toggleFacet([], 'today'), ['today'])
    check('todo facet: toggling again removes', toggleFacet(['today'], 'today'), [])
    check('todo facet: toggling keeps the others', toggleFacet(['today', 'week'], 'today'), ['week'])
  }

  check('todo: label for today', dueLabel(today, today, 'en-GB'), 'Today')
  check('todo: label for tomorrow', dueLabel(addDays(today, 1), today, 'en-GB'), 'Tomorrow')
  check('todo: label for this week is a weekday', dueLabel(addDays(today, 2), today, 'en-GB'), 'Friday')
  check('todo: label for overdue', dueLabel(addDays(today, -3), today, 'en-GB'), '3 days ago')
  // Against Intl rather than a literal: month abbreviations differ by ICU version.
  check(
    'todo: label for far off is a date',
    dueLabel(addDays(today, 30), today, 'en-GB'),
    new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(addDays(today, 30)),
  )
}

/* Slate codes: the arrangement, shared without the content */

{
  const { encodeSlate, decodeSlate, applySlate, encodePayload } = await load(
    'core/settings/slateCode.ts',
  )
  const { SLATE_PRESETS } = await load('core/settings/slatePresets.ts')
  const { Settings } = await load('core/settings/schema.ts')

  // A profile with something worth leaking in it: a secret calendar address, a
  // city, and a list of sites.
  const mine = Settings.parse({
    widgets: {
      instances: [
        { id: 'w1', type: 'calendar', config: { sources: [{ url: 'https://cal/secret.ics', name: 'Work', color: 0 }] } },
        { id: 'w2', type: 'weather', config: { place: 'Hyderabad' } },
      ],
      layout: [
        { i: 'w1', x: 0, y: 0, w: 2, h: 2 },
        { i: 'w2', x: 2, y: 0, w: 2, h: 1 },
      ],
      columns: 6,
    },
    tiles: { items: [{ id: 't1', url: 'https://example.com/private', title: 'Payroll' }] },
  })

  const code = encodeSlate(mine)
  truthy('slate: a code is recognisable', code.startsWith('ns1.'))

  /*
   * The guarantee the format exists for. A code is pasted into chat by people
   * who will not decode it first, so this checks the encoded text itself rather
   * than trusting the shape of the payload.
   */
  {
    const decoded = Buffer.from(
      code.slice(4).replace(/-/g, '+').replace(/_/g, '/'),
      'base64',
    ).toString('utf8')
    check('slate: no calendar address travels', decoded.includes('secret.ics'), false)
    check('slate: no place name travels', decoded.includes('Hyderabad'), false)
    check('slate: no tile url travels', decoded.includes('example.com'), false)
    check('slate: no tile title travels', decoded.includes('Payroll'), false)
    // What it does carry: which widgets, and where.
    truthy('slate: the widget types travel', decoded.includes('calendar') && decoded.includes('weather'))
  }

  const read = decodeSlate(code)
  check('slate: both widgets are carried', read.widgets.length, 2)
  check('slate: the footprint is carried', read.widgets[0], {
    type: 'calendar', surface: null, x: 0, y: 0, w: 2, h: 2,
  })

  // Applying onto a different profile: the grid is replaced, content is not.
  {
    let n = 0
    const mint = () => `new-${(n += 1)}`
    const theirs = Settings.parse({
      tiles: { items: [{ id: 'keep', url: 'https://theirs.example', title: 'Theirs' }] },
    })
    const after = applySlate(theirs, code, mint)

    check('slate: the grid is replaced', after.widgets.instances.length, 2)
    check('slate: ids are minted fresh', after.widgets.instances[0].id, 'new-1')
    check('slate: the layout follows the ids', after.widgets.layout[0].i, 'new-1')
    check('slate: widgets start on their own defaults', after.widgets.instances[0].config, {})
    // The half that must survive untouched.
    check('slate: their tiles are untouched', after.tiles.items.length, 1)
    check('slate: their tile is the same one', after.tiles.items[0].title, 'Theirs')
  }

  // A code naming a widget this build does not have must not leave a hole.
  {
    const odd = encodePayload({
      name: '', columns: 6, margin: 14, compact: 'vertical', layout: {},
      widgets: [
        { type: 'clock', surface: null, x: 0, y: 0, w: 2, h: 1 },
        { type: 'from-the-future', surface: null, x: 2, y: 0, w: 2, h: 1 },
      ],
    })
    const after = applySlate(Settings.parse({}), odd, () => 'only', (type) => type === 'clock')
    check('slate: an unknown widget is dropped', after.widgets.instances.length, 1)
    check('slate: the known one survives', after.widgets.instances[0].type, 'clock')
    check('slate: no layout cell is orphaned', after.widgets.layout.length, 1)
  }

  // Damaged input is reported, never applied.
  {
    const refuses = (code) => {
      try { decodeSlate(code); return false } catch { return true }
    }
    truthy('slate: a theme code is not a slate code', refuses('nt1.abc'))
    truthy('slate: junk is refused', refuses('ns1.not-base64-at-all!!'))
    truthy('slate: an empty code is refused', refuses(''))
  }

  /* Every shipped preset has to be one the importer can actually apply. */
  {
    let n = 0
    const mint = () => `p-${(n += 1)}`
    truthy('slate: presets are shipped', SLATE_PRESETS.length > 0)
    for (const preset of SLATE_PRESETS) {
      const after = applySlate(Settings.parse({}), encodePayload(preset), mint)
      check(`slate: the ${preset.id} preset applies`, after.widgets.instances.length, preset.widgets.length)
      // Inside the grid it declares, or it lands half off the canvas.
      const fits = preset.widgets.every((w) => w.x >= 0 && w.x + w.w <= preset.columns)
      truthy(`slate: the ${preset.id} preset fits its columns`, fits)
      // Two widgets in one cell is a layout nobody designed.
      const cells = new Set()
      let overlap = false
      for (const w of preset.widgets) {
        for (let x = w.x; x < w.x + w.w; x += 1) {
          for (let y = w.y; y < w.y + w.h; y += 1) {
            if (cells.has(`${x},${y}`)) overlap = true
            cells.add(`${x},${y}`)
          }
        }
      }
      check(`slate: the ${preset.id} preset does not overlap`, overlap, false)
    }
  }
}

/* The community gallery: entries are untrusted until validated */

{
  const { validateEntry, overlaps } = await load('core/settings/slateGallery.ts')
  const { encodePayload } = await load('core/settings/slateCode.ts')

  const code = (widgets) =>
    encodePayload({ name: '', columns: 6, margin: 14, compact: 'vertical', layout: {}, widgets })
  const one = code([{ type: 'clock', surface: null, x: 0, y: 0, w: 2, h: 1 }])
  const entry = {
    id: 'nice-one',
    name: 'Nice One',
    description: 'A tidy grid.',
    author: 'octocat',
    code: one,
    added: '2026-09-12',
  }

  const refuses = (patch, known = () => true) => {
    try {
      validateEntry({ ...entry, ...patch }, known)
      return false
    } catch {
      return true
    }
  }

  truthy('gallery: a good entry is accepted', validateEntry(entry).entry.id === 'nice-one')

  /*
   * An entry is written by whoever opened the pull request and is rendered in
   * the extension and on the site. A reviewer reading a diff is not a parser, so
   * these are refused in code rather than asked for in a contributing guide.
   */
  truthy('gallery: markup in a name is refused', refuses({ name: '<script>alert(1)</script>' }))
  truthy('gallery: markup in a description is refused', refuses({ description: '<img onerror=x>' }))
  // Bidi overrides reorder text, so a name reads one way in review and another in the gallery.
  truthy('gallery: a bidi override is refused', refuses({ name: 'Focus\u202egnittes' }))
  truthy('gallery: a zero-width character is refused', refuses({ name: 'Fo\u200bcus' }))
  truthy('gallery: a newline in a description is refused', refuses({ description: 'a\nb' }))
  truthy('gallery: an overlong description is refused', refuses({ description: 'x'.repeat(200) }))
  truthy('gallery: an empty name is refused', refuses({ name: '   ' }))

  // The id is the file name, so it must not be able to escape the folder.
  truthy('gallery: a traversing id is refused', refuses({ id: '../../etc/passwd' }))
  truthy('gallery: an uppercase id is refused', refuses({ id: 'MixedCase' }))
  truthy('gallery: a bogus author is refused', refuses({ author: 'not a user!' }))
  truthy('gallery: a date in the wrong order is refused', refuses({ added: '12-09-2026' }))

  // The code has to be a slate, and one this build can actually draw.
  truthy('gallery: a theme code is refused', refuses({ code: 'nt1.abc' }))
  truthy('gallery: a damaged code is refused', refuses({ code: 'ns1.!!!!' }))
  truthy('gallery: an empty slate is refused', refuses({ code: code([]) }))
  truthy('gallery: an unknown widget type is refused', refuses({}, (type) => type !== 'clock'))

  // Two faults a reviewer cannot see in a diff of base64.
  truthy(
    'gallery: a widget outside the grid is refused',
    refuses({ code: code([{ type: 'clock', surface: null, x: 5, y: 0, w: 4, h: 1 }]) }),
  )
  truthy(
    'gallery: overlapping widgets are refused',
    refuses({
      code: code([
        { type: 'clock', surface: null, x: 0, y: 0, w: 2, h: 1 },
        { type: 'notes', surface: null, x: 1, y: 0, w: 2, h: 1 },
      ]),
    }),
  )

  /*
   * Credit is two things: the account that was verified against the pull
   * request, and an optional name to show instead. The account is never
   * replaced by the display name, because only one of them was checked.
   */
  {
    const { creditOf } = await load('core/settings/slateGallery.ts')
    check('gallery: credit falls back to the username', creditOf(entry), {
      label: 'octocat',
      username: 'octocat',
    })
    const named = validateEntry({ ...entry, credit: 'Ada Lovelace' }).entry
    check('gallery: a display name is shown instead', creditOf(named), {
      label: 'Ada Lovelace',
      username: 'octocat',
    })
    // Whatever it is called, it is still rendered text and still held to the rules.
    truthy('gallery: markup in a display name is refused', refuses({ credit: '<b>x</b>' }))
    truthy('gallery: an overlong display name is refused', refuses({ credit: 'x'.repeat(80) }))
  }

  check(
    'gallery: widgets side by side do not overlap',
    overlaps({
      widgets: [
        { type: 'clock', surface: null, x: 0, y: 0, w: 2, h: 1 },
        { type: 'notes', surface: null, x: 2, y: 0, w: 2, h: 1 },
      ],
    }),
    false,
  )
}

/* Staged settings (draft) */

{
  const { isStagedPath, stagedDiff, rebase } = await load('core/settings/staged.ts')
  const { Settings } = await load('core/settings/schema.ts')
  const { getPath, setPath } = await load('core/util/path.ts')

  // Knobs are held for confirmation; content is written straight through.
  truthy('staged: a radius is staged', isStagedPath('appearance.radius'))
  truthy('staged: a nested background knob is staged', isStagedPath('background.gradient.from'))
  truthy('staged: a tile knob is staged', isStagedPath('tiles.radius'))
  check('staged: the tile list is not', isStagedPath('tiles.items'), false)
  check('staged: a tile inside the list is not', isStagedPath('tiles.items.2.title'), false)
  check('staged: tile pages are not', isStagedPath('tiles.pages'), false)
  check('staged: the remembered pane is not', isStagedPath('layout.lastPane'), false)
  check('staged: a dragged widget layout is not', isStagedPath('widgets.layout'), false)
  check('staged: widget instances are not', isStagedPath('widgets.instances'), false)
  check('staged: uploaded slideshow media is not', isStagedPath('background.slideshow.blobIds'), false)
  // ...but the slideshow's own knobs still are.
  truthy('staged: the slideshow interval is', isStagedPath('background.slideshow.intervalMinutes'))
  truthy('staged: a widget column count is', isStagedPath('widgets.columns'))
  check('staged: an unknown tree is not', isStagedPath('sync.provider'), false)

  const base = Settings.parse({})
  check('diff: nothing changed', stagedDiff(base, base), [])

  // A sync pull replaces the whole object while the panel may be open. It
  // arrives on its own schedule, so it rebases rather than discarding.
  {
    const saved = Settings.parse({})
    const draft = setPath(saved, 'background.dim', 0.8)
    const pulled = setPath(saved, 'tiles.gap', 30)

    const kept = rebase(saved, draft, pulled)
    check('sync: an edit in progress survives a pull', kept?.background.dim, 0.8)
    check('sync: and the pulled value lands', kept?.tiles.gap, 30)
  }

  // Writes are debounced, so several can be in flight at once. One remembered
  // string is not enough: the tab sees its own earlier write come back, takes
  // it for someone else's and rebases the open draft onto it.
  {
    const track = (useSet) => {
      let one = ''
      const set = new Set()
      const remember = (v) => (useSet ? set.add(JSON.stringify(v)) : (one = JSON.stringify(v)))
      const isOurs = (v) =>
        useSet ? set.delete(JSON.stringify(v)) : JSON.stringify(v) === one

      let saved = Settings.parse({})
      remember(saved)
      const echoes = []
      const write = (value) => {
        const next = setPath(saved, 'background.slideshow.blobIds', value)
        remember(next)
        saved = next
        echoes.push(next)
      }
      write(['a'])
      write(['a', 'b'])
      return echoes.filter((e) => !isOurs(e)).length
    }

    check('echo: one slot mistakes an earlier write for a stranger', track(false), 1)
    check('echo: every write of ours is recognised', track(true), 0)
  }

  // Saving writes the edited paths, not the whole draft: a picture added while
  // the panel was open must not be undone by saving an unrelated knob.
  {
    const saved = Settings.parse({})
    const draft = setPath(saved, 'background.slideshow.shuffle', false)

    const committed = setPath(saved, 'background.slideshow.blobIds', ['a', 'b'])

    const edited = stagedDiff(saved, draft)
    check('save: only the edited path is pending', edited, ['background.slideshow.shuffle'])

    const savedNow = edited.reduce((acc, p) => setPath(acc, p, getPath(draft, p)), committed)
    check('save: the edit lands', savedNow.background.slideshow.shuffle, false)
    check('save: the pictures survive', savedNow.background.slideshow.blobIds, ['a', 'b'])
  }

  /*
   * A staged write must be a pure state updater. React replays the updater queue,
   * so a staged write that enqueues a *second* update from inside another one is
   * replayed too, re-applying a value the reader has already moved past: dragging
   * a slider down would snap back up to the highest value visited.
   *
   * `apply` is the queue React keeps, drained twice to stand for that replay.
   */
  {
    const saved = Settings.parse({})
    const write = (queue, value) =>
      queue.push((current) => setPath(current ?? saved, 'widgets.columns', value))

    // What a staged `set` must be: one draft updater per call, and no side effect
    // that a replay could run again.
    const pure = []
    for (const value of [10, 9, 8, 7]) write(pure, value)

    const drain = (queue) => queue.reduce((draft, step) => step(draft), null)
    check('staged: a drag ends on the last value', drain(pure).widgets.columns, 7)

    // The replay: React runs the queue again from the base state. A pure queue
    // lands on the same value; the old nested form re-enqueued each stale write.
    const replayed = [...pure, ...pure]
    check('staged: a replayed queue lands on the same value', drain(replayed).widgets.columns, 7)

    // The bug, stated directly: had the writes been re-enqueued in their original
    // order after the newest one, the highest value visited would win.
    const stale = [...pure.slice(1), pure[0]]
    truthy(
      'staged: a stale replay would resurrect an old value',
      drain(stale).widgets.columns === 10,
    )
  }

  /*
   * Picking a wallpaper writes the blob id (immediate) and `background.type`
   * (staged) in one recipe. With settings open there is a draft holding the old
   * type, and the draft is what the page and the preview render - so the commit
   * landed and nothing changed on screen until the draft was saved or discarded.
   */
  {
    const saved = Settings.parse({})
    // Settings open with one unrelated knob nudged, so a draft exists.
    const draft = setPath(saved, 'appearance.radius', 4)
    // "Use" on an image: type and blob id together.
    const committed = setPath(
      setPath(saved, 'background.type', 'image'),
      'background.image.blobId',
      'img_1',
    )

    check(
      'wallpaper: a stale draft used to hide the new type',
      getPath(draft, 'background.type'),
      getPath(saved, 'background.type'),
    )

    const next = rebase(saved, draft, committed)
    check('wallpaper: the committed type shows through', next.background.type, 'image')
    check('wallpaper: the blob id comes with it', next.background.image.blobId, 'img_1')
    check('wallpaper: the edit in progress survives', next.appearance.radius, 4)
  }

  // Nothing edited means nothing to carry: the commit stands on its own.
  check('rebase: an untouched draft is dropped', rebase(base, base, base), null)

  const radius = { ...base, appearance: { ...base.appearance, radius: 4 } }
  check('diff: one knob', stagedDiff(base, radius), ['appearance.radius'])

  // Edited and put back is clean; the bar has to disappear again.
  check('diff: edited back to saved', stagedDiff(base, { ...radius, appearance: base.appearance }), [])

  const two = {
    ...radius,
    layout: { ...base.layout, gap: 40 },
  }
  check('diff: counted per leaf', stagedDiff(base, two).length, 2)

  // Content changes never reach the save bar, however they were made.
  const withTile = {
    ...base,
    tiles: { ...base.tiles, items: [{ id: 'x', url: 'https://a.b', title: 'A' }] },
  }
  check('diff: a new tile is not a pending change', stagedDiff(base, withTile), [])

  const bothPaneAndKnob = {
    ...radius,
    layout: { ...base.layout, lastPane: 'tiles' },
  }
  check('diff: the remembered pane is skipped', stagedDiff(base, bothPaneAndKnob), ['appearance.radius'])
}

/* Theme vars */

{
  const { themeVars, themeFlags, resolveMode, resolvePalette, resolveAccent } = await load(
    'core/theme/themeVars.ts',
  )
  const { Settings } = await load('core/settings/schema.ts')
  const base = Settings.parse({})

  check('theme: auto follows dark', resolveMode('auto', true), 'dark')
  check('theme: auto follows light', resolveMode('auto', false), 'light')
  check('theme: explicit wins over preference', resolveMode('light', true), 'light')

  const palette = resolvePalette(base.appearance, 'dark')
  const accent = resolveAccent({ ...base.appearance, accentSource: 'preset' }, palette, null)
  check('theme: preset accent comes from the palette', accent, palette.accent)
  check(
    'theme: custom accent is taken as given',
    resolveAccent({ ...base.appearance, accentSource: 'custom', accent: '#ff0000' }, palette, null),
    '#ff0000',
  )

  // The preview paints these onto a wrapper, so the map has to be complete.
  const vars = themeVars(base.appearance, palette, accent)
  truthy('theme: vars carry the background', Boolean(vars['--bg']))
  truthy('theme: vars carry the radius', vars['--radius'].endsWith('px'))
  check('theme: radius follows the setting', themeVars({ ...base.appearance, radius: 3 }, palette, accent)['--radius'], '3px')
  check('theme: motion is off when animations are', themeVars({ ...base.appearance, animations: false }, palette, accent)['--motion'], '0')
  check('theme: flags carry the mode', themeFlags(base.appearance, 'light').mode, 'light')
}

/* ------------------------------------------------------------- first run */

{
  const { parseState, withTask, allDone, fresh } = await load('features/onboarding/state.ts')
  check('onboarding: no record is finished', parseState(undefined), null)
  check('onboarding: done is finished', parseState({ stage: 'done' }), null)
  check('onboarding: junk is finished', parseState({ stage: 'nope' }), null)
  check('onboarding: welcome resumes', parseState({ stage: 'welcome' })?.stage, 'welcome')
  check('onboarding: seed defaults on', parseState({ stage: 'tour' })?.seed, true)
  check('onboarding: seed off is kept', parseState({ stage: 'tour', seed: false })?.seed, false)
  check('onboarding: unknown tasks dropped', parseState({ stage: 'checklist', tasks: ['widget', 'x'] })?.tasks, ['widget'])
  const once = withTask(fresh('checklist'), 'palette')
  check('onboarding: a task is recorded once', withTask(once, 'palette').tasks, ['palette'])
  check('onboarding: partial is not done', allDone(once), false)
  check('onboarding: all three is done', allDone(withTask(withTask(once, 'widget'), 'arrange')), true)
}

{
  const { trackableHost, totals, formatDuration, daysBack, dayKey, daySeconds } = await load('core/stats/store.ts')
  check('stats: www is folded', trackableHost('https://www.github.com/a/b?c=1'), 'github.com')
  check('stats: only the host is kept', trackableHost('https://mail.google.com/mail/u/0/#inbox'), 'mail.google.com')
  check('stats: extension pages are not sites', trackableHost('chrome-extension://abc/newtab.html'), null)
  check('stats: browser pages are not sites', trackableHost('chrome://settings'), null)
  check('stats: no url is nothing', trackableHost(undefined), null)
  check('stats: seconds', formatDuration(42), '42 s')
  check('stats: minutes', formatDuration(12 * 60 + 20), '12 min')
  check('stats: hours and minutes', formatDuration(3 * 3600 + 12 * 60), '3 h 12 min')
  check('stats: whole hours', formatDuration(7200), '2 h')
  const merged = totals([
    { seconds: { 'a.com': 60, 'b.com': 300 }, visits: { 'a.com': 2, 'b.com': 1 } },
    { seconds: { 'a.com': 600 }, visits: { 'a.com': 1, 'c.com': 4 } },
  ])
  check('stats: totals sum across days, longest first', merged.map((site) => `${site.host}:${site.seconds}:${site.visits}`), ['a.com:660:3', 'b.com:300:1', 'c.com:0:4'])
  check('stats: a day adds up', daySeconds({ seconds: { 'a.com': 5, 'b.com': 7 }, visits: {} }), 12)
  const week = daysBack(7, new Date(2026, 0, 3))
  check('stats: days run oldest to newest, across a year', [week[0], week[6]], ['2025-12-28', '2026-01-03'])
  check('stats: day keys are local dates', dayKey(new Date(2026, 11, 31, 23, 59)), '2026-12-31')
}

/* ------------------------------------------------------------------ dock */

{
  const { Settings, Tile } = await load('core/settings/schema.ts')
  const { dockPinned, toggleDockPin, isDocked } = await load('features/tiles/dock.ts')
  const base = Settings.parse({})
  base.tiles.items = ['a', 'b', 'c', 'd', 'e'].map((id) => Tile.parse({ id, url: `https://${id}.com/` }))
  base.layout.dockCount = 3
  const ids = (settings) => dockPinned(settings).map((tile) => tile.id)
  check('dock: before any choice it shows the first tiles, up to the count', ids(base), ['a', 'b', 'c'])
  const pinned = toggleDockPin(base, 'e')
  check('dock: the first pin keeps what was showing and adds to it', ids(pinned), ['a', 'b', 'c', 'e'])
  const unpinned = toggleDockPin(base, 'b')
  check('dock: the first unpin removes only that one', ids(unpinned), ['a', 'c'])
  let emptied = base
  for (const id of ['a', 'b', 'c']) emptied = toggleDockPin(emptied, id)
  check('dock: unpinning everything leaves it empty, not back to the first tiles', ids(emptied), [])
  const deleted = { ...pinned, tiles: { ...pinned.tiles, items: pinned.tiles.items.filter((tile) => tile.id !== 'a') } }
  check('dock: a deleted tile drops out of the pins', ids(deleted), ['b', 'c', 'e'])
  check('dock: isDocked follows the pins', [isDocked(pinned, 'e'), isDocked(pinned, 'd')], [true, false])
}

/* ------------------------------------------------------------------ styles */

{
  // The minifier folds a `-webkit-backdrop-filter` and `backdrop-filter` pair into the prefixed
  // one alone, which Chrome ignores: every glass surface shipped with no blur until this was found.
  const { readdirSync, readFileSync } = await import('node:fs')
  const { join } = await import('node:path')
  const walk = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(dir, entry.name)) : entry.name.endsWith('.css') ? [join(dir, entry.name)] : [],
    )
  const prefixed = walk('src').filter((file) => readFileSync(file, 'utf8').includes('-webkit-backdrop-filter'))
  check('styles: no -webkit-backdrop-filter, which hides the real one from Chrome', prefixed, [])
}

/* ------------------------------------------------------------------ output */

console.log(`${passed} checks passed, ${failures.length} failed`)
if (failures.length) {
  console.log('\n' + failures.map((f) => '  ' + f).join('\n'))
  process.exitCode = 1
}
