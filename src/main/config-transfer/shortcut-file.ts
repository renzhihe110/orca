import { lstat, mkdir, readFile, realpath, stat } from 'node:fs/promises'
import { dirname } from 'node:path'
import { isFileMissing } from '#shared/errors/errno-code'
import { withoutByteOrderMark } from '#shared/text/byte-order-mark'
import { createEmptyDocument, isJsonObject } from '../keybindings/keybinding-file-parser'
import { writePluginFileAtomically } from '../plugins/installation/plugin-atomic-file-write'

// Resolve dotfile links before publication. A dangling link must never be replaced.
export async function readShortcutSource(path: string) {
  const entry = await lstat(path).catch((error: unknown) => {
    if (!isFileMissing(error)) {
      throw error
    }
    return null
  })
  if (!entry) {
    return { target: path, text: null, mode: 0o600, document: createEmptyDocument() }
  }
  const target = await realpath(path)
  const text = await readFile(target, 'utf8')
  const document: unknown = JSON.parse(withoutByteOrderMark(text))
  if (!isJsonObject(document)) {
    throw new Error('Invalid keybindings file')
  }
  return { target, text, mode: (await stat(target)).mode & 0o777, document }
}

export async function publishShortcuts(
  path: string,
  source: Awaited<ReturnType<typeof readShortcutSource>>,
  contents: string
): Promise<void> {
  await mkdir(dirname(source.target), { recursive: true })
  await writePluginFileAtomically(source.target, contents, {
    mode: source.mode,
    // A concurrent Settings edit may have landed while the import was being prepared.
    isCurrent: async () => {
      const current = await readShortcutSource(path)
      if (
        current.target !== source.target ||
        current.text !== source.text ||
        current.mode !== source.mode
      ) {
        throw new Error('Keybindings changed during import')
      }
      return true
    }
  })
}
