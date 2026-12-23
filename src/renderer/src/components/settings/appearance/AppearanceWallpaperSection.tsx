import { useEffect, useId, useRef, useState, type ChangeEvent, type MouseEvent } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useMediaQuery } from '@/hooks/use-media-query'
import {
  chooseAppWallpaper,
  loadAppWallpaper,
  previewAppWallpaperShade,
  removeAppWallpaper,
  saveAppWallpaperShade,
  useAppWallpaper
} from '@/store/appearance/app-wallpaper'
import { Button } from '../../ui/button'
import { Slider } from '../../ui/slider'
import { SettingsRow } from '../form-controls/SettingsFormControls'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { getWallpaperEntry } from './appearance-wallpaper-search'

export function AppearanceWallpaperSection(): React.JSX.Element {
  const t = useTranslate()
  const entry = getWallpaperEntry()
  const image = useAppWallpaper((state) => state.image)
  const opacity = useAppWallpaper((state) => state.previewShadeOpacity ?? state.shadeOpacity)
  const status = useAppWallpaper((state) => state.status)
  const reduceEffects = useAppStoreKey(
    'settings',
    (settings) => settings?.reduceVisualEffects === true
  )
  const systemReducesEffects = useMediaQuery(
    '(prefers-reduced-transparency: reduce), (forced-colors: active)'
  )
  const input = useRef<HTMLInputElement>(null)
  const chooseButton = useRef<HTMLButtonElement>(null)
  const errorId = useId()
  const [busy, setBusy] = useState(false)
  const [issue, setIssue] = useState<'invalid-image' | 'storage' | null>(null)

  useEffect(() => {
    void loadAppWallpaper()
    return () => previewAppWallpaperShade(null)
  }, [])

  const error =
    issue === 'invalid-image'
      ? t(
          'settings.appearance.wallpaper.invalidImage',
          'Choose a valid static JPG, PNG or WebP image up to 32 MB.'
        )
      : issue === 'storage'
        ? t(
            'settings.appearance.wallpaper.storageError',
            'Could not save the wallpaper setting. Try again.'
          )
        : status === 'unavailable'
          ? t('settings.appearance.wallpaper.loadError', 'Could not load the wallpaper setting.')
          : null

  const chooseImage = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.currentTarget.files?.[0]
    // Reset so the same file can be chosen again after it changes or fails validation.
    event.currentTarget.value = ''
    if (!file) {
      return
    }
    setBusy(true)
    setIssue(null)
    try {
      if ((await chooseAppWallpaper(file)) === 'invalid-image') {
        setIssue('invalid-image')
      }
    } catch {
      setIssue('storage')
    }
    setBusy(false)
  }

  const removeImage = async (event: MouseEvent<HTMLButtonElement>): Promise<void> => {
    const restoreFocus = document.activeElement === event.currentTarget
    setBusy(true)
    setIssue(null)
    try {
      await removeAppWallpaper()
      if (restoreFocus) {
        requestAnimationFrame(() => {
          if (document.activeElement === document.body) {
            chooseButton.current?.focus()
          }
        })
      }
    } catch {
      setIssue('storage')
    }
    setBusy(false)
  }

  const commitOpacity = (value: number): void => {
    setIssue(null)
    void saveAppWallpaperShade(value).catch(() => setIssue('storage'))
  }

  const opacityLabel = t('settings.appearance.wallpaper.shadeOpacity', 'Overlay opacity')
  const chooseLabel = image
    ? t('settings.appearance.wallpaper.changeImage', 'Change image')
    : t('settings.appearance.wallpaper.chooseImage', 'Choose image')

  return (
    <SettingsGroup title={entry.title}>
      <SettingsRow
        label={t('settings.appearance.wallpaper.image', 'Background image')}
        description={
          <span className="block truncate" title={image?.name}>
            {image?.name ?? entry.description}
          </span>
        }
        control={
          <div aria-busy={busy} className="flex flex-wrap items-center gap-2">
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              aria-label={chooseLabel}
              aria-invalid={issue === 'invalid-image' || undefined}
              hidden
              onChange={(event) => void chooseImage(event)}
            />
            <Button
              ref={chooseButton}
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || status === 'loading'}
              aria-describedby={error ? errorId : undefined}
              onClick={() => input.current?.click()}
            >
              {chooseLabel}
            </Button>
            {image ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={(event) => void removeImage(event)}
              >
                {t('settings.appearance.wallpaper.removeImage', 'Remove wallpaper')}
              </Button>
            ) : null}
          </div>
        }
      />
      {image ? (
        <SettingsRow
          label={opacityLabel}
          description={
            reduceEffects || systemReducesEffects
              ? t(
                  'settings.appearance.wallpaper.paused',
                  'Wallpaper is paused while reduced visual effects or forced colors are active.'
                )
              : t(
                  'settings.appearance.wallpaper.shadeDescription',
                  'The overlay follows your theme. Higher values soften the image.'
                )
          }
          control={
            <div className="flex items-center gap-3">
              <Slider
                className="w-32"
                min={0}
                max={100}
                step={1}
                value={[opacity]}
                thumbLabels={[opacityLabel]}
                thumbValueLabels={[`${opacity}%`]}
                disabled={busy}
                onValueChange={([value]) => previewAppWallpaperShade(value)}
                onValueCommit={([value]) => commitOpacity(value)}
              />
              <span
                aria-hidden
                className="w-10 text-right text-xs text-muted-foreground tabular-nums"
              >
                {opacity}%
              </span>
            </div>
          }
        />
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="pb-3 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </SettingsGroup>
  )
}
