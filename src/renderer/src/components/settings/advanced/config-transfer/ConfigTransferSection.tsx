import { history } from '@/app-shell/storage/config-transfer-history'
import { errorMessage } from '#shared/errors/error-message'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { sections, type Section, type TransferApi } from '#shared/config-transfer/types'
import { getAdvancedSearchEntry } from '../advanced-search'
import { SettingsGroup } from '../../section-layout/SettingsGroup'
import { matchesSettingsSearch } from '../../search/settings-search'
import { SETTING_LABELS } from '../../search/setting-labels'
import {
  commit,
  dismissPending,
  exportConfig,
  previewImport,
  previewUndo,
  PreviewChanged,
  type Preview
} from './transfer'

type Mode = 'export' | 'import' | 'undo'
const names: Record<Section, string> = {
  appearance: 'Appearance and language',
  wallpaper: 'Wallpaper and shade',
  editor: 'Editor',
  terminal: 'Terminal and palettes',
  chat: 'Chat',
  models: 'Models and reasoning',
  enhancement: 'Prompt enhancement',
  notifications: 'Notifications',
  layout: 'Layout',
  shortcuts: 'Shared shortcuts'
}

// Prefer the existing settings titles, then localize nested choices without exposing their storage paths.
function fieldLabel(id: string, section: Section, t: Translate): string {
  if (Object.hasOwn(SETTING_LABELS, id)) {
    return Reflect.get(SETTING_LABELS, id)
  }
  if (section === 'shortcuts') {
    return id
  }
  const parts = id.split('/')
  const key = section === 'models' || id.startsWith('enhancement') ? parts[0] : (parts.at(-1) ?? id)
  const fallback = key.replace(/([a-z])([A-Z])/g, '$1 $2')
  const label = t(
    `configTransfer.fields.${key}`,
    fallback.charAt(0).toUpperCase() + fallback.slice(1)
  )
  return parts.length > 1 && key === parts[0] ? `${label} · ${parts.at(-1)}` : label
}

function display(value: unknown, t: Translate): string {
  if (typeof value === 'boolean') {
    return value ? t('configTransfer.on', 'On') : t('configTransfer.off', 'Off')
  }
  if (value === null || value === '') {
    return '—'
  }
  if (Array.isArray(value)) {
    return value.map((item) => (typeof item === 'string' ? item : item.name)).join(', ') || '[]'
  }
  return String(value)
}

export function ConfigTransferSection({ api }: { api: TransferApi }): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const query = useAppStoreKey('settingsSearchQuery')
  const entry = getAdvancedSearchEntry().transfer
  const [mode, setMode] = useState<Mode | null>(null)
  const [plan, setPlan] = useState<Preview | null>(null)
  const [selected, setSelected] = useState<Section[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [available, setAvailable] = useState(false)
  const [thumb, setThumb] = useState('')
  const [stale, setStale] = useState(false)
  const labels = {
    export: t('configTransfer.export', 'Export settings'),
    import: t('configTransfer.import', 'Import settings'),
    undo: t('configTransfer.undo', 'Restore previous settings')
  }

  async function refresh(): Promise<void> {
    const state = await history()
    setPending(!!state.pending)
    setAvailable(!!(state.pending ?? state.last))
  }
  useEffect(() => {
    void refresh().catch(() => setAvailable(false))
  }, [])
  useEffect(() => {
    const bytes = plan?.image?.after.bytes
    const url = bytes ? URL.createObjectURL(new Blob([bytes.slice()])) : ''
    setThumb(url)
    return () => {
      if (url) {
        URL.revokeObjectURL(url)
      }
    }
  }, [plan])

  async function run(task: () => Promise<void>): Promise<void> {
    setBusy(true)
    setError('')
    try {
      await task()
    } catch (cause) {
      if (cause instanceof PreviewChanged) {
        setError(
          t('configTransfer.stale', 'Settings changed after preview. Close and preview again.')
        )
      } else {
        const message = t(
          'configTransfer.error',
          'Could not finish. Check the file, shortcut conflicts and backup, then preview again.'
        )
        setError(`${message} ${errorMessage(cause)}`)
      }
    }
    await refresh().catch(() => setAvailable(false))
    setBusy(false)
  }

  function open(next: Mode): void {
    void run(async () => {
      const preview =
        next === 'import'
          ? await previewImport(api)
          : next === 'undo'
            ? await previewUndo(api)
            : null
      if (next === 'import' && !preview) {
        return
      }
      setStale(false)
      setPlan(preview)
      setSelected(
        sections.filter(
          (section) =>
            !preview ||
            preview.changes.some((change) => change.section === section) ||
            (section === 'wallpaper' && preview.image)
        )
      )
      setMode(next)
    })
  }

  const visible = sections.filter(
    (section) =>
      !plan ||
      plan.changes.some((change) => change.section === section) ||
      (section === 'wallpaper' && plan.image)
  )
  const dismiss = mode === 'undo' && pending && !visible.length
  const count =
    (plan?.changes.filter(({ section }) => selected.includes(section)).length ?? 0) +
    (selected.includes('wallpaper') && plan?.image ? 1 : 0)
  const warning = t(
    'configTransfer.interrupted',
    'An import was interrupted. Review the backup in Settings → Advanced.'
  )
  function submit(): void {
    void run(async () => {
      if (dismiss && plan) {
        await dismissPending(plan)
        toast.dismiss('config-transfer-interrupted')
      } else if (plan) {
        setStale(true)
        await commit(api, plan, selected)
        toast.dismiss('config-transfer-interrupted')
        toast.success(t('configTransfer.applied', 'Applied {{total}} changes.', { total: count }))
      } else {
        if (!(await exportConfig(api, selected))) {
          return
        }
        toast.success(t('configTransfer.saved', 'Settings exported.'))
      }
      setMode(null)
      setPlan(null)
    })
  }

  return (
    <SettingsGroup
      id="advanced-config-transfer"
      title={entry.title}
      description={entry.description}
      className={matchesSettingsSearch(query, [entry]) ? undefined : 'hidden'}
    >
      <div className="flex flex-wrap items-center gap-2 py-3">
        {(['export', 'import', 'undo'] as const).map((action) => (
          <Button
            key={action}
            size="sm"
            variant="outline"
            onClick={() => open(action)}
            disabled={busy || (action === 'undo' && !available) || (action === 'import' && pending)}
          >
            {labels[action]}
          </Button>
        ))}
        {busy && !mode && (
          <span role="status" className="text-xs text-muted-foreground">
            {t('configTransfer.loading', 'Preparing preview…')}
          </span>
        )}
      </div>
      {pending && (
        <p className="py-2 text-settings-detail" role="status">
          {warning}
        </p>
      )}
      {error && !mode && (
        <p role="alert" className="break-words py-2 text-settings-detail text-destructive">
          {error}
        </p>
      )}
      <Dialog
        open={!!mode}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setMode(null)
            setPlan(null)
            setError('')
          }
        }}
      >
        <DialogContent size="list" busy={busy} scrollable>
          <DialogHeader>
            <DialogTitle>{mode && labels[mode]}</DialogTitle>
            <DialogDescription>
              {mode === 'export'
                ? t(
                    'configTransfer.private',
                    'No credentials, projects or conversations. Wallpaper includes the original image.'
                  )
                : mode === 'undo'
                  ? t(
                      'configTransfer.protect',
                      'Later edits are skipped. Review the values to restore.'
                    )
                  : t(
                      'configTransfer.review',
                      'Review current → incoming values. Applying replaces the last undo backup.'
                    )}
            </DialogDescription>
          </DialogHeader>
          {plan?.meta && (
            <p className="text-xs text-muted-foreground">
              {t('configTransfer.version', 'Orca {{version}}', { version: plan.meta.appVersion })} ·{' '}
              {plan.meta.platform} · {new Date(plan.meta.exportedAt).toLocaleString(intlLocale)}
            </p>
          )}
          {plan && (
            <p className="text-sm" role="status">
              {t(
                'configTransfer.counts',
                '{{changed}} selected · {{unchanged}} unchanged · {{skipped}} skipped',
                { changed: count, unchanged: plan.unchanged, skipped: plan.skipped.length }
              )}
            </p>
          )}
          {!!plan?.skipped.length && (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">
                {t('configTransfer.skipped', 'Unsupported, conflicting or edited items')}
              </summary>
              <p className="break-all py-2">{plan.skipped.join(', ')}</p>
            </details>
          )}
          {!!visible.length && mode !== 'undo' && (
            <label className="flex items-center gap-2 text-sm font-medium">
              <Checkbox
                disabled={busy}
                checked={
                  selected.length === visible.length
                    ? true
                    : selected.length
                      ? 'indeterminate'
                      : false
                }
                onCheckedChange={(checked) => setSelected(checked ? visible : [])}
              />
              {t('configTransfer.all', 'Select all')}
            </label>
          )}
          <div className="divide-y divide-border">
            {visible.map((section) => (
              <div key={section} className="space-y-2 py-2">
                <label className="flex items-center gap-2 text-sm">
                  {mode !== 'undo' && (
                    <Checkbox
                      checked={selected.includes(section)}
                      disabled={busy}
                      onCheckedChange={(checked) =>
                        setSelected((list) =>
                          checked ? [...list, section] : list.filter((s) => s !== section)
                        )
                      }
                    />
                  )}
                  {t(`configTransfer.${section}`, names[section])}
                </label>
                {section === 'shortcuts' && (
                  <p className="text-xs text-muted-foreground">
                    {t(
                      'configTransfer.shared',
                      'Affects all profiles on this platform. Shortcuts from other operating systems are skipped.'
                    )}
                  </p>
                )}
                {section === 'wallpaper' && plan?.image && (
                  <div className="flex items-center gap-3 text-xs">
                    {thumb && (
                      <img className="h-12 w-20 rounded-md object-cover" src={thumb} alt="" />
                    )}
                    {plan.image.before.name || '—'} ({plan.image.before.shade}%) →{' '}
                    {plan.image.after.name || '—'} ({plan.image.after.shade}%)
                  </div>
                )}
                {plan?.changes
                  .filter((item) => item.section === section)
                  .map(({ id, before, after }) => (
                    <div className="grid grid-cols-2 gap-3 break-all text-xs" key={id}>
                      <span className="text-muted-foreground">{fieldLabel(id, section, t)}</span>
                      <span>
                        {display(before, t)} → {display(after, t)}
                      </span>
                    </div>
                  ))}
              </div>
            ))}
          </div>
          {error && (
            <p role="alert" className="break-words text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setMode(null)
                setPlan(null)
                setError('')
              }}
            >
              {t('configTransfer.cancel', 'Cancel')}
            </Button>
            <Button disabled={busy || stale || (!dismiss && !selected.length)} onClick={submit}>
              {busy
                ? t('configTransfer.working', 'Saving…')
                : dismiss
                  ? t('configTransfer.dismiss', 'Dismiss recovery')
                  : mode && labels[mode]}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsGroup>
  )
}
