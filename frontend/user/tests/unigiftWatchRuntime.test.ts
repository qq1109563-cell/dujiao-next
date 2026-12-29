import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createRenderer, nextTick } from 'vue'
import { createPinia } from 'pinia'
import { createHead } from '@unhead/vue/server'

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  plugins: [vue()],
})
const bootstrapStorage = { getItem: () => null, setItem() {}, removeItem() {} }
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: bootstrapStorage, writable: true })
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true, language: 'zh-CN' }, writable: true })
Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage: bootstrapStorage, matchMedia: () => ({ matches: false }) }, writable: true })
Object.defineProperty(globalThis, 'document', { configurable: true, value: { hidden: false, documentElement: { classList: { toggle() {} } } }, writable: true })
const load = (name: string) => vite.ssrLoadModule('/src/' + name + '.ts')
const { useStockChecks } = await load('templates/unigift/useStockWatch')
const { WATCH_STORAGE } = await load('templates/unigift/watchlist')

after(() => vite.close())

class Target {
  private listeners = new Map<string, Set<(event: any) => void>>()
  addEventListener(type: string, listener: (event: any) => void) {
    let set = this.listeners.get(type)
    if (!set) this.listeners.set(type, set = new Set())
    set.add(listener)
  }
  removeEventListener(type: string, listener: (event: any) => void) { this.listeners.get(type)?.delete(listener) }
  dispatch(type: string, event: any = { type }) { for (const listener of this.listeners.get(type) ?? []) listener(event) }
}

function environment(seed: string | null, getItemFailure = false) {
  const storageData = new Map<string, string>()
  if (seed !== null) storageData.set(WATCH_STORAGE, seed)
  let failGet = getItemFailure
  const localStorage = {
    getItem(key: string) { if (failGet) throw new Error('storage unavailable'); return storageData.get(key) ?? null },
    setItem(key: string, value: string) { storageData.set(key, value) },
    removeItem(key: string) { storageData.delete(key) },
  }
  const document = Object.assign(new Target(), { hidden: false })
  const window = Object.assign(new Target(), { localStorage, setTimeout, clearTimeout })
  const navigator = { onLine: true }
  const previous = new Map<PropertyKey, PropertyDescriptor | undefined>()
  for (const [key, value] of Object.entries({ document, window, localStorage, navigator })) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, { configurable: true, value, writable: true })
  }
  return {
    document, window, localStorage, navigator,
    failStorage() { failGet = true },
    recoverStorage() { failGet = false },
    restore() { for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    } },
  }
}

async function mount(t: any, seed: string | null, loader: () => Promise<any[]>) {
  const env = environment(seed)
  const pinia = createPinia()
  let store: any
  const app = createRenderer({
    createComment: () => ({}), createElement: () => ({}), createText: () => ({}),
    parentNode: () => null, nextSibling: () => null, insert() {}, remove() {}, patchProp() {},
    setText() {}, setElementText() {},
  }).createApp({ setup() { store = useStockChecks(loader); return () => null } })
  app.use(pinia).use(createHead())
  app.mount({})
  t.after(() => { app.unmount(); env.restore() })
  await nextTick()
  return { store, env }
}

const slug50 = 'apple-gift-card-us-50'
const slug100 = 'apple-gift-card-us-100'
const product = (slug: string) => ({ slug, price_amount: 7, fulfillment_type: 'auto', stock_status: 'in_stock', skus: [{ is_active: true, price_amount: 7, auto_stock_available: 1 }] })

test('same-size cross-page watch replacement cancels the old catalog response', async t => {
  const pending: Array<(items: any[]) => void> = []
  const { store, env } = await mount(t, JSON.stringify([slug50]), () => new Promise(resolve => pending.push(resolve)))
  assert.equal(pending.length, 1)
  env.localStorage.setItem(WATCH_STORAGE, JSON.stringify([slug100]))
  env.window.dispatch('storage', { key: WATCH_STORAGE })
  await nextTick()
  assert.equal(pending.length, 2)
  pending[0]([product(slug50)])
  await nextTick()
  assert.deepEqual(store.latest, [])
  pending[1]([product(slug100)])
  await nextTick()
  assert.deepEqual(store.latest, [product(slug100)])
})

test('background cancellation prevents a late response and foreground starts a fresh check', async t => {
  const pending: Array<(items: any[]) => void> = []
  const { store, env } = await mount(t, JSON.stringify([slug50]), () => new Promise(resolve => pending.push(resolve)))
  assert.equal(pending.length, 1)
  env.document.hidden = true
  env.document.dispatch('visibilitychange')
  pending[0]([product(slug50)])
  await nextTick()
  assert.deepEqual(store.latest, [])
  env.document.hidden = false
  env.document.dispatch('visibilitychange')
  await nextTick()
  assert.equal(pending.length, 2)
  pending[1]([product(slug50)])
  await nextTick()
  assert.deepEqual(store.latest, [product(slug50)])
})

test('offline cancellation reports offline and reconnect starts a fresh check', async t => {
  const pending: Array<(items: any[]) => void> = []
  const { store, env } = await mount(t, JSON.stringify([slug50]), () => new Promise(resolve => pending.push(resolve)))
  assert.equal(pending.length, 1)
  env.navigator.onLine = false
  env.window.dispatch('offline')
  await nextTick()
  assert.equal(store.status, 'offline')
  pending[0]([product(slug50)])
  await nextTick()
  assert.deepEqual(store.latest, [])
  env.navigator.onLine = true
  env.window.dispatch('online')
  await nextTick()
  assert.equal(pending.length, 2)
  pending[1]([product(slug50)])
  await nextTick()
  assert.deepEqual(store.latest, [product(slug50)])
})

test('a transient storage read failure stays session-only until a later sync succeeds', async t => {
  const { store, env } = await mount(t, JSON.stringify([slug50]), async () => [])
  env.failStorage()
  store.restore()
  assert.equal(store.sessionOnly, true)
  env.recoverStorage()
  env.window.dispatch('storage', { key: WATCH_STORAGE })
  await nextTick()
  assert.equal(store.sessionOnly, false)
  assert.deepEqual(store.watched, [slug50])
})
