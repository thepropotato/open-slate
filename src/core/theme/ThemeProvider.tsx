import { useEffect, useLayoutEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { useDraftSettings } from '@/core/settings/SettingsProvider'
import type { Settings } from '@/core/settings/schema'
import './fontFaces.css'
import { googleFontName } from './fonts'
import { loadGoogleFont } from './googleFonts'
import { accentStore } from './accentStore'
import { LiquidFilter } from './LiquidFilter'
import type { Palette } from './presets'
import {
  resolveAccent,
  resolveMode,
  resolvePalette,
  themeFlags,
  themeVars,
} from './themeVars'

function usePrefersDark(): boolean {
  const query = useMemo(() => window.matchMedia('(prefers-color-scheme: dark)'), [])
  return useSyncExternalStore(
    (fn) => {
      query.addEventListener('change', fn)
      return () => query.removeEventListener('change', fn)
    },
    () => query.matches,
    () => true,
  )
}

// The theme follows the draft while settings is open, so fonts, palettes and corners preview live.
export function useResolvedMode(): 'light' | 'dark' {
  const { appearance } = useDraftSettings()
  return resolveMode(appearance.mode, usePrefersDark())
}

/** For the rare case a component needs real colour maths. */
export function usePalette(): Palette {
  const { appearance } = useDraftSettings()
  return resolvePalette(appearance, useResolvedMode())
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { appearance } = useDraftSettings()
  const mode = useResolvedMode()
  const sampledAccent = useSyncExternalStore(accentStore.subscribe, accentStore.get, () => null)

  const palette = resolvePalette(appearance, mode)
  const accent = useMemo(
    () => resolveAccent(appearance, palette, sampledAccent),
    [appearance, palette, sampledAccent],
  )

  // A Google font is fetched only when it is the one in use.
  const chosenGoogleFont = googleFontName(appearance.fontFamily)
  useEffect(() => {
    if (chosenGoogleFont) void loadGoogleFont(chosenGoogleFont)
  }, [chosenGoogleFont])

  useLayoutEffect(() => {
    const root = document.documentElement
    const vars = themeVars(appearance, palette, accent)
    for (const [key, value] of Object.entries(vars)) root.style.setProperty(key, value)

    root.style.colorScheme = mode
    for (const [key, value] of Object.entries(themeFlags(appearance, mode))) {
      root.dataset[key] = value
    }
  }, [palette, accent, appearance, mode])

  return (
    <>
      {/* Always present: a single widget can be Liquid while the rest of the page is not. */}
      <LiquidFilter />
      {children}
    </>
  )
}

/**
 * A themed container, for showing one appearance inside a page themed by another.
 * `ThemeProvider` owns the single `:root`, so a preview paints the same variables,
 * from the same function, onto a wrapper instead.
 */
export function ThemeScope({
  appearance,
  className,
  children,
}: {
  appearance: Settings['appearance']
  className?: string
  children: ReactNode
}) {
  const prefersDark = usePrefersDark()
  const mode = resolveMode(appearance.mode, prefersDark)
  const sampledAccent = useSyncExternalStore(accentStore.subscribe, accentStore.get, () => null)

  const palette = resolvePalette(appearance, mode)
  const accent = resolveAccent(appearance, palette, sampledAccent)
  const flags = themeFlags(appearance, mode)

  return (
    <div
      className={className}
      style={{ ...themeVars(appearance, palette, accent), colorScheme: mode } as React.CSSProperties}
      data-mode={flags.mode}
      data-surface={flags.surface}
      data-density={flags.density}
      data-shadow={flags.shadow}
      data-zen={flags.zen}
    >
      {/* A scope can sit on a page without a ThemeProvider (the slate preview page). An id
          repeated in the settings preview is harmless: both copies are the same filter. */}
      <LiquidFilter />
      {children}
    </div>
  )
}

/** Resolves an arbitrary (typically draft) mode, for chrome previewing a theme it is not drawn in. */
export function usePreviewMode(mode: Settings['appearance']['mode']): 'light' | 'dark' {
  return resolveMode(mode, usePrefersDark())
}
