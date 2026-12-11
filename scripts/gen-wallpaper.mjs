/**
 * Draws the built-in wallpapers: layered ridgelines under a low sun or moon, with pen
 * outlines, hatching and a dot grid. Seeded, so output is stable. Writes JPEGs and
 * thumbnails to public/wallpapers (and the thumbnails to the website), plus the PNG the marketing shots sit on.
 *
 *   node scripts/gen-wallpaper.mjs
 *   node scripts/gen-wallpaper.mjs --only=haze,neon
 */
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const here = dirname(fileURLToPath(import.meta.url))
const outDir = resolve(here, '../public/wallpapers')
const marketingFile = resolve(here, '../marketing/assets/wallpaper.png')
// The website shows every built-in wallpaper, from the same thumbnails the settings use.
const siteDir = resolve(here, '../marketing/site/img/wallpapers')

const W = 2560
const H = 1600

const THEMES = {
  dawn: {
    seed: 7,
    sky: ['#10302A', '#25594C', '#7FB89B', '#EDE2A4', '#F6D56B'],
    sun: ['#FFF8D2', '#F6D55C'], sunStroke: '#7A5A10', glow: '#FFF1A8', line: '#FFF6D6',
    ridges: ['#8DBFA2', '#5C9A81', '#3A7562', '#25544A', '#15352F'], ink: '#07201B', stars: 0.6,
  },
  dusk: {
    seed: 21,
    sky: ['#1B1838', '#4F3469', '#C9667F', '#F2A97A', '#FBD38D'],
    sun: ['#FFF0CC', '#FFC66B'], sunStroke: '#8A4B14', glow: '#FFD9A0', line: '#FFE9CC',
    ridges: ['#8A5A8C', '#6A4577', '#4C3262', '#33224B', '#1F1433'], ink: '#140C24', stars: 0.5,
  },
  night: {
    seed: 33,
    sky: ['#060A1C', '#0F1F4A', '#2A4F8E', '#6C8FC4', '#B7CDE8'],
    sun: ['#FFFDF0', '#DCE4F2'], sunStroke: '#4C5F82', glow: '#CFE0FF', line: '#DCE8FF',
    ridges: ['#3A5E96', '#294674', '#1B325A', '#12233F', '#0A152B'], ink: '#050A18', stars: 0.9,
  },
  mist: {
    seed: 45,
    sky: ['#C5DDD2', '#DCEBDD', '#F1EFD2', '#FAE9B2', '#F8D96B'],
    sun: ['#FFF6CC', '#F8D96B'], sunStroke: '#9A7A12', glow: '#FFF3B8', line: '#FFFFFF',
    ridges: ['#BCD6C5', '#9CC0AB', '#7CA891', '#5E8D78', '#447360'], ink: '#27463A', stars: 0,
  },
}

function draw(theme) {
  let seed = theme.seed
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }

  const ridge = (base, amp, bands) => {
    const waves = Array.from({ length: bands }, (_, i) => ({
      f: ((1 + i * 1.7) / W) * Math.PI * 2,
      a: amp / (1 + i * 1.3),
      p: rand() * Math.PI * 2,
    }))
    const points = []
    for (let x = -40; x <= W + 40; x += 16) {
      points.push([x, base - waves.reduce((sum, w) => sum + w.a * Math.sin(w.f * x + w.p), 0)])
    }
    const top = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y.toFixed(1)}`).join('')
    return { top, fill: `${top}L${W + 40} ${H + 40}L-40 ${H + 40}Z`, minY: Math.min(...points.map((p) => p[1])) }
  }

  const specs = [
    [950, 120, 4],
    [1040, 150, 5],
    [1150, 170, 5],
    [1270, 150, 4],
    [1400, 110, 4],
  ]
  const layers = specs.map(([base, amp, bands], i) => ({ color: theme.ridges[i], ...ridge(base, amp, bands) }))

  const stars = Array.from({ length: 70 }, () => {
    const x = rand() * W
    const y = rand() * 520
    return theme.stars
      ? `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(1 + rand() * 2).toFixed(1)}" fill="${theme.line}" opacity="${(rand() * theme.stars).toFixed(2)}"/>`
      : ''
  }).join('')

  const hatch = layers
    .map(
      (l, i) => `
  <linearGradient id="fade${i}" gradientUnits="userSpaceOnUse" x1="0" y1="${l.minY}" x2="0" y2="${l.minY + 340}">
    <stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
  <mask id="m${i}"><rect width="${W}" height="${H}" fill="url(#fade${i})"/></mask>
  <clipPath id="c${i}"><path d="${l.fill}"/></clipPath>`,
    )
    .join('')

  const stops = theme.sky
    .map((color, i) => `<stop offset="${[0, 0.3, 0.5, 0.6, 0.68][i]}" stop-color="${color}"/>`)
    .join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient>
  <radialGradient id="sun"><stop offset="0" stop-color="${theme.sun[0]}"/><stop offset="1" stop-color="${theme.sun[1]}"/></radialGradient>
  <radialGradient id="glow"><stop offset="0" stop-color="${theme.glow}" stop-opacity=".55"/><stop offset="1" stop-color="${theme.glow}" stop-opacity="0"/></radialGradient>
  <pattern id="lines" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
    <line x1="0" y1="0" x2="0" y2="16" stroke="${theme.ink}" stroke-width="2.4" opacity=".5"/></pattern>
  <pattern id="dots" width="40" height="40" patternUnits="userSpaceOnUse"><circle cx="20" cy="20" r="1.7" fill="${theme.line}" opacity=".26"/></pattern>
  <filter id="wobble" x="-2%" y="-2%" width="104%" height="104%">
    <feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="2" seed="3" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="7"/></filter>
  <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="9"/>
    <feColorMatrix values="0 0 0 0 .1  0 0 0 0 .12  0 0 0 0 .1  0 0 0 .55 0"/></filter>
  ${hatch}
</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
${stars}
<circle cx="1760" cy="860" r="520" fill="url(#glow)"/>
<g filter="url(#wobble)" fill="none" stroke="${theme.line}" stroke-width="3" opacity=".5">
  <circle cx="1760" cy="860" r="250"/><circle cx="1760" cy="860" r="330" opacity=".6"/><circle cx="1760" cy="860" r="420" opacity=".35"/></g>
<circle cx="1760" cy="860" r="180" fill="url(#sun)"/>
<g filter="url(#wobble)"><circle cx="1760" cy="860" r="180" fill="none" stroke="${theme.sunStroke}" stroke-width="3" opacity=".45"/></g>
${layers
  .map(
    (l, i) => `<g filter="url(#wobble)">
  <path d="${l.fill}" fill="${l.color}"/>
  <g clip-path="url(#c${i})" mask="url(#m${i})"><rect width="${W}" height="${H}" fill="url(#lines)"/></g>
  <path d="${l.top}" fill="none" stroke="${theme.ink}" stroke-width="3.2" opacity=".6"/>
  <path d="${l.top}" transform="translate(0 7)" fill="none" stroke="${theme.ink}" stroke-width="2" opacity=".22"/></g>`,
  )
  .join('\n')}
<rect width="${W}" height="${H}" fill="url(#dots)"/>
<rect width="${W}" height="${H}" filter="url(#grain)" opacity=".5"/>
</svg>`
}


/* ---------------------------------------------------------------- other scenes */

// Shared across the scenes below: the pen wobble, dot grid, hatching and paper grain.
const shared = (ink, line, dotOpacity = 0.26) => `
  <pattern id="lines" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
    <line x1="0" y1="0" x2="0" y2="16" stroke="${ink}" stroke-width="2.4" opacity=".5"/></pattern>
  <pattern id="dots" width="40" height="40" patternUnits="userSpaceOnUse"><circle cx="20" cy="20" r="1.7" fill="${line}" opacity="${dotOpacity}"/></pattern>
  <filter id="wobble" x="-2%" y="-2%" width="104%" height="104%">
    <feTurbulence type="fractalNoise" baseFrequency=".012" numOctaves="2" seed="3" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="7"/></filter>
  <filter id="blur" filterUnits="userSpaceOnUse" x="-300" y="-300" width="${W + 600}" height="${H + 600}"><feGaussianBlur stdDeviation="38"/></filter>
  <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="9"/>
    <feColorMatrix values="0 0 0 0 .1  0 0 0 0 .12  0 0 0 0 .1  0 0 0 .55 0"/></filter>`

const frame = (defs, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>${defs}</defs>
${body}
<rect width="${W}" height="${H}" fill="url(#dots)"/>
<rect width="${W}" height="${H}" filter="url(#grain)" opacity=".5"/>
</svg>`

const rng = (seed) => {
  let value = seed
  return () => {
    value = (value * 16807) % 2147483647
    return (value - 1) / 2147483646
  }
}

const smooth = (base, amp, bands, rand, step = 16) => {
  const waves = Array.from({ length: bands }, (_, i) => ({
    f: ((1 + i * 1.7) / W) * Math.PI * 2,
    a: amp / (1 + i * 1.3),
    p: rand() * Math.PI * 2,
  }))
  const points = []
  for (let x = -40; x <= W + 40; x += step) {
    points.push([x, base - waves.reduce((sum, w) => sum + w.a * Math.sin(w.f * x + w.p), 0)])
  }
  const top = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y.toFixed(1)}`).join('')
  return { top, fill: `${top}L${W + 40} ${H + 40}L-40 ${H + 40}Z`, minY: Math.min(...points.map((p) => p[1])) }
}

// A filled shape with a pen outline, hatching that fades downward, and a loose second stroke.
const inked = (id, shape, color, ink, minY) => `
  <linearGradient id="f${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${minY}" x2="0" y2="${minY + 340}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
  <mask id="m${id}"><rect width="${W}" height="${H}" fill="url(#f${id})"/></mask>
  <clipPath id="c${id}"><path d="${shape.fill}"/></clipPath>`

const layerBody = (id, shape, color, ink) => `<g filter="url(#wobble)">
  <path d="${shape.fill}" fill="${color}"/>
  <g clip-path="url(#c${id})" mask="url(#m${id})"><rect width="${W}" height="${H}" fill="url(#lines)"/></g>
  <path d="${shape.top}" fill="none" stroke="${ink}" stroke-width="3.2" opacity=".6"/>
  <path d="${shape.top}" transform="translate(0 7)" fill="none" stroke="${ink}" stroke-width="2" opacity=".22"/></g>`

const stars = (count, rand, maxY, color, strength = 0.8) =>
  Array.from({ length: count }, () => {
    const x = rand() * W
    const y = rand() * maxY
    return `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(1 + rand() * 2.2).toFixed(1)}" fill="${color}" opacity="${(0.2 + rand() * strength).toFixed(2)}"/>`
  }).join('')

const stops = (list) => list.map(([offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`).join('')

const pine = (x, base, height, color, ink) => {
  const w = height * 0.28
  const tier = (top, bottom, width) => `${x} ${top} L${x + width} ${bottom} L${x - width} ${bottom} Z`
  const d = `M${tier(base - height, base - height * 0.55, w * 0.55)} M${tier(base - height * 0.78, base - height * 0.25, w * 0.8)} M${tier(base - height * 0.5, base, w)}`
  return `<path d="${d}" fill="${color}" stroke="${ink}" stroke-width="2" stroke-linejoin="round" opacity=".95"/>`
}

const SCENES = {
  aurora() {
    const rand = rng(51)
    const ridges = [
      [1080, 90, 3, '#1C3F63'],
      [1190, 110, 4, '#132C4A'],
      [1310, 90, 3, '#0B1D36'],
    ].map(([base, amp, bands, color], i) => ({ ...smooth(base, amp, bands, rand), color, id: `a${i}` }))
    const trees = (base, count, lo, hi, color) =>
      Array.from({ length: count }, () => pine(rand() * W, base + rand() * 50, lo + rand() * (hi - lo), color, '#030912')).join('')
    const band = (y, amp, color, width) => {
      const phase = rand() * 6
      const d = Array.from({ length: 80 }, (_, i) => {
        const x = (i / 79) * (W + 200) - 100
        return `${i ? 'L' : 'M'}${x.toFixed(0)} ${(y + amp * Math.sin(x / 330 + phase) + amp * 0.4 * Math.sin(x / 120 + phase * 2)).toFixed(0)}`
      }).join('')
      return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" filter="url(#blur)" opacity=".55"/>
      <path d="${d}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" opacity=".7"/>`
    }
    const defs = shared('#030912', '#BFE9FF') + `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#04091A'], [0.45, '#0A2240'], [0.75, '#123B52'], [1, '#1A5560']])}</linearGradient>` + ridges.map((r) => inked(r.id, r, r.color, '#030912', r.minY)).join('')
    return frame(
      defs,
      `<rect width="${W}" height="${H}" fill="url(#sky)"/>${stars(190, rand, 760, '#E8F4FF')}
${band(420, 80, '#5CFFB0', 150)}${band(560, 70, '#4DE2E8', 120)}${band(330, 60, '#9B6BFF', 100)}
<circle cx="470" cy="300" r="68" fill="#EAF2FF"/><g filter="url(#wobble)"><circle cx="470" cy="300" r="68" fill="none" stroke="#7B8DB0" stroke-width="3" opacity=".6"/></g>
${ridges.map((r) => layerBody(r.id, r, r.color, '#030912')).join('\n')}
${trees(1290, 46, 150, 300, '#07182B')}${trees(1420, 30, 220, 420, '#040E1C')}
<rect y="1500" width="${W}" height="120" fill="#030912"/>`,
    )
  },

  tide() {
    const rand = rng(63)
    const horizon = 880
    const rows = Array.from({ length: 26 }, (_, r) => {
      const y = horizon + 14 + r ** 1.5 * 8
      const amp = 4 + r * 1.3
      const wl = 90 + r * 18
      const phase = rand() * 6
      const d = Array.from({ length: 70 }, (_, i) => {
        const x = (i / 69) * (W + 100) - 50
        return `${i ? 'L' : 'M'}${x.toFixed(0)} ${(y + amp * Math.sin(x / wl + phase)).toFixed(1)}`
      }).join('')
      return `<path d="${d}" fill="none" stroke="${r % 2 ? '#FFFFFF' : '#06232F'}" stroke-width="${2 + r * 0.12}" opacity="${r % 2 ? 0.2 : 0.28}"/>`
    }).join('')
    const glint = Array.from({ length: 20 }, (_, i) => {
      const y = horizon + 22 + i ** 1.4 * 9
      const w = 260 - i * 11 + rand() * 40
      return `<rect x="${1500 - w / 2}" y="${y}" width="${w}" height="${5 + i * 0.3}" rx="3" fill="#FFF0B8" opacity="${0.8 - i * 0.03}"/>`
    }).join('')
    const defs = shared('#06232F', '#FFF1CC') + `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#31507A'], [0.35, '#8FB1C4'], [0.5, '#F2D3A4'], [0.55, '#FBE6BC']])}</linearGradient>
<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#4A97A3'], [0.5, '#1D6678'], [1, '#082D3E']])}</linearGradient>
<clipPath id="above"><rect width="${W}" height="${horizon}"/></clipPath>`
    return frame(
      defs,
      `<rect width="${W}" height="${horizon + 6}" fill="url(#sky)"/>
<g clip-path="url(#above)"><circle cx="1500" cy="${horizon}" r="190" fill="#FFE9A8"/><g filter="url(#wobble)"><circle cx="1500" cy="${horizon}" r="190" fill="none" stroke="#9A7420" stroke-width="3" opacity=".45"/><circle cx="1500" cy="${horizon}" r="270" fill="none" stroke="#FFF6D6" stroke-width="3" opacity=".4"/><circle cx="1500" cy="${horizon}" r="360" fill="none" stroke="#FFF6D6" stroke-width="3" opacity=".25"/></g></g>
<g filter="url(#wobble)" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity=".6"><path d="M300 330h360M380 380h280M1750 250h330M1820 300h220"/></g>
<rect y="${horizon}" width="${W}" height="${H - horizon}" fill="url(#sea)"/>
<g filter="url(#wobble)">${rows}</g>${glint}
<g filter="url(#wobble)"><path d="M760 ${horizon + 24} L760 ${horizon - 110} L860 ${horizon + 20} Z" fill="#FFF6E2" stroke="#06232F" stroke-width="3"/><path d="M745 ${horizon + 28} L880 ${horizon + 28} L850 ${horizon + 56} L775 ${horizon + 56} Z" fill="#7A3E2B" stroke="#06232F" stroke-width="3"/></g>
<line x1="${W * 0.1}" y1="${horizon}" x2="${W * 0.9}" y2="${horizon}" stroke="#06232F" stroke-width="3" opacity=".35"/>`,
    )
  },

  skyline() {
    const rand = rng(77)
    const row = (base, count, lo, hi, color, windows, ink) => {
      let x = -40
      let out = `<rect y="${base}" width="${W}" height="${H}" fill="${color}"/>`
      while (x < W + 40) {
        const w = 70 + rand() * 120
        const h = lo + rand() * (hi - lo)
        out += `<rect x="${x.toFixed(0)}" y="${base - h}" width="${w.toFixed(0)}" height="${h + 200}" fill="${color}" stroke="${ink}" stroke-width="2.5" opacity=".98"/>`
        if (rand() > 0.7) out += `<path d="M${x + w / 2} ${base - h}V${base - h - 60}" stroke="${ink}" stroke-width="3"/>`
        if (windows) {
          for (let wy = base - h + 24; wy < base - 20; wy += 34) {
            for (let wx = x + 14; wx < x + w - 18; wx += 26) {
              if (rand() < windows) out += `<rect x="${wx.toFixed(0)}" y="${wy}" width="11" height="15" rx="2" fill="#FFD27A" opacity="${(0.55 + rand() * 0.4).toFixed(2)}"/>`
            }
          }
        }
        x += w + rand() * 14
      }
      void count
      return out
    }
    const defs = shared('#0A0620', '#FFD9A8') + `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#100B2B'], [0.35, '#3A1E5C'], [0.6, '#B34A7B'], [0.78, '#F59E6B']])}</linearGradient>`
    return frame(
      defs,
      `<rect width="${W}" height="${H}" fill="url(#sky)"/>${stars(90, rng(5), 560, '#FFF1DA', 0.7)}
<circle cx="1900" cy="430" r="135" fill="#FFE8C4"/><g filter="url(#wobble)"><circle cx="1900" cy="430" r="135" fill="none" stroke="#B8845A" stroke-width="3" opacity=".5"/><circle cx="1900" cy="430" r="215" fill="none" stroke="#FFE8C4" stroke-width="3" opacity=".25"/></g>
<g filter="url(#wobble)">${row(1180, 0, 150, 430, '#43306E', 0, '#0A0620')}${row(1330, 0, 220, 560, '#271A4B', 0.1, '#0A0620')}${row(1500, 0, 160, 440, '#130D2E', 0.28, '#0A0620')}</g>
<rect y="1560" width="${W}" height="80" fill="#0A0620"/>`,
    )
  },

  dunes() {
    const rand = rng(88)
    const layers = [
      [980, 70, 2, '#E8A06C'],
      [1080, 90, 2, '#D17A55'],
      [1200, 110, 3, '#A8523F'],
      [1330, 100, 2, '#6B2E33'],
      [1460, 80, 2, '#3A1A26'],
    ].map(([base, amp, bands, color], i) => ({ ...smooth(base, amp, bands, rand, 12), color, id: `d${i}` }))
    const ripples = Array.from({ length: 7 }, (_, i) => {
      const y = 1250 + i * 38
      const d = Array.from({ length: 50 }, (_, k) => `${k ? 'L' : 'M'}${(k / 49) * W} ${(y + 18 * Math.sin(k / 3 + i)).toFixed(0)}`).join('')
      return `<path d="${d}" fill="none" stroke="#2A1118" stroke-width="3" opacity=".22"/>`
    }).join('')
    const defs = shared('#2A1118', '#FFE6C0') + `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#2F2250'], [0.3, '#8A4B6E'], [0.52, '#E9906A'], [0.66, '#F8D79A']])}</linearGradient>` + layers.map((l) => inked(l.id, l, l.color, '#2A1118', l.minY)).join('')
    return frame(
      defs,
      `<rect width="${W}" height="${H}" fill="url(#sky)"/>${stars(60, rand, 420, '#FFEBD2', 0.5)}
<circle cx="1000" cy="560" r="160" fill="#FFF1D2"/><g filter="url(#wobble)"><circle cx="1000" cy="560" r="160" fill="none" stroke="#B88454" stroke-width="3" opacity=".5"/><circle cx="1000" cy="560" r="250" fill="none" stroke="#FFF1D2" stroke-width="3" opacity=".3"/></g>
${layers.map((l) => layerBody(l.id, l, l.color, '#2A1118')).join('\n')}<g filter="url(#wobble)">${ripples}</g>`,
    )
  },

  pines() {
    const rand = rng(99)
    const rows = [
      [900, 70, 150, '#A8CBB8', 70, 0.0],
      [1000, 100, 210, '#7FAE98', 56, 0.0],
      [1110, 130, 280, '#559078', 46, 0.0],
      [1240, 170, 370, '#33705A', 36, 0.0],
      [1400, 220, 470, '#1B4A3A', 28, 0.0],
    ]
    const forest = rows
      .map(([base, lo, hi, color, count], i) => {
        const trees = Array.from({ length: count }, () => pine(rand() * (W + 120) - 60, base + rand() * 40, lo + rand() * (hi - lo), color, i > 2 ? '#0A2119' : '#2C5A49')).join('')
        const mist = i < 4 ? `<rect y="${base - hi * 0.7}" width="${W}" height="${hi}" fill="url(#mist)"/>` : ''
        return `<g filter="url(#wobble)">${trees}<rect y="${base + 20}" width="${W}" height="${H}" fill="${color}"/></g>${mist}`
      })
      .join('')
    const defs = shared('#0A2119', '#FFFFFF', 0.3) + `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#C8DDD3'], [0.4, '#E6EFD9'], [0.62, '#F6EBC0']])}</linearGradient>
<linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4F8EE" stop-opacity="0"/><stop offset="1" stop-color="#F4F8EE" stop-opacity=".55"/></linearGradient>`
    return frame(
      defs,
      `<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="1650" cy="640" r="130" fill="#FFF3C2"/><g filter="url(#wobble)"><circle cx="1650" cy="640" r="130" fill="none" stroke="#A88A2A" stroke-width="3" opacity=".4"/><circle cx="1650" cy="640" r="210" fill="none" stroke="#FFFFFF" stroke-width="3" opacity=".5"/></g>
${forest}`,
    )
  },

  orbit() {
    const rand = rng(111)
    const stripes = ['#E9A06A', '#C46B5A', '#E7B07C', '#8E4A6B', '#D88A62', '#A5566A']
      .map((color, i) => `<rect x="1300" y="${420 + i * 130}" width="900" height="140" fill="${color}"/>`)
      .join('')
    const defs = shared('#080B22', '#C7D2FF') + `<linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">${stops([[0, '#0A0E2E'], [0.6, '#16184A'], [1, '#26205E']])}</linearGradient>
<clipPath id="planet"><circle cx="1750" cy="800" r="420"/></clipPath>
<clipPath id="front"><rect x="1100" y="800" width="1400" height="500"/></clipPath>
<clipPath id="back"><rect x="1100" y="300" width="1400" height="500"/></clipPath>`
    const ring = (rx, ry, opacity, color, width) =>
      `<ellipse cx="1750" cy="800" rx="${rx}" ry="${ry}" transform="rotate(-18 1750 800)" fill="none" stroke="${color}" stroke-width="${width}" opacity="${opacity}"/>`
    return frame(
      defs,
      `<rect width="${W}" height="${H}" fill="url(#sky)"/>${stars(240, rand, H, '#DDE5FF', 0.9)}
<g filter="url(#wobble)" fill="none" stroke="#C7D2FF" stroke-width="2.5" stroke-dasharray="4 14" opacity=".4"><ellipse cx="1750" cy="800" rx="930" ry="250" transform="rotate(-18 1750 800)"/></g>
<g filter="url(#wobble)"><g clip-path="url(#back)">${ring(640, 150, 0.8, '#E8C9A0', 26)}${ring(560, 126, 0.55, '#C99C78', 16)}</g>
<g clip-path="url(#planet)">${stripes}<rect x="1300" y="400" width="900" height="900" fill="url(#lines)" opacity=".55"/></g>
<circle cx="1750" cy="800" r="420" fill="none" stroke="#080B22" stroke-width="4" opacity=".7"/>
<g clip-path="url(#front)">${ring(640, 150, 0.9, '#F0D3A8', 26)}${ring(560, 126, 0.6, '#D3A67E', 16)}</g></g>
<circle cx="620" cy="460" r="95" fill="#E4E8F5"/><g filter="url(#wobble)"><circle cx="620" cy="460" r="95" fill="none" stroke="#6C759B" stroke-width="3"/><circle cx="590" cy="440" r="18" fill="#BCC4DD"/><circle cx="650" cy="490" r="12" fill="#BCC4DD"/><circle cx="635" cy="425" r="8" fill="#BCC4DD"/></g>
<circle cx="1080" cy="1200" r="42" fill="#5EC9C0"/><g filter="url(#wobble)"><circle cx="1080" cy="1200" r="42" fill="none" stroke="#0E3A44" stroke-width="3"/></g>
<g filter="url(#wobble)" stroke="#F5F7FF" stroke-width="4" stroke-linecap="round" opacity=".6"><path d="M330 1080L520 1030"/><path d="M2100 260L2230 230"/></g>`,
    )
  },

  contours() {
    const rand = rng(123)
    const field = (cx, cy, count, step, tint) => {
      const phases = [rand() * 6, rand() * 6, rand() * 6]
      return Array.from({ length: count }, (_, i) => {
        const r = (count - i) * step
        const d = Array.from({ length: 121 }, (_, k) => {
          const a = (k / 120) * Math.PI * 2
          const bump = 1 + 0.1 * Math.sin(3 * a + phases[0]) + 0.06 * Math.sin(5 * a + phases[1]) + 0.035 * Math.sin(8 * a + phases[2])
          return `${k ? 'L' : 'M'}${(cx + Math.cos(a) * r * bump * 1.25).toFixed(1)} ${(cy + Math.sin(a) * r * bump).toFixed(1)}`
        }).join('') + 'Z'
        return `<path d="${d}" fill="${tint[i % tint.length]}" stroke="#2F5D50" stroke-width="${i % 5 === 0 ? 4 : 2.4}" opacity="${i % 5 === 0 ? 0.7 : 0.45}"/>`
      }).join('')
    }
    const defs = shared('#2F5D50', '#2F5D50', 0.22)
    return frame(
      defs,
      `<rect width="${W}" height="${H}" fill="#E8EFE5"/>
<g filter="url(#wobble)">${field(700, 640, 16, 40, ['#E1EBDC', '#D6E4D1'])}${field(1800, 1020, 18, 42, ['#E1EBDC', '#D6E4D1'])}</g>
<g filter="url(#wobble)"><circle cx="1800" cy="1020" r="46" fill="#F2D95C" stroke="#2F5D50" stroke-width="3"/><circle cx="700" cy="640" r="34" fill="#F2D95C" stroke="#2F5D50" stroke-width="3"/></g>`,
    )
  },
}

/* ---------------------------------------------------------------- more styles */

// The scenes above share one hand-inked look. These reach further: colour fields, pattern,
// geometry, texture and fuller illustration, each with only the paper grain in common.
const grainDef = `<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="9"/>
    <feColorMatrix values="0 0 0 0 .1  0 0 0 0 .12  0 0 0 0 .1  0 0 0 .55 0"/></filter>`

const soft = (id, deviation) =>
  `<filter id="${id}" filterUnits="userSpaceOnUse" x="-800" y="-800" width="${W + 1600}" height="${H + 1600}"><feGaussianBlur stdDeviation="${deviation}"/></filter>`

const plain = (defs, body, grain = 0.5) => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>${grainDef}${defs}</defs>
${body}
<rect width="${W}" height="${H}" filter="url(#grain)" opacity="${grain}"/>
</svg>`

const pick = (rand, list) => list[Math.floor(rand() * list.length)]

const mix = (a, b, t) => {
  const channel = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
  return `#${[0, 1, 2].map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t).toString(16).padStart(2, '0')).join('')}`
}

// Like smooth(), but also answers the height of the line at any x, for things that stand on it.
const hill = (base, amp, bands, rand) => {
  const waves = Array.from({ length: bands }, (_, i) => ({
    f: ((1 + i * 1.7) / W) * Math.PI * 2,
    a: amp / (1 + i * 1.3),
    p: rand() * Math.PI * 2,
  }))
  const yAt = (x) => base - waves.reduce((sum, w) => sum + w.a * Math.sin(w.f * x + w.p), 0)
  const points = []
  for (let x = -40; x <= W + 40; x += 16) points.push([x, yAt(x)])
  const top = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y.toFixed(1)}`).join('')
  return { top, fill: `${top}L${W + 40} ${H + 40}L-40 ${H + 40}Z`, yAt }
}

Object.assign(SCENES, {
  haze() {
    const blobs = [
      [520, 420, 720, '#FF4F9A'],
      [1980, 300, 640, '#FF9E57'],
      [1500, 1250, 820, '#6B4DFF'],
      [260, 1380, 560, '#21C7B8'],
      [2400, 1150, 480, '#FF5E6C'],
      [1200, 700, 360, '#FFC1D9'],
    ]
    return plain(
      soft('haze', 230),
      `<rect width="${W}" height="${H}" fill="#1A0F33"/>
<g filter="url(#haze)">${blobs.map(([x, y, r, color]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" opacity=".85"/>`).join('')}</g>`,
      0.7,
    )
  },

  nebula() {
    const rand = rng(141)
    const colours = ['#7B3FF2', '#E8408F', '#2E9BF0', '#F27B3F', '#B04FE0']
    const clouds = Array.from({ length: 16 }, (_, i) => {
      const t = i / 15
      const x = 200 + t * 2200 + (rand() - 0.5) * 300
      const y = 1300 - t * 1000 + (rand() - 0.5) * 360
      return `<ellipse cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" rx="${(220 + rand() * 300).toFixed(0)}" ry="${(130 + rand() * 180).toFixed(0)}" transform="rotate(-24 ${x.toFixed(0)} ${y.toFixed(0)})" fill="${colours[i % colours.length]}" opacity="${(0.35 + rand() * 0.3).toFixed(2)}"/>`
    }).join('')
    const flares = Array.from({ length: 14 }, () => {
      const x = rand() * W
      const y = rand() * H
      const s = 20 + rand() * 40
      return `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(s * 0.6).toFixed(0)}" fill="#BFD4FF" opacity=".35" filter="url(#glint)"/>
<path d="M${(x - s).toFixed(0)} ${y.toFixed(0)}H${(x + s).toFixed(0)}M${x.toFixed(0)} ${(y - s).toFixed(0)}V${(y + s).toFixed(0)}" stroke="#FFFFFF" stroke-width="2" opacity=".7"/>
<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="4" fill="#FFFFFF"/>`
    }).join('')
    const defs = `${soft('cloud', 130)}${soft('band', 160)}${soft('glint', 10)}
<radialGradient id="space" cx=".55" cy=".45" r=".8">${stops([[0, '#160C36'], [0.6, '#080619'], [1, '#03020A']])}</radialGradient>
<filter id="dust" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".0035" numOctaves="5" seed="4"/>
  <feColorMatrix values="0 0 0 0 1  0 0 0 0 .62  0 0 0 0 .92  1.8 0 0 0 -.62"/></filter>
<mask id="along"><rect width="${W}" height="${H}" fill="#000"/><path d="M-100 1450L2700 150" stroke="#fff" stroke-width="620" filter="url(#band)"/></mask>`
    return plain(
      defs,
      `<rect width="${W}" height="${H}" fill="url(#space)"/>
<g filter="url(#cloud)">${clouds}</g>
<rect width="${W}" height="${H}" filter="url(#dust)" mask="url(#along)" opacity=".75"/>
${stars(460, rand, H, '#FFFFFF', 0.75)}${flares}`,
      0.45,
    )
  },

  neon() {
    const rand = rng(155)
    const horizon = 960
    const cx = 1280
    const stripes = Array.from({ length: 9 }, (_, k) => `<rect x="0" y="${790 + k * 44}" width="${W}" height="${4 + k * 3.4}" fill="#000"/>`).join('')
    const range = (heightScale, fill, edge) => {
      let x = -80
      const points = [[-80, horizon]]
      while (x < W + 80) {
        x += 70 + rand() * 120
        const side = Math.abs(x - cx) / cx
        points.push([x, horizon - (0.1 + side ** 1.6) * heightScale * (0.55 + rand() * 0.45)])
      }
      points.push([W + 80, horizon])
      const d = points.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(0)} ${py.toFixed(0)}`).join('') + 'Z'
      return `<path d="${d}" fill="${fill}" stroke="${edge}" stroke-width="3" stroke-linejoin="round"/>`
    }
    const floor = H - horizon
    const across = Array.from({ length: 20 }, (_, k) => horizon + floor * ((k + 1) / 20) ** 2.1)
      .map((y) => `<path d="M0 ${y.toFixed(1)}H${W}"/>`)
      .join('')
    const along = Array.from({ length: 41 }, (_, k) => k - 20)
      .map((i) => `<path d="M${cx + i * 6} ${horizon}L${cx + i * 300} ${H + 40}"/>`)
      .join('')
    const grid = `${across}${along}`
    const defs = `${soft('glow', 70)}${soft('line', 8)}
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#0A0224'], [0.45, '#2A0B52'], [0.8, '#8A1F7A'], [1, '#FF4D8D']])}</linearGradient>
<linearGradient id="sun" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#FFE96E'], [0.5, '#FF8A3D'], [1, '#FF2E88']])}</linearGradient>
<linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#22073F'], [1, '#07010F']])}</linearGradient>
<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22073F"/><stop offset="1" stop-color="#22073F" stop-opacity="0"/></linearGradient>
<mask id="cut"><rect width="${W}" height="${H}" fill="#fff"/>${stripes}</mask>
<clipPath id="above"><rect width="${W}" height="${horizon}"/></clipPath>`
    return plain(
      defs,
      `<rect width="${W}" height="${horizon}" fill="url(#sky)"/>${stars(140, rand, 560, '#FFE4F6', 0.7)}
<circle cx="${cx}" cy="760" r="540" fill="#FF3D8A" opacity=".5" filter="url(#glow)"/>
<g clip-path="url(#above)"><circle cx="${cx}" cy="760" r="360" fill="url(#sun)" mask="url(#cut)"/>
${range(520, '#3A0F5E', '#FF4FD8')}${range(300, '#1C0736', '#34E1FF')}</g>
<rect y="${horizon}" width="${W}" height="${floor}" fill="url(#floor)"/>
<g stroke="#FF3DCB" stroke-width="10" opacity=".55" filter="url(#line)">${grid}</g>
<g stroke="#FF7BE0" stroke-width="3">${grid}</g>
<rect y="${horizon}" width="${W}" height="110" fill="url(#fade)"/>
<path d="M0 ${horizon}H${W}" stroke="#FF9BE6" stroke-width="16" filter="url(#line)"/><path d="M0 ${horizon}H${W}" stroke="#FFD6F4" stroke-width="4"/>`,
      0.4,
    )
  },

  bauhaus() {
    const rand = rng(167)
    const size = 320
    const palette = ['#EDE3CF', '#D2462F', '#21498C', '#EDB431', '#1E1E1E', '#3D7F72', '#E7A79A']
    const grounds = ['#EDE3CF', '#EDE3CF', '#EDE3CF', '#D2462F', '#21498C', '#EDB431', '#1E1E1E', '#3D7F72', '#E7A79A']
    let clips = ''
    let cells = ''
    for (let row = 0; row < H / size; row++) {
      for (let col = 0; col < W / size; col++) {
        const id = `k${row}-${col}`
        const x = col * size
        const y = row * size
        const ground = pick(rand, grounds)
        const others = palette.filter((c) => c !== ground)
        const a = pick(rand, others)
        const b = pick(rand, others.filter((c) => c !== a))
        const corner = [
          [x, y],
          [x + size, y],
          [x + size, y + size],
          [x, y + size],
        ][Math.floor(rand() * 4)]
        const edge = [
          [x + size / 2, y],
          [x + size, y + size / 2],
          [x + size / 2, y + size],
          [x, y + size / 2],
        ][Math.floor(rand() * 4)]
        const shapes = [
          () => `<circle cx="${corner[0]}" cy="${corner[1]}" r="${size}" fill="${a}"/>`,
          () => `<circle cx="${edge[0]}" cy="${edge[1]}" r="${size / 2}" fill="${a}"/>`,
          () => `<circle cx="${x + size / 2}" cy="${y + size / 2}" r="120" fill="${a}"/><circle cx="${x + size / 2}" cy="${y + size / 2}" r="48" fill="${b}"/>`,
          () => {
            const vertical = rand() > 0.5
            return Array.from({ length: 4 }, (_, i) =>
              vertical
                ? `<rect x="${x + i * 80}" y="${y}" width="40" height="${size}" fill="${a}"/>`
                : `<rect x="${x}" y="${y + i * 80}" width="${size}" height="40" fill="${a}"/>`,
            ).join('')
          },
          () => `<path d="M${corner[0]} ${corner[1]}L${2 * x + size - corner[0]} ${corner[1]}L${corner[0]} ${2 * y + size - corner[1]}Z" fill="${a}"/>`,
          () =>
            Array.from({ length: 9 }, (_, i) => `<circle cx="${x + 70 + (i % 3) * 90}" cy="${y + 70 + Math.floor(i / 3) * 90}" r="22" fill="${a}"/>`).join(''),
          () => `<circle cx="${corner[0]}" cy="${corner[1]}" r="${size}" fill="${a}"/><circle cx="${corner[0]}" cy="${corner[1]}" r="${size / 2}" fill="${b}"/>`,
          () => '',
        ]
        clips += `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${size}" height="${size}"/></clipPath>`
        cells += `<g clip-path="url(#${id})"><rect x="${x}" y="${y}" width="${size}" height="${size}" fill="${ground}"/>${pick(rand, shapes)()}</g>`
      }
    }
    return plain(clips, cells, 0.4)
  },

  waves() {
    const r = 150
    const rings = [r - 14, r - 44, r - 74, r - 104]
    let scales = ''
    for (let row = 0; row * (r / 2) < H + r * 2; row++) {
      const y = row * (r / 2) - r
      const base = mix('#16306E', '#0B6670', Math.max(0, Math.min(1, y / H)))
      for (let x = row % 2 ? -r : 0; x < W + r * 2; x += r * 2) {
        scales += `<circle cx="${x}" cy="${y}" r="${r}" fill="${base}"/>${rings
          .map((ring) => `<circle cx="${x}" cy="${y}" r="${ring}" fill="none" stroke="#EFE4CC" stroke-width="9"/>`)
          .join('')}<circle cx="${x}" cy="${y}" r="16" fill="#EFE4CC"/>`
      }
    }
    return plain(
      `<radialGradient id="shade" cx=".5" cy=".45" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>`,
      `<rect width="${W}" height="${H}" fill="#1B2A57"/><g opacity=".92">${scales}</g><rect width="${W}" height="${H}" fill="url(#shade)"/>`,
      0.45,
    )
  },

  terrazzo() {
    const rand = rng(179)
    const colours = ['#C8664A', '#C8664A', '#8FA98A', '#D9A441', '#3B3B3B', '#E7B6A4', '#6F8FAF', '#FFFFFF']
    const chip = (x, y, size, colour) => {
      const sides = 5 + Math.floor(rand() * 4)
      const turn = rand() * Math.PI * 2
      const d = Array.from({ length: sides }, (_, i) => {
        const a = turn + (i / sides) * Math.PI * 2
        const reach = size * (0.55 + rand() * 0.45)
        return `${i ? 'L' : 'M'}${(x + Math.cos(a) * reach).toFixed(1)} ${(y + Math.sin(a) * reach * (0.6 + rand() * 0.4)).toFixed(1)}`
      }).join('')
      return `<path d="${d}Z" fill="${colour}"/>`
    }
    const chips = Array.from({ length: 1100 }, () => {
      const big = rand() < 0.08
      return chip(rand() * W, rand() * H, big ? 40 + rand() * 55 : 6 + rand() * 18, pick(rand, colours))
    }).join('')
    const specks = Array.from({ length: 1400 }, () => `<circle cx="${(rand() * W).toFixed(0)}" cy="${(rand() * H).toFixed(0)}" r="${(1 + rand() * 2.5).toFixed(1)}" fill="${pick(rand, colours)}" opacity=".8"/>`).join('')
    return plain('', `<rect width="${W}" height="${H}" fill="#EFE9E0"/>${specks}${chips}`, 0.35)
  },

  reef() {
    const rand = rng(191)
    const rays = Array.from({ length: 9 }, () => {
      const top = rand() * W
      const lean = (rand() - 0.5) * 500
      const w1 = 60 + rand() * 90
      const w2 = 300 + rand() * 300
      return `<path d="M${(top - w1).toFixed(0)} -20L${(top + w1).toFixed(0)} -20L${(top + lean + w2).toFixed(0)} 1500L${(top + lean - w2).toFixed(0)} 1500Z" fill="url(#ray)" opacity="${(0.1 + rand() * 0.12).toFixed(2)}"/>`
    }).join('')
    const kelp = (x, height, colour, leaf) => {
      const phase = rand() * 6
      const sway = 30 + rand() * 40
      const points = Array.from({ length: 40 }, (_, i) => {
        const t = i / 39
        return [x + sway * Math.sin(t * 5 + phase) * t, H + 30 - t * height]
      })
      const stem = points.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join('')
      const leaves = points
        .filter((_, i) => i > 2 && i % 2 === 0)
        .map(([px, py], i) => {
          const len = 70 + rand() * 60
          const angle = (i % 2 ? -1 : 1) * (35 + rand() * 25) - 90
          return `<path d="M0 0Q${len / 2} -18 ${len} 0Q${len / 2} 18 0 0Z" transform="translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${(angle + 90 + (i % 2 ? -90 : 0)).toFixed(0)})" fill="${leaf}"/>`
        })
        .join('')
      return `<path d="${stem}" fill="none" stroke="${colour}" stroke-width="12" stroke-linecap="round"/>${leaves}`
    }
    const forest = Array.from({ length: 16 }, (_, i) => {
      const side = i % 2 ? rand() * 820 : W - rand() * 820
      const near = i > 9
      return kelp(side, 700 + rand() * 500, near ? '#0E3B2C' : '#1D5A45', near ? '#164D38' : '#2C7356')
    }).join('')
    const fish = Array.from({ length: 34 }, () => {
      const x = 1450 + (rand() - 0.5) * 700
      const y = 560 + (rand() - 0.5) * 380 + (x - 1450) * 0.12
      const s = 0.8 + rand() * 0.8
      return `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${s.toFixed(2)})"><path d="M0 0Q20 -13 40 0Q20 13 0 0ZM2 0L-12 -10L-12 10Z" fill="#F4C45A"/><circle cx="31" cy="-2" r="2" fill="#0B2A33"/></g>`
    }).join('')
    const bubbles = Array.from({ length: 50 }, () => {
      const x = rand() < 0.5 ? rand() * 700 : W - rand() * 700
      return `<circle cx="${x.toFixed(0)}" cy="${(rand() * 1300).toFixed(0)}" r="${(3 + rand() * 11).toFixed(1)}" fill="none" stroke="#CFF4FF" stroke-width="2" opacity="${(0.3 + rand() * 0.4).toFixed(2)}"/>`
    }).join('')
    const surface = Array.from({ length: 6 }, (_, k) => {
      const y = 40 + k * 34
      const phase = rand() * 6
      const d = Array.from({ length: 60 }, (_, i) => {
        const x = (i / 59) * (W + 100) - 50
        return `${i ? 'L' : 'M'}${x.toFixed(0)} ${(y + 10 * Math.sin(x / 90 + phase)).toFixed(1)}`
      }).join('')
      return `<path d="${d}" fill="none" stroke="#E8FBFF" stroke-width="3" opacity="${(0.28 - k * 0.04).toFixed(2)}"/>`
    }).join('')
    const sand = hill(1400, 60, 3, rand)
    const shelf = hill(1490, 40, 3, rand)
    const defs = `${soft('rays', 26)}
<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#3FA7B8'], [0.35, '#136B86'], [0.75, '#06364F'], [1, '#031B2A']])}</linearGradient>
<linearGradient id="ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>`
    return plain(
      defs,
      `<rect width="${W}" height="${H}" fill="url(#sea)"/>
<g filter="url(#rays)">${rays}</g>${surface}${fish}${bubbles}
<path d="${sand.fill}" fill="#0B3A44"/>${forest}<path d="${shelf.fill}" fill="#052029"/>`,
      0.4,
    )
  },

  rain() {
    const rand = rng(203)
    const lights = ['#FFB347', '#FF6B6B', '#FFD27A', '#6BD6FF', '#B48CFF', '#FFB347']
    const bokeh = (count, lo, hi, opacity) =>
      Array.from({ length: count }, () => {
        const y = 650 + (rand() - 0.3) * 900
        return `<circle cx="${(rand() * W).toFixed(0)}" cy="${y.toFixed(0)}" r="${(lo + rand() * (hi - lo)).toFixed(0)}" fill="${pick(rand, lights)}" opacity="${(opacity * (0.5 + rand() * 0.5)).toFixed(2)}"/>`
      }).join('')
    const drops = Array.from({ length: 320 }, () => {
      const x = rand() * W
      const y = rand() * H
      const r = 2 + rand() ** 2 * 12
      return `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})"><ellipse rx="${r.toFixed(1)}" ry="${(r * 1.12).toFixed(1)}" fill="url(#drop)"/><ellipse cy="${(r * 0.45).toFixed(1)}" rx="${(r * 0.8).toFixed(1)}" ry="${(r * 0.5).toFixed(1)}" fill="none" stroke="#050812" stroke-width="${Math.max(1, r * 0.18).toFixed(1)}" opacity=".35"/><circle cx="${(-r * 0.3).toFixed(1)}" cy="${(-r * 0.35).toFixed(1)}" r="${Math.max(0.8, r * 0.22).toFixed(1)}" fill="#FFFFFF" opacity=".75"/></g>`
    }).join('')
    const streaks = Array.from({ length: 16 }, () => {
      const x = rand() * W
      const y = rand() * 900
      const len = 200 + rand() * 420
      const d = Array.from({ length: 12 }, (_, i) => `${i ? 'L' : 'M'}${(x + (rand() - 0.5) * 10).toFixed(1)} ${(y + (i / 11) * len).toFixed(0)}`).join('')
      return `<path d="${d}" fill="none" stroke="#C9D7F2" stroke-width="${(3 + rand() * 3).toFixed(1)}" stroke-linecap="round" opacity=".28"/><ellipse cx="${x.toFixed(0)}" cy="${(y + len).toFixed(0)}" rx="9" ry="12" fill="url(#drop)"/>`
    }).join('')
    const defs = `${soft('far', 26)}${soft('near', 9)}
<linearGradient id="night" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#0B1224'], [0.6, '#18203D'], [1, '#2A1F3D']])}</linearGradient>
<radialGradient id="drop" cx=".45" cy=".4" r=".6"><stop offset="0" stop-color="#E6EEFF" stop-opacity=".55"/><stop offset=".7" stop-color="#7F92C2" stop-opacity=".22"/><stop offset="1" stop-color="#0B1224" stop-opacity=".45"/></radialGradient>`
    return plain(
      defs,
      `<rect width="${W}" height="${H}" fill="url(#night)"/>
<g filter="url(#far)">${bokeh(90, 26, 80, 0.75)}</g>
<g filter="url(#near)">${bokeh(20, 70, 150, 0.32)}</g>
<rect width="${W}" height="${H}" fill="#0B1224" opacity=".16"/>${streaks}${drops}`,
      0.45,
    )
  },

  fronds() {
    const rand = rng(215)
    const frond = (x, y, angle, length, bend, colour, rib) => {
      const a = (angle * Math.PI) / 180
      const end = [x + Math.cos(a) * length, y + Math.sin(a) * length]
      const ctrl = [x + Math.cos(a) * length * 0.5 - Math.sin(a) * bend, y + Math.sin(a) * length * 0.5 + Math.cos(a) * bend]
      const at = (t) => [
        (1 - t) ** 2 * x + 2 * (1 - t) * t * ctrl[0] + t * t * end[0],
        (1 - t) ** 2 * y + 2 * (1 - t) * t * ctrl[1] + t * t * end[1],
      ]
      const tangent = (t) => {
        const dx = 2 * (1 - t) * (ctrl[0] - x) + 2 * t * (end[0] - ctrl[0])
        const dy = 2 * (1 - t) * (ctrl[1] - y) + 2 * t * (end[1] - ctrl[1])
        return (Math.atan2(dy, dx) * 180) / Math.PI
      }
      let leaflets = ''
      for (let t = 0.12; t < 0.99; t += 0.024) {
        const [px, py] = at(t)
        const len = length * 0.3 * Math.sin(Math.PI * (0.15 + t * 0.85)) + 30
        for (const side of [-1, 1]) {
          const turn = tangent(t) + side * (48 + rand() * 12)
          const w = len * 0.11
          leaflets += `<g transform="translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${turn.toFixed(1)})"><path d="M0 0Q${(len * 0.45).toFixed(0)} ${(-w * side).toFixed(1)} ${len.toFixed(0)} ${(side * len * 0.12).toFixed(1)}Q${(len * 0.5).toFixed(0)} ${(w * side * 0.6).toFixed(1)} 0 0Z" fill="${colour}"/><path d="M0 0Q${(len * 0.5).toFixed(0)} ${(-w * side * 0.2).toFixed(1)} ${len.toFixed(0)} ${(side * len * 0.12).toFixed(1)}" fill="none" stroke="${rib}" stroke-width="2" opacity=".55"/></g>`
        }
      }
      return `<path d="M${x} ${y}Q${ctrl[0].toFixed(0)} ${ctrl[1].toFixed(0)} ${end[0].toFixed(0)} ${end[1].toFixed(0)}" fill="none" stroke="${rib}" stroke-width="7" stroke-linecap="round"/>${leaflets}`
    }
    const set = [
      [-80, 1700, -55, 1300, 180, '#1E5440', '#3E8A66'],
      [2650, -120, 140, 1250, -160, '#1E5440', '#3E8A66'],
      [2700, 1500, 200, 1200, 160, '#23614A', '#4A9A72'],
      [-120, -60, 32, 1100, 140, '#23614A', '#4A9A72'],
      [300, 1750, -75, 1100, -200, '#2F7A55', '#5DB085'],
      [2300, 1750, -110, 1050, 180, '#2F7A55', '#5DB085'],
      [-100, 700, -8, 900, 160, '#3E9467', '#78C79A'],
      [2700, 800, 185, 880, -150, '#3E9467', '#78C79A'],
    ]
    const drawn = set.map(([x, y, angle, length, bend, colour, rib]) => frond(x, y, angle, length, bend, colour, rib))
    const shadows = drawn.map((d) => `<g transform="translate(16 22)" fill="#000">${d.replace(/fill="#[0-9A-F]{6}"/g, 'fill="#000"').replace(/stroke="#[0-9A-F]{6}"/g, 'stroke="#000"')}</g>`)
    return plain(
      `${soft('shadow', 16)}<radialGradient id="ground" cx=".5" cy=".5" r=".7">${stops([[0, '#24513F'], [0.6, '#143528'], [1, '#0A1E16']])}</radialGradient>`,
      `<rect width="${W}" height="${H}" fill="url(#ground)"/>
${drawn.map((d, i) => `<g filter="url(#shadow)" opacity=".4">${shadows[i]}</g>${d}`).join('\n')}`,
      0.4,
    )
  },

  alpine() {
    const rand = rng(227)
    const range = (base, lo, hi, fill, snowDepth, id) => {
      const keys = []
      let x = -200
      let up = true
      while (x < W + 300) {
        const h = lo + rand() * (hi - lo)
        keys.push([x, up ? base - h : base - h * 0.35, up])
        x += 150 + rand() * 220
        up = !up
      }
      const points = []
      keys.forEach(([kx, ky], i) => {
        points.push([kx, ky])
        const next = keys[i + 1]
        if (next) for (let s = 1; s < 4; s++) points.push([kx + ((next[0] - kx) * s) / 4 + (rand() - 0.5) * 20, ky + ((next[1] - ky) * s) / 4 + (rand() - 0.5) * 30])
      })
      const ridge = points.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(0)} ${py.toFixed(0)}`).join('')
      const fillPath = `${ridge}L${W + 300} ${H + 40}L-200 ${H + 40}Z`
      const snowLine = base - hi * snowDepth
      const snow = `M-200 -50L${W + 300} -50` + Array.from({ length: 70 }, (_, i) => `L${(W + 300 - i * ((W + 500) / 69)).toFixed(0)} ${(snowLine + (rand() - 0.4) * 70).toFixed(0)}`).join('') + 'Z'
      const shade = keys
        .map(([kx, ky, peak], i) => {
          const next = keys[i + 1]
          return peak && next ? `<path d="M${kx} ${ky}L${next[0]} ${next[1]}L${next[0]} ${base + 200}L${kx + 30} ${base + 200}Z" fill="#0B1A2E" opacity=".16"/>` : ''
        })
        .join('')
      return {
        defs: `<clipPath id="${id}"><path d="${fillPath}"/></clipPath>`,
        body: `<path d="${fillPath}" fill="${fill}"/><g clip-path="url(#${id})"><path d="${snow}" fill="#F7FAFD" opacity=".95"/>${shade}</g>`,
      }
    }
    const ranges = [
      range(1020, 380, 620, '#A9BCD4', 0.72, 'r0'),
      range(1160, 300, 520, '#6E87A8', 0.66, 'r1'),
      range(1300, 180, 380, '#40587A', 0.7, 'r2'),
    ]
    const clouds = Array.from({ length: 7 }, () => `<ellipse cx="${(rand() * W).toFixed(0)}" cy="${(120 + rand() * 380).toFixed(0)}" rx="${(180 + rand() * 260).toFixed(0)}" ry="${(30 + rand() * 40).toFixed(0)}" fill="#FFFFFF" opacity=".7"/>`).join('')
    const trees = Array.from({ length: 70 }, () => pine(rand() * (W + 100) - 50, 1500 + rand() * 60, 140 + rand() * 160, '#1F3B33', '#0E1E1A')).join('')
    return plain(
      `${ranges.map((r) => r.defs).join('')}${soft('cloud', 26)}${soft('sun', 60)}<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#5E98D0'], [0.5, '#B6D6EF'], [0.72, '#EEF4F7']])}</linearGradient>`,
      `<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="520" cy="300" r="190" fill="#FFFBE8" opacity=".8" filter="url(#sun)"/><circle cx="520" cy="300" r="70" fill="#FFFDF4"/>
<g filter="url(#cloud)">${clouds}</g>
${ranges.map((r) => r.body).join('\n')}
<rect y="1480" width="${W}" height="${H}" fill="#2A4A3F"/>${trees}<rect y="1590" width="${W}" height="20" fill="#0E1E1A"/>`,
      0.35,
    )
  },

  fields() {
    const rand = rng(239)
    const layers = [
      [870, 40, 2, '#A9C49A', null, 0],
      [960, 60, 2, '#B4A0DA', '#8D72C4', 3],
      [1090, 80, 2, '#E2BC5E', '#C49332', 5],
      [1250, 80, 2, '#86B062', '#5E8E45', 7],
      [1420, 70, 2, '#9B82D0', '#6A52AC', 11],
    ].map(([base, amp, bands, colour, row, width], i) => ({ ...hill(base, amp, bands, rand), base, colour, row, width, id: `h${i}` }))
    const rows = (l) => {
      if (!l.row) return ''
      const vx = 1280 + (rand() - 0.5) * 1200
      const vy = l.base - 520
      return Array.from({ length: 61 }, (_, k) => k - 30)
        .map((i) => `<path d="M${vx.toFixed(0)} ${vy}L${(vx + i * 150).toFixed(0)} ${H + 400}"/>`)
        .join('')
    }
    const wheat = layers[2]
    const treeX = 640
    const treeY = wheat.yAt(treeX)
    const tree = `<path d="M${treeX - 9} ${treeY + 6}L${treeX - 5} ${treeY - 120}L${treeX + 5} ${treeY - 120}L${treeX + 9} ${treeY + 6}Z" fill="#3B2A1E"/>
${[[0, -170, 90], [-60, -130, 64], [62, -135, 66], [-20, -220, 62], [40, -205, 58]].map(([dx, dy, r]) => `<circle cx="${treeX + dx}" cy="${treeY + dy}" r="${r}" fill="#3F6B35"/>`).join('')}
${[[-20, -190, 40], [30, -160, 34]].map(([dx, dy, r]) => `<circle cx="${treeX + dx}" cy="${treeY + dy}" r="${r}" fill="#5A8A47" opacity=".8"/>`).join('')}`
    const birds = Array.from({ length: 6 }, () => {
      const x = 1500 + rand() * 600
      const y = 260 + rand() * 260
      const s = 10 + rand() * 10
      return `<path d="M${(x - s).toFixed(0)} ${(y - s * 0.4).toFixed(0)}Q${(x - s / 2).toFixed(0)} ${(y - s * 0.7).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)}Q${(x + s / 2).toFixed(0)} ${(y - s * 0.7).toFixed(0)} ${(x + s).toFixed(0)} ${(y - s * 0.4).toFixed(0)}" fill="none" stroke="#3A3A4A" stroke-width="3" stroke-linecap="round" opacity=".6"/>`
    }).join('')
    return plain(
      `${soft('sun', 70)}<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stops([[0, '#86BDE3'], [0.42, '#E4ECD6'], [0.58, '#F8E1AC']])}</linearGradient>
${layers.map((l) => `<clipPath id="${l.id}"><path d="${l.fill}"/></clipPath>`).join('')}`,
      `<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="1900" cy="560" r="260" fill="#FFF0C4" opacity=".8" filter="url(#sun)"/><circle cx="1900" cy="560" r="110" fill="#FFF6DA"/>${birds}
${layers
  .map(
    (l, i) => `<path d="${l.fill}" fill="${l.colour}"/>
<g clip-path="url(#${l.id})" stroke="${l.row}" stroke-width="${l.width}" opacity=".7">${rows(l)}</g>
<path d="${l.top}" fill="none" stroke="#000" stroke-width="2" opacity=".08"/>${i === 2 ? tree : ''}`,
  )
  .join('\n')}`,
      0.35,
    )
  },

  graphite() {
    const arc = (rx, ry, cy, width, opacity) =>
      `<ellipse cx="1280" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="#A9BBDD" stroke-width="${width}" opacity="${opacity}"/>`
    return plain(
      `${soft('halo', 50)}<radialGradient id="ground" cx=".66" cy=".22" r=".95">${stops([[0, '#2B2E36'], [0.45, '#16181D'], [1, '#0B0C0F']])}</radialGradient>
<pattern id="fine" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><line x1="0" y1="0" x2="0" y2="10" stroke="#FFFFFF" stroke-width="1" opacity=".035"/></pattern>`,
      `<rect width="${W}" height="${H}" fill="url(#ground)"/><rect width="${W}" height="${H}" fill="url(#fine)"/>
<g filter="url(#halo)">${arc(1750, 900, 2050, 60, 0.16)}</g>${arc(1750, 900, 2050, 3, 0.4)}${arc(1900, 1000, 2180, 2, 0.16)}`,
      0.6,
    )
  },
})

mkdirSync(outDir, { recursive: true })
mkdirSync(siteDir, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: W, height: H } })
const thumbs = await browser.newPage({ viewport: { width: 480, height: 300 } })

const jobs = [
  ...Object.entries(THEMES).map(([id, theme]) => [id, () => draw(theme)]),
  ...Object.entries(SCENES),
]
// --only=haze,neon redraws just those, leaving every other file as it was.
const only = process.argv.find((arg) => arg.startsWith('--only='))?.slice(7).split(',')

for (const [id, build] of jobs.filter(([id]) => !only || only.includes(id))) {
  await page.setContent(`<body style="margin:0">${build()}</body>`)
  const full = await page.screenshot({ type: 'jpeg', quality: 78 })
  writeFileSync(resolve(outDir, `${id}.jpg`), full)
  await thumbs.setContent(`<body style="margin:0"><img src="data:image/jpeg;base64,${full.toString('base64')}" width="480" height="300"></body>`)
  const thumb = await thumbs.screenshot({ type: 'jpeg', quality: 72 })
  writeFileSync(resolve(outDir, `${id}-thumb.jpg`), thumb)
  writeFileSync(resolve(siteDir, `${id}-thumb.jpg`), thumb)
  if (id === 'dawn') writeFileSync(marketingFile, await page.screenshot())
  console.log(`public/wallpapers/${id}.jpg`)
}
await browser.close()
