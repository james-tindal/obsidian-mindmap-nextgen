// Stand-in for the 'obsidian' package, which ships only type declarations.
// Unit tests that import modules depending on 'obsidian' resolve to this file.
export const MarkdownRenderer = {}
export const parseLinktext = () => ({})
export const getFrontMatterInfo = () => ({})
export const loadPrism = async () => ({ languages: {}, highlight: (code: string) => code })
export const loadMathJax = async () => {}
export const finishRenderMath = async () => {}
export const renderMath = (source: string) => ({ outerHTML: `<mjx-container>${source}</mjx-container>` })
export class TFile {}
