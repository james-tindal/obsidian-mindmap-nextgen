import { expect, test, vi } from 'vitest'
import { numberText, SettingComponent } from './SettingComponent'

const { text, globalSettings } = vi.hoisted(() => ({
  text: { setValue: vi.fn(), onChange: vi.fn(), setPlaceholder: vi.fn(), getValue: vi.fn() },
  globalSettings: {} as Record<string, unknown>,
}))

vi.mock('src/settings/filesystem', () => ({ globalSettings }))
vi.mock('obsidian', () => ({
  Setting: class {
    settingEl = {}
    setName() { return this }
    addText(callback: (control: typeof text) => void) { callback(text); return this }
  },
}))
vi.stubGlobal('createFragment', () => ({}))

// NaN is what an emptied field gives, null what it becomes when the settings are saved and loaded
test.each([[20, '20'], [0, '0'], [NaN, ''], [null, '']])('a number field shows %s as "%s"', (value, shown) => {
  globalSettings.fitPadding = value
  SettingComponent({ name: 'Edge padding', key: 'fitPadding', control: numberText('') }).global()
  expect(text.setValue).toHaveBeenLastCalledWith(shown)
})
