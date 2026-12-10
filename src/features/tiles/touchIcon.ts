/**
 * Sharp site icons. Chrome's favicon cache mostly holds the 16-32px icon a site gave the tab
 * strip, which turns to a smear of blocks drawn at tile size. Most sites also publish a 180px
 * `apple-touch-icon` at their root for phone home screens, so that is asked for first.
 *
 * The request goes to the tile's own site and nowhere else - never to an icon service that
 * would learn every site on the page - and the browser's cache keeps it, so a new tab does not
 * fetch it again. A site without one is remembered for a week and gets Chrome's favicon.
 */

const MISS_PREFIX = 'icon-miss:'
const RETRY_MS = 7 * 24 * 60 * 60 * 1000
// Anything this small is a favicon under another name, and no sharper than Chrome's copy.
export const MIN_TOUCH_ICON = 96

const originOf = (url: string): string | null => {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.origin : null
  } catch {
    return null
  }
}

// The two names phones look for at a site's root, in the order they look.
const PATHS = ['/apple-touch-icon.png', '/apple-touch-icon-precomposed.png']

/** The addresses to try, best first, leaving out any known to be missing. */
export function touchIconUrls(url: string): string[] {
  const origin = originOf(url)
  if (!origin) return []
  return PATHS.map((path) => origin + path).filter((candidate) => {
    const missed = Number(localStorage.getItem(MISS_PREFIX + candidate) ?? 0)
    return !missed || Date.now() - missed >= RETRY_MS
  })
}

export function rememberMiss(candidate: string): void {
  localStorage.setItem(MISS_PREFIX + candidate, String(Date.now()))
}
