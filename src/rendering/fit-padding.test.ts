// @vitest-environment happy-dom
import { parse } from '@markmap/parse'
import { approximateMeasurer } from '@markmap/render'
import { Markmap } from '@markmap/view'
import { expect, test } from 'vitest'

const WIDTH = 400
const HEIGHT = 150

// Fits the same map in a container of the default code block height and returns its scale
function fittedScale(fitPadding: number) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg') as SVGSVGElement
  document.body.append(svg)
  Object.defineProperties(svg, { clientWidth: { value: WIDTH }, clientHeight: { value: HEIGHT } })
  const markmap = new Markmap(svg, { measurer: approximateMeasurer })
  markmap.setTree(parse('# Root\n## A\n## B\n## C\n## D\n## E\n## F\n## G\n## H').root, { fitPadding, duration: 0 })
  markmap.fit()
  return markmap.transform.k
}

test('fitPadding leaves its number of pixels free on each side', () => {
  expect(fittedScale(20) / fittedScale(0)).toBeCloseTo((HEIGHT - 40) / HEIGHT)
})

test('a padding larger than the container still shows the map', () => {
  expect(fittedScale(100) / fittedScale(0)).toBeCloseTo(0.5)
})
