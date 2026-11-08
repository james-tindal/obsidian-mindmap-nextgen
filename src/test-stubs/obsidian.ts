// Stand-in for the 'obsidian' package, which ships only type declarations.
// Unit tests that import modules depending on 'obsidian' resolve to this file.
export const MarkdownRenderer = {}
export const parseLinktext = () => ({})
export const getFrontMatterInfo = () => ({})
export class TFile {}
