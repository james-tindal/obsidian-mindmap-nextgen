import { expect, test } from 'vitest'
import { evalInObsidian } from 'obsidian-integration-testing'
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin'

// The png export inlines each table cell's width, so text that is wider in the exported image
// wraps and the row grows past its fixed-height box. The last row must not be cut off.

test('png export embeds the map font', async () => {
  const result = await evalInObsidian({
    vaultPath: getTemporaryVault().path,
    input: {},
    callback: (async ({ app }: { app: any }) => {
      await app.vault.create('FontScreenshot.md', '# Root\n## WWW iii 1234567890')
      await app.workspace.getLeaf(false).openFile(app.vault.getAbstractFileByPath('FontScreenshot.md'))
      app.commands.executeCommandById('obsidian-mindmap-nextgen:mindmapnextgen:unpinned')
      const deadline = Date.now() + 5000
      while (!app.workspace.getLeavesOfType('mindmap-nextgen-plugin').length) {
        if (Date.now() >= deadline) throw new Error('The mindmap tab did not open')
        await new Promise(resolve => setTimeout(resolve, 20))
      }
      await new Promise(resolve => setTimeout(resolve, 1500))
      const view = app.workspace.getLeavesOfType('mindmap-nextgen-plugin')[0].view
      const svg = view.containerEl.querySelector('svg.markmap') as SVGSVGElement
      svg.style.setProperty('font-family', 'Inter', 'important')
      svg.querySelectorAll<HTMLElement>('*').forEach(element => element.style.setProperty('font-family', 'Inter', 'important'))
      const originalStyles = svg.querySelectorAll('style').length
      const originalWrite = Object.getOwnPropertyDescriptor(navigator.clipboard, 'write')
      const originalCreateElement = document.createElement.bind(document)
      let capturedSvg = ''
      let copied = false
      document.createElement = ((name: string, options?: ElementCreationOptions) => {
        const element = originalCreateElement(name, options)
        if (name === 'img') {
          const image = element as HTMLImageElement
          const originalSetAttribute = image.setAttribute.bind(image)
          image.setAttribute = (attribute, value) => {
            if (attribute === 'src' && value.startsWith('data:image/svg+xml;base64,')) {
              capturedSvg = decodeURIComponent(escape(atob(value.split(',')[1])))
            }
            originalSetAttribute(attribute, value)
          }
        }
        return element
      }) as typeof document.createElement
      Object.defineProperty(navigator.clipboard, 'write', { configurable: true, value: async () => { copied = true } })
      try {
        await view.renderer.takeScreenshot()
        const limit = Date.now() + 8000
        while (!copied) {
          if (Date.now() >= limit) throw new Error('No screenshot was copied')
          await new Promise(resolve => setTimeout(resolve, 20))
        }
        const parsed = new DOMParser().parseFromString(capturedSvg, 'image/svg+xml')
        const embeddedStyle = Array.from(parsed.querySelectorAll('style')).map(style => style.textContent).join('\n')
        return { embeddedStyle, originalStyles, stylesRemaining: svg.querySelectorAll('style').length }
      } finally {
        document.createElement = originalCreateElement
        if (originalWrite) Object.defineProperty(navigator.clipboard, 'write', originalWrite)
        else Reflect.deleteProperty(navigator.clipboard, 'write')
      }
    }) as any,
  }) as { embeddedStyle: string, originalStyles: number, stylesRemaining: number }
  expect(result.embeddedStyle).toMatch(/font-family:\s*Inter/i)
  expect(result.embeddedStyle).toContain('data:application/octet-stream;base64,')
  expect(result.stylesRemaining).toBe(result.originalStyles)
}, 60000)

test('png export does not clip the last table row', async () => {
  const columns = await evalInObsidian({
    vaultPath: getTemporaryVault().path,
    input: {},
    callback: (async ({ app }: { app: any }) => {
      const note = '---\nmarkmap:\n  animationDuration: 0\n---\n\n# Root\n## Table\n| left | right |\n|:--|--:|\n| a | b |\n| longer cell | x |\n'
      await app.vault.create('TableScreenshot.md', note)
      await app.workspace.getLeaf(false).openFile(app.vault.getAbstractFileByPath('TableScreenshot.md'))
      app.commands.executeCommandById('obsidian-mindmap-nextgen:mindmapnextgen:unpinned')
      const deadline = Date.now() + 5000
      while (!app.workspace.getLeavesOfType('mindmap-nextgen-plugin').length) {
        if (Date.now() >= deadline) throw new Error('The mindmap tab did not open')
        await new Promise(resolve => setTimeout(resolve, 20))
      }
      await new Promise(resolve => setTimeout(resolve, 1500))
      const view = app.workspace.getLeavesOfType('mindmap-nextgen-plugin')[0].view
      const map = view.containerEl.querySelector('svg.markmap') as SVGSVGElement
      for (const element of [map, ...map.querySelectorAll<HTMLElement>('*')]) element.style.setProperty('font-family', 'Inter', 'important')
      const originalWrite = Object.getOwnPropertyDescriptor(navigator.clipboard, 'write')
      let captured: Blob | undefined
      Object.defineProperty(navigator.clipboard, 'write', {
        configurable: true,
        value: async (items: ClipboardItem[]) => { captured = await items[0].getType('image/png') },
      })
      try {
        await view.renderer.takeScreenshot()
        const limit = Date.now() + 8000
        while (!captured) {
          if (Date.now() >= limit) throw new Error('No screenshot was copied')
          await new Promise(resolve => setTimeout(resolve, 20))
        }
      } finally {
        if (originalWrite) Object.defineProperty(navigator.clipboard, 'write', originalWrite)
        else Reflect.deleteProperty(navigator.clipboard, 'write')
      }
      const svg = view.containerEl.querySelector('svg.markmap') as SVGSVGElement
      const k = new DOMMatrix(getComputedStyle(svg.querySelector('g')!).transform).a || 1
      const svgRect = svg.getBoundingClientRect()
      const tableRect = svg.querySelector('table')!.getBoundingClientRect()
      const scale = 2 / k
      const bitmap = await createImageBitmap(captured)
      const canvas = document.createElement('canvas')
      canvas.width = bitmap.width
      canvas.height = bitmap.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(bitmap, 0, 0)
      const left = Math.floor((tableRect.left - svgRect.left) * scale)
      const width = Math.ceil(tableRect.width * scale)
      const { data } = ctx.getImageData(left, 0, width, canvas.height)
      // Heights of the text rows in a column range: runs of image rows containing light text pixels
      // (the link line is not light)
      const textRows = (from: number, to: number) => {
        const rows: number[] = []
        let run = 0
        for (let y = 0; y < canvas.height; y++) {
          let ink = false
          for (let x = from; x < to && !ink; x++) ink = [0, 1, 2].every(channel => data[(y * width + x) * 4 + channel] > 180)
          if (ink) run++
          else if (run) { rows.push(run); run = 0 }
        }
        if (run) rows.push(run)
        return rows
      }
      const edge = Math.floor(width * 0.1)
      return { left: textRows(0, edge), right: textRows(width - edge, width) }
    }) as any,
  }) as { left: number[], right: number[] }
  // "a" and "x" are both x-height letters, so a clipped last row shows as a shorter "x"
  expect(columns.right).toHaveLength(3)
  expect(columns.right[2]).toBe(columns.left[1])
}, 60000)
