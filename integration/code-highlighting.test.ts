import { expect, test } from 'vitest'
import { evalInObsidian } from 'obsidian-integration-testing'
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin'

const markdown = `---
markmap:
  animationDuration: 0
  initialExpandLevel: -1
---
# Root
## Code
\`\`\`js
const x = 1
\`\`\`
`

test('code in a mindmap tab is syntax highlighted', async () => {
  const { codeColor, tokenColors } = await evalInObsidian({
    vaultPath: getTemporaryVault().path,
    input: { markdown },
    callback: async ({ app, lib, markdown }) => {
      const file = await app.vault.create('Highlighting.md', markdown)
      await app.workspace.getLeaf(false).openFile(file)
      app.commands.executeCommandById('obsidian-mindmap-nextgen:mindmapnextgen:unpinned')
      const findCode = () => app.workspace.getLeavesOfType('mindmap-nextgen-plugin')[0]
        ?.view.containerEl.querySelector('svg.markmap foreignObject code')
      await lib.waitUntil({
        timeoutInMilliseconds: 10_000,
        message: 'the code node must finish syntax highlighting',
        predicate: () => {
          const code = findCode()
          return !!code?.querySelector('span') && !code.classList.contains('mmng-code-pending')
        },
      })
      const code = findCode()!
      return {
        codeColor: getComputedStyle(code).color,
        tokenColors: Array.from(code.querySelectorAll('span')).map(span => getComputedStyle(span).color),
      }
    },
  })
  expect(tokenColors.length).toBeGreaterThan(0)
  expect(tokenColors.some(color => color !== codeColor)).toBe(true)
})
