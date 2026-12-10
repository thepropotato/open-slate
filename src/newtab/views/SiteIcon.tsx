import { useAsyncValue } from '@/core/hooks'
import { faviconUrl } from '@/core/platform/browser'
import { usePalette } from '@/core/theme/ThemeProvider'
import { ensureContrast } from '@/core/theme/color'
import { useSettings } from '@/core/settings/SettingsProvider'
import { resolveBrand } from '@/features/tiles/brand'
import { SiteImage } from '@/features/tiles/SiteImage'
import { touchIconUrls } from '@/features/tiles/touchIcon'

/**
 * A site's mark in Stats. The tiles' brand logos come first, since Chrome only has a favicon
 * for a site it has kept one for, and a row of grey globes says nothing about where the time went.
 * Anything without a curated brand gets the site's own large icon, or that favicon.
 */
export function SiteIcon({ host, size }: { host: string; size: number }) {
  const url = `https://${host}/`
  const brand = useAsyncValue(`brand:${host}`, () => resolveBrand(url))
  const palette = usePalette()
  const sharpIcons = useSettings().tiles.sharpIcons

  if (brand) {
    return (
      <svg
        className="site-icon"
        viewBox="0 0 24 24"
        width={size}
        height={size}
        aria-hidden
        style={{ color: ensureContrast(brand.hex, palette.bgElevated, 3) }}
      >
        <path d={brand.path} fill="currentColor" />
      </svg>
    )
  }
  return (
    <SiteImage
      className="site-icon"
      sharp={sharpIcons ? touchIconUrls(url) : []}
      fallback={faviconUrl(url, 32)}
      size={size}
    />
  )
}
