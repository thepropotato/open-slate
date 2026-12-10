/**
 * The lens behind the Liquid surface style. `backdrop-filter: url(#os-liquid)` runs the wallpaper
 * through a displacement map that is neutral in the middle and pushes outward toward every edge,
 * so the backdrop bends and magnifies near the rim the way a thick pane of glass would.
 *
 * Bounding-box units stretch one map to any widget, so a single filter serves every surface
 * instead of one per size. Chrome is the only engine that runs SVG filters in a backdrop, and
 * the only one this extension targets; anywhere else the rule is dropped and the pane stays frosted.
 */

// Red carries the horizontal shift and green the vertical; 128 is no shift at all.
const ramp = (axis: 'x' | 'y', channel: (v: number) => string) => {
  const [x2, y2] = axis === 'x' ? ['1', '0'] : ['0', '1']
  // Eased rather than linear, like the curve of a rounded edge: strongest at the rim, fading
  // smoothly to nothing, so the bend has no visible line where it stops.
  const edge = [0, 0.02, 0.05, 0.09, 0.14]
  const ease = (t: number) => 128 + Math.round(127 * (1 - t) ** 2)
  const stops = [
    ...edge.map((at, i) => [at, ease(i / (edge.length - 1))]),
    ...edge.map((at, i) => [1 - at, 255 - ease(i / (edge.length - 1))]).reverse(),
  ]
    .map(([at, v]) => `<stop offset='${at}' stop-color='${channel(v!)}'/>`)
    .join('')
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1' preserveAspectRatio='none'>` +
    `<defs><linearGradient id='g' x1='0' y1='0' x2='${x2}' y2='${y2}'>${stops}</linearGradient></defs>` +
    `<rect width='1' height='1' fill='url(#g)'/></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const RED = ramp('x', (v) => `rgb(${v},0,0)`)
const GREEN = ramp('y', (v) => `rgb(0,${v},0)`)

export function LiquidFilter() {
  return (
    <svg aria-hidden width="0" height="0" style={{ position: 'absolute' }}>
      <filter
        id="os-liquid"
        x="0"
        y="0"
        width="1"
        height="1"
        filterUnits="objectBoundingBox"
        primitiveUnits="objectBoundingBox"
        colorInterpolationFilters="sRGB"
      >
        <feImage href={RED} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="rx" />
        <feImage href={GREEN} x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="gy" />
        <feComposite in="rx" in2="gy" operator="arithmetic" k2="1" k3="1" result="map" />
        <feDisplacementMap in="SourceGraphic" in2="map" scale="0.06" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  )
}
