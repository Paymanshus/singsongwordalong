import { Setting } from './lib/storage'
import type { ArtStyle } from './lib/artStyles'
import type { Theme } from './lib/theme'
import type { SourceId } from './sources/types'

export const sourceSetting = new Setting<SourceId>('source', 'spotify')
export const keepAwake = new Setting<boolean>('keep-awake', true)
export const sweepSetting = new Setting<boolean>('sweep', true)
/** The chosen theme. Also the fallback when album art can't be read. */
export const themeSetting = new Setting<string>('theme', 'evergreen')
export const matchArt = new Setting<boolean>('match-art', true)
/** How colours are taken from the cover while `matchArt` is on. */
export const artStyle = new Setting<ArtStyle | 'classic'>('art-style', 'classic')
/** Whether lyrics show their Genius notes. */
export const meaningSetting = new Setting<boolean>('meaning', false)
export const customThemes = new Setting<Theme[]>('custom-themes', [])
