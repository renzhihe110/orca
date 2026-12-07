// Bound both sides of the draft rewrite before passing data through IPC or into the editor.
export const PROMPT_ENHANCEMENT_MAX_LENGTH = 64 * 1024

export const PROMPT_ENHANCEMENT_SETTINGS_SECTION = 'chat-prompt-enhancement'

export type NativeChatPromptEnhancementResult =
  | { status: 'enhanced'; text: string }
  | { status: 'not-configured' | 'invalid-draft' | 'invalid-result' | 'canceled' }
  | { status: 'failed'; error: string }
