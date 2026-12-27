import type { Component, TFile } from 'obsidian'
import { expect, test, vi } from 'vitest'
import { TabRenderer } from './renderer-tab'

const { markmap, viewOptions, firstTreeInstalled, firstMeasurement } = vi.hoisted(() => {
  const viewOptions = { current: {} as { fitPadding?: number } }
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
  return { markmap, viewOptions, firstTreeInstalled, firstMeasurement }
})

vi.mock('./renderer-common', () => ({
  createMarkmap: () => ({ markmap, getOptions: () => viewOptions.current }),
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

test('a late disk read does not replace newer content for the same note', async () => {
  const diskRead = Promise.withResolvers<string>()
  vi.stubGlobal('app', { vault: { cachedRead: () => diskRead.promise } })
  try {
    const container = { children: [undefined, {}] } as unknown as Parameters<typeof TabRenderer>[0]
    const renderer = TabRenderer(container, {} as Component)
    const file = { basename: 'Note' } as TFile
    const initial = renderer.firstRender(file)
    await renderer.render(file, '# Newer')
    diskRead.resolve('# Older')
    await initial

    expect(markmap.setTree).toHaveBeenLastCalledWith({ markdown: '# Newer' }, {})
  } finally {
    vi.unstubAllGlobals()
  }
})

test('the map is fitted again only when the padding changes', async () => {
  vi.stubGlobal('app', { vault: { cachedRead: async () => '# Note' } })
  try {
    const container = { children: [undefined, {}] } as unknown as Parameters<typeof TabRenderer>[0]
    const renderer = TabRenderer(container, {} as Component)
    const file = { basename: 'Note' } as TFile
    viewOptions.current = { fitPadding: 0 }
    await renderer.firstRender(file)
    markmap.fit.mockClear()

    viewOptions.current = { fitPadding: 0 }
    await renderer.render(file)
    expect(markmap.fit).not.toHaveBeenCalled()

    viewOptions.current = { fitPadding: 20 }
    await renderer.render(file)
    expect(markmap.fit).toHaveBeenCalledOnce()

    // Content such as an image is still being measured
    markmap.fit.mockClear()
    const measured = Promise.withResolvers<void>()
    markmap.setTree.mockImplementationOnce(() => { markmap.result = { pending: measured.promise } })
    viewOptions.current = { fitPadding: 30 }
    await renderer.render(file)
    expect(markmap.fit).not.toHaveBeenCalled()
    markmap.result = {}
    measured.resolve()
    await vi.waitFor(() => expect(markmap.fit).toHaveBeenCalledOnce())

    // An edit during the measurement replaces the tree, which then gets the fit
    markmap.fit.mockClear()
    const obsolete = Promise.withResolvers<void>()
    const current = Promise.withResolvers<void>()
    markmap.setTree.mockImplementationOnce(() => { markmap.result = { pending: obsolete.promise } })
    viewOptions.current = { fitPadding: 40 }
    await renderer.render(file)
    markmap.setTree.mockImplementationOnce(() => { markmap.result = { pending: current.promise } })
    await renderer.render(file, '# Edited')
    obsolete.resolve()
    await new Promise(resolve => setTimeout(resolve))
    expect(markmap.fit).not.toHaveBeenCalled()
    markmap.result = {}
    current.resolve()
    await vi.waitFor(() => expect(markmap.fit).toHaveBeenCalledOnce())

    markmap.fit.mockClear()
    await renderer.render(file, '# Edited again')
    expect(markmap.fit).not.toHaveBeenCalled()
  } finally {
    viewOptions.current = {}
    vi.unstubAllGlobals()
  }
})
