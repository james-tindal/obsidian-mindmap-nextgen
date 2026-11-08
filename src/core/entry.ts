import { loadMathJax, Plugin } from 'obsidian'

export const __entry = {} as { plugin: Plugin }

export default class extends Plugin {
  async onload() {
    __entry.plugin = this
    // Math labels are rendered synchronously, so MathJax has to be loaded before any map
    await loadMathJax()
    import('./main')
  }
}
