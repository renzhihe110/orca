import { shell } from 'electron'
import { stat } from 'node:fs/promises'
import { openPathInDefaultApp } from '../../external-editors/default-app-location-open'
import type { ShellOpenLocalPathResult } from '../../../shared/shell/opening/shell-open-types'
import { resolveOwnedPathTarget } from './shell-owned-path-target'
import { inspectLinkedFile } from './linked-file-inspection'

export async function openInFileManager(
  store: Parameters<typeof resolveOwnedPathTarget>[2],
  pathValue: string,
  ownerHostId: unknown,
  mode?: 'open-directory'
): Promise<ShellOpenLocalPathResult> {
  const target = await resolveOwnedPathTarget(pathValue, ownerHostId, store)
  if (!target.ok) {
    return target
  }
  try {
    if (mode === 'open-directory') {
      if (
        !(await stat(target.path)).isDirectory() ||
        (await inspectLinkedFile(target.path)) !== 'open'
      ) {
        return { ok: false, reason: 'not-found' }
      }
      const error = await openPathInDefaultApp(target.path, undefined)
      return error ? { ok: false, reason: 'launch-failed' } : { ok: true }
    }
    shell.showItemInFolder(target.path)
    return { ok: true }
  } catch {
    return { ok: false, reason: 'launch-failed' }
  }
}
