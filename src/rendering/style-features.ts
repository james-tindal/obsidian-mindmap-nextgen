import { settingChanges } from 'src/settings/filesystem'
import Callbag from 'src/utilities/callbag'
import { globalStyle } from './style-tools'


const { source: renderCodeblocks$, push: renderCodeblocks } = Callbag.subject<void>()
const { source: renderTabs$, push: renderTabs } = Callbag.subject<void>()
export { renderCodeblocks$, renderTabs$ }
const renderAll = () => { renderTabs(); renderCodeblocks() }

export function loadStyleFeatures() {
  globalStyle.registerStyleElement()
}


// Color setting updates
settingChanges.listen('coloring', renderAll)
settingChanges.listen('defaultColor', renderAll)
settingChanges.listen('depth1Color', renderAll)
settingChanges.listen('depth2Color', renderAll)
settingChanges.listen('depth3Color', renderAll)
settingChanges.listen('colorFreezeLevel', renderAll)
//

settingChanges.listen('defaultThickness', renderAll)
settingChanges.listen('depth1Thickness', renderAll)
settingChanges.listen('depth2Thickness', renderAll)
settingChanges.listen('depth3Thickness', renderAll)
settingChanges.listen('lineHeight', renderAll)
settingChanges.listen('animationDuration', renderAll)
settingChanges.listen('fitPadding', renderAll)
settingChanges.listen('initialExpandLevel', renderAll)
settingChanges.listen('maxWidth', renderAll)
settingChanges.listen('nodeMinHeight', renderAll)
settingChanges.listen('paddingX', renderAll)
settingChanges.listen('spacingHorizontal', renderAll)
settingChanges.listen('spacingVertical', renderAll)
settingChanges.listen('titleAsRootNode', renderTabs)
