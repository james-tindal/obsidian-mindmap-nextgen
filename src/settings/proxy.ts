import { Editor } from 'obsidian'
import { updateMarkmapFrontmatter } from './update-markmap-frontmatter'

import { splitMarkdown } from 'src/rendering/renderer-common'

export function createSettingsProxy<Type extends 'file' | 'codeBlock'>(type: Type, editor: Editor) {
  const markdown = editor.getValue()
  const { settings } = splitMarkdown(type, markdown)

  function persist(update: (current: typeof settings) => void) {
    const markdown = editor.getValue()
    const output = updateMarkmapFrontmatter(markdown, update)
    editor.replaceRange(output, { line: 0, ch: 0 }, editor.offsetToPos(markdown.length))
  }

  return new Proxy(settings, {
    set(target, key, value) {
      persist(current => { Reflect.set(current, key, value) })
      return Reflect.set(target, key, value)
    },
    deleteProperty(target, key) {
      persist(current => { Reflect.deleteProperty(current, key) })
      return Reflect.deleteProperty(target, key)
    },
  })
}
