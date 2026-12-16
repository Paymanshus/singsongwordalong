import { useEffect, useMemo, useState } from 'react'
import type { ArtStyle } from '../lib/artStyles'
import { backdropUrl, themeFromArt } from '../lib/palette'
import { applyTheme, PRESETS, resolveTheme, type Theme } from '../lib/theme'
import { artStyle, customThemes, matchArt, themeSetting } from '../settings'

const artThemes = new Map<string, Promise<Theme | null>>()

export function artTheme(url: string, style: ArtStyle | 'classic' = artStyle.get()): Promise<Theme | null> {
  const key = `${style} ${url}`
  let theme = artThemes.get(key)
  if (!theme) artThemes.set(key, (theme = themeFromArt(url, style)))
  return theme
}

/** Applies the album art theme when it's on and readable, otherwise the chosen theme. */
export function useTheme(artUrl: string | null, draft: Theme | null) {
  const id = themeSetting.use()
  const custom = customThemes.use()
  const useArt = matchArt.use()
  const style = artStyle.use()
  const [art, setArt] = useState<Theme | null>(null)

  useEffect(() => {
    if (!useArt || !artUrl) return setArt(null)
    let current = true
    // The previous cover's colours stay up until these are ready, so there's no flash between songs.
    void artTheme(artUrl, style).then((theme) => current && setArt(theme))
    return () => void (current = false)
  }, [artUrl, useArt, style])

  const base = [...PRESETS, ...custom].find((t) => t.id === id) ?? PRESETS[0]!
  const active = draft ?? art ?? base
  const image = useMemo(() => (active.pixels ? backdropUrl(active.pixels) : null), [active])
  useEffect(() => applyTheme(resolveTheme(active), image), [active, image])
}
