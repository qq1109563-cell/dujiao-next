import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, type App } from 'vue'
import { adminAPI } from '@/api/admin'
import i18n from '@/i18n'
import Settings from './Settings.vue'

const { stub, store } = vi.hoisted(() => ({
  stub: () => ({ default: { render: () => null } }),
  store: { template: 'atelier', currency: 'USD' },
}))
vi.mock('@/components/RichEditor.vue', stub)
vi.mock('@/components/admin/MediaPicker.vue', stub)
vi.mock('./components/SettingsSMTPTab.vue', stub)
vi.mock('./components/SettingsCaptchaTab.vue', stub)
vi.mock('./components/SettingsOrderEmailTemplateTab.vue', stub)
vi.mock('./components/SettingsNavigationTab.vue', stub)
vi.mock('./components/SettingsHomeAnnouncementTab.vue', stub)
vi.mock('./components/SettingsUpstreamSyncTab.vue', stub)
vi.mock('vue-router', () => ({ RouterLink: { render: () => null } }))
vi.mock('@/utils/notify', () => ({ notifySuccess: vi.fn(), notifyError: vi.fn() }))
vi.mock('@/api/admin', () => {
  const empty = async () => ({ data: {} })
  return { adminAPI: {
    getSettings: async ({ key }: { key: string }) => key === 'site_config'
      ? { data: { data: { storefront_template: store.template, template_mode: 'list', default_theme: 'system', currency: store.currency, languages: ['zh-CN', 'en-US'] } } }
      : empty(),
    getSMTPSettings: empty, getCaptchaSettings: empty, getTelegramAuthSettings: empty,
    getGoogleAuthSettings: empty, getOrderEmailTemplateSettings: empty,
    updateSettings: vi.fn(),
  } }
})

let app: App | undefined
let root: HTMLDivElement

afterEach(() => {
  app?.unmount()
  root?.remove()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

describe('storefront settings', () => {
  it.each([['atelier', 'unigift'], ['unigift', 'classic'], ['unigift', 'vault']])(
    'changes %s to %s without rewriting order and registration settings', async (from, to) => {
      vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
      store.template = from
      store.currency = 'USD'
      root = document.createElement('div')
      document.body.appendChild(root)
      app = createApp(Settings)
      app.use(i18n)
      app.mount(root)
      const radio = (name: string) => root.querySelector<HTMLButtonElement>(`[role="radio"][value="${name}"]`)!
      await vi.waitFor(() => expect(radio(from)?.getAttribute('aria-checked')).toBe('true'))
      const tab = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
        .find(el => el.textContent === i18n.global.t('admin.settings.tabs.template'))!
      tab.dispatchEvent(new MouseEvent('mousedown', { button: 0, bubbles: true }))
      await nextTick()
      expect(tab.getAttribute('aria-selected')).toBe('true')
      radio(to).click()
      await nextTick()
      expect(radio(to).getAttribute('aria-checked')).toBe('true')
      const save = Array.from(root.querySelectorAll('button'))
        .find(el => el.textContent?.trim() === i18n.global.t('admin.settings.actions.save'))!
      // A second administrator changed currency after this tab loaded.
      store.currency = 'CNY'
      save.click()
      await vi.waitFor(() => expect(adminAPI.updateSettings).toHaveBeenCalledTimes(1))
      expect(adminAPI.updateSettings).toHaveBeenCalledWith({
        key: 'site_config',
        value: { storefront_template: to, template_mode: 'list', default_theme: 'system', currency: 'CNY', languages: ['zh-CN', 'en-US'] },
      })
    },
  )

  it.each(['zh-CN', 'zh-TW', 'en-US'] as const)('provides the theme name and description in %s', (locale) => {
    for (const key of ['unigiftMode', 'unigiftModeDesc']) {
      expect(i18n.global.te('admin.settings.template.' + key, locale)).toBe(true)
    }
  })
})
