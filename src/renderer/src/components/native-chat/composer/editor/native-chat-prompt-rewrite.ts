import { closeHistory } from '@tiptap/pm/history'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { Editor } from '@tiptap/react'
import { createNonSecureContextUuid } from '#shared/identifiers/non-secure-context-uuid'
import type { MarkdownTextChange } from '#shared/native-chat/input/composer/native-chat-markdown-lines'
import type { MarkdownTextEdit } from '#shared/native-chat/input/composer/native-chat-markdown-line-edits'
import { mountedEditorView } from './native-chat-mounted-editor-view'
import {
  applyPromptTextChanges,
  promptLeafText,
  promptText,
  promptTextOffset
} from './native-chat-prompt-document'

export type NativeChatPromptRewriteUndo = {
  isCurrent: () => boolean
  undo: () => boolean
}

export type NativeChatPromptRewrite = {
  text: string
  isCurrent: () => boolean
  apply: (enhanced: string) => NativeChatPromptRewriteUndo | null
}

function promptReferences(doc: ProseMirrorNode): { node: ProseMirrorNode; position: number }[] {
  const references: { node: ProseMirrorNode; position: number }[] = []
  doc.descendants((node, position) => {
    if (node.isInline && !node.isText && node.isAtom && node.type.name !== 'hardBreak') {
      references.push({ node, position })
    }
  })
  return references
}

/** Rewrite only the text between chip nodes, keeping their metadata and the editor's undo history. */
function captureNativeChatPromptRewrite(editor: Editor): NativeChatPromptRewrite {
  const original = editor.state.doc
  const text = promptText(original)
  const prefix = text.includes('⟦orca-ref-')
    ? `⟦orca-ref-${createNonSecureContextUuid()}-`
    : '⟦orca-ref-'
  const references = promptReferences(original).map(({ node, position }, index) => ({
    node,
    token: promptLeafText(node),
    from: promptTextOffset(original, position),
    placeholder: `${prefix}${index + 1}⟧`
  }))
  const ranges = references.map(({ from, token }, index) => ({
    from: index === 0 ? 0 : references[index - 1].from + references[index - 1].token.length,
    to: from,
    token
  }))
  const last = references.at(-1)
  ranges.push({ from: last ? last.from + last.token.length : 0, to: text.length, token: '' })
  const masked = ranges
    .map(({ from, to }, index) => text.slice(from, to) + (references[index]?.placeholder ?? ''))
    .join('')

  const ownsDocument = (doc: ProseMirrorNode) => {
    const view = mountedEditorView(editor)
    return Boolean(
      view?.dom.isConnected &&
      !view.composing &&
      editor.isEditable &&
      editor.state.doc === doc &&
      view.dom.checkVisibility()
    )
  }

  return {
    text: masked,
    isCurrent: () => ownsDocument(original),
    apply: (enhanced) => {
      if (!ownsDocument(original)) {
        return null
      }
      const parts = enhanced.split(new RegExp(`(${prefix}\\d+⟧)`, 'u'))
      if (
        parts.length !== 2 * references.length + 1 ||
        references.some(({ placeholder }, index) => parts[2 * index + 1] !== placeholder)
      ) {
        return null
      }
      const changes: MarkdownTextChange[] = []
      const expected = ranges
        .map(({ from, to, token }, index) => {
          const rewritten = parts[index * 2]
          if (rewritten !== text.slice(from, to)) {
            changes.push({ from, to, text: rewritten })
          }
          return rewritten + token
        })
        .join('')
      const accepts = (doc: ProseMirrorNode): boolean => {
        const nodes = promptReferences(doc)
        return (
          promptText(doc) === expected &&
          nodes.length === references.length &&
          nodes.every(({ node }, index) => node.eq(references[index].node))
        )
      }
      const end = expected.length
      if (!applyPromptTextChanges(editor, { changes, selection: { start: end, end } }, accepts)) {
        return null
      }
      const applied = editor.state.doc
      editor.view.dispatch(closeHistory(editor.state.tr))
      return {
        isCurrent: () => ownsDocument(applied),
        undo: () => ownsDocument(applied) && editor.commands.undo()
      }
    }
  }
}

/** The composer handle keeps text changes in the editor so they participate in its undo history. */
export function nativeChatPromptEditCommands(editor: Editor) {
  return {
    applyTextEdit: (edit: MarkdownTextEdit) => applyPromptTextChanges(editor, edit),
    capturePromptRewrite: () => captureNativeChatPromptRewrite(editor)
  }
}
