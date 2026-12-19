import type { Component, TFile } from 'obsidian'
import { expect, test, vi } from 'vitest'
import { TabRenderer } from './renderer-tab'

const { markmap, firstTreeInstalled, firstMeasurement } = vi.hoisted(() => {
  const firstTreeInstalled = Promise.withResolvers<void>()
  const firstMeasurement = Promise.withResolvers<void>()
  const markmap = {
    result: undefined as { pending?: Promise<void> } | undefined,
    fit: vi.fn(),
    setTree: vi.fn((root: { markdown: string }) => {
      markmap.result = root.markdown === '# First' ? { pending: firstMeasurement.promise } : {}
      if (root.markdown === '# First') firstTreeInstalled.resolve()
    }),
  }
  return { markmap, firstTreeInstalled, firstMeasurement }
})

vi.mock('./renderer-common', () => ({
  createMarkmap: () => ({ markmap, getOptions: () => ({}) }),
  transformMarkdown: (markdown: string) => ({ markdown }),
  splitMarkdown: () => ({ settings: {} }),
}))
vi.mock('src/settings/filesystem', () => ({ globalSettings: {} }))
vi.mock('src/rendering/screenshot', () => ({}))
vi.mock('src/internal-links/handle-internal-links', () => ({ registerInternalLinks: () => {} }))

test('an obsolete initial measurement does not fit the replacement note', async () => {
  vi.stubGlobal('app', { vault: { cachedRead: async () => '# First' } })
  try {
    const container = { children: [undefined, {}] } as unknown as Parameters<typeof TabRenderer>[0]
    const renderer = TabRenderer(container, {} as Component)
    const initial = renderer.firstRender({ basename: 'First' } as TFile)
    await firstTreeInstalled.promise
    await Promise.resolve()
    expect(markmap.fit).not.toHaveBeenCalled()

    await renderer.render({ basename: 'Second' } as TFile, '# Second')
    firstMeasurement.resolve()
    await initial

    expect(markmap.fit).not.toHaveBeenCalled()
  } finally {
    vi.unstubAllGlobals()
  }
})
