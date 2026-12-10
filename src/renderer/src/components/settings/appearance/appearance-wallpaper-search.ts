import { translate } from '@/i18n/i18n'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'
import type { SettingsSearchEntry } from '../search/settings-search'
import { translateSearchKeyword } from '../search/settings-search-keywords'

export const getWallpaperEntry = createLocalizedCatalog((): SettingsSearchEntry => ({
  title: translate('settings.appearance.wallpaper.title', 'Wallpaper'),
  description: translate(
    'settings.appearance.wallpaper.description',
    'Choose a JPG, PNG or WebP image for the entire window.'
  ),
  keywords: [
    ...translateSearchKeyword(
      'auto.components.settings.appearance.search.leftSidebarAppearance.background',
      'background'
    ),
    ...translateSearchKeyword('settings.appearance.wallpaper.shadeOpacity', 'Overlay opacity')
  ]
}))
