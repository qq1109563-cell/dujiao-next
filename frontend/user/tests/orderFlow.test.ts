import assert from 'node:assert/strict'
import { after, test, type TestContext } from 'node:test'
import { createServer } from 'vite'
import vue from '@vitejs/plugin-vue'
import { createRenderer, nextTick, reactive } from 'vue'
import { createMemoryHistory, createRouter, routeLocationKey, routerKey, type LocationQuery } from 'vue-router'
import { createPinia } from 'pinia'
import { createHead } from '@unhead/vue/server'

// Use storefront modules without a listening HTTP server or external provider.
const vite = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }, plugins: [vue()],
})
after(() => vite.close())
const load = (name: string) => vite.ssrLoadModule('/src/' + name + '.ts')
const { default: i18n } = await load('i18n/index')
Object.defineProperty(globalThis, 'document', { configurable: true, value: { documentElement: { classList: { toggle() {} } } } })
const { useAppStore } = await load('stores/app')
Reflect.deleteProperty(globalThis, 'document')
const { useGuestOrderDetail } = await load('composables/useGuestOrderDetail')
const { useGuestOrders } = await load('composables/useGuestOrders')
const { useOrderDetail } = await load('composables/useOrderDetail')
const { useToast } = await load('composables/useToast')
const { usePayment } = await load('composables/usePayment')
const { useCheckout } = await load('composables/useCheckout')
const { useCart } = await load('composables/useCart')
const { useCartStore } = await load('stores/cart')
const { useUserProfileStore } = await load('stores/userProfile')
const { useUserAuthStore } = await load('stores/userAuth')
const { saveGuestOrderAuth } = await load('utils/guestOrderAuth')

const order = { order_no: 'EXAMPLE', status: 'pending_payment', total_amount: '12.00', currency: 'CNY' }
const auth = { email: 'example@example.invalid', order_password: 'test-only' }
const channel = { id: 1, provider_type: 'epay', channel_type: 'alipay' }
const payQuery = { guest: '1', order_no: order.order_no }
const cashier = { channel_id: 1, interaction_mode: 'redirect', pay_url: 'https://example.invalid/pay' }
const reply = (data: unknown) => Response.json({ status_code: 0, data })
const product = { id: 1, purchase_type: 'guest', skus: [{ id: 3, is_active: true, price_amount: '12' }] }
const respondToOrder = (path: string) => reply(path.includes('/public/products/') ? product : order)

function mount(t: TestContext, setup: () => any, query = {}, respond: (path: string) => Response | Promise<Response> = respondToOrder) {
  const redirects: string[] = []
  const files: string[] = []
  const calls: string[] = []
  const storage = new Map<string, string>()
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  }
  const env = {
    localStorage,
    window: {
      localStorage, sessionStorage: localStorage, scrollTo() {}, setTimeout, clearTimeout, setInterval, clearInterval,
      location: { assign(url: string) { redirects.push(url) } },
    },
    document: { createElement: () => ({ download: '', click() { files.push(this.download) } }) },
    fetch: async (path: string, options: RequestInit) => {
      calls.push(options.method + ' ' + path)
      return respond(path)
    },
  }
  const restore: (() => void)[] = []
  for (const [key, value] of Object.entries(env)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    restore.push(() => {
      if (previous) Object.defineProperty(globalThis, key, previous)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { name: 'payment', path: '/pay', component: {} },
    { name: 'guest-order-detail', path: '/guest/orders/:order_no', component: {} },
  ] })
  const route = reactive({ ...router.currentRoute.value, name: 'payment', path: '/pay', fullPath: '/pay', query,
    params: { order_no: order.order_no } })
  t.mock.method(router, 'replace', async ({ query }: { query: LocationQuery }) => { route.query = query })
  t.mock.method(router, 'push', async (path: string) => { redirects.push(path) })
  saveGuestOrderAuth(auth)
  let page: any
  const app = createRenderer({
    createComment: () => ({}), createElement: () => ({}), createText: () => ({}),
    parentNode: () => null, nextSibling: () => null,
    insert() {}, remove() {}, patchProp() {}, setText() {}, setElementText() {},
  }).createApp({
    setup() {
      useAppStore().config = { currency: 'CNY', payment_channels: [channel], default_payment_channel_id: 1 }
      page = setup()
      return () => null
    },
  })
  app.use(createPinia()).use(i18n).use(createHead())
  app.provide(routerKey, router).provide(routeLocationKey, route)
  t.after(() => { app.unmount(); restore.forEach(undo => undo()) })
  app.mount({})
  return { page, files, redirects, calls }
}

const settle = async () => { await new Promise(resolve => setImmediate(resolve)); await nextTick() }

test('member reads retry transient HTTP errors once, never business errors or rejected input', async t => {
  let status = 503
  const { page, calls } = mount(t, useUserProfileStore, {}, () => {
    if (status === 200) return Response.json({ status_code: 400, msg: 'invalid' })
    if (status === 503) {
      status = 0
      return Response.json({}, { status: 503 })
    }
    return status ? Response.json({}, { status }) : reply([order])
  })
  t.mock.method(console, 'error', () => {})
  assert.equal(await page.loadRecentOrders(), true)
  assert.equal(calls.length, 2)
  assert.equal(page.recentOrders.length, 1)
  for (const error of [400, 403, 429, 200]) {
    status = error
    const before = calls.length
    assert.equal(await page.loadRecentOrders(), false)
    assert.equal(calls.length, before + 1)
    assert.ok(page.ordersError)
  }
})

test('late member responses cannot replace current results or clear the new loading state', async t => {
  const resolvers: Array<(value: Response) => void> = []
  const { page } = mount(t, () => ({ profile: useUserProfileStore(), auth: useUserAuthStore() }), {},
    () => new Promise<Response>(resolve => resolvers.push(resolve)))
  const { profile, auth } = page
  auth.user = { id: 1 }
  const oldProfile = profile.loadProfile()
  const oldOrders = profile.loadRecentOrders()
  auth.user = { id: 2 }
  const currentOrders = profile.loadRecentOrders()
  resolvers[0]!(reply({ id: 1 }))
  resolvers[1]!(reply([order]))
  assert.deepEqual(await Promise.all([oldProfile, oldOrders]), [false, false])
  assert.equal(auth.user.id, 2)
  assert.equal(profile.profile, null)
  assert.equal(profile.loadingOrders, true)
  assert.equal(profile.recentOrders.length, 0)
  resolvers[2]!(reply([{ ...order, order_no: 'SECOND' }]))
  assert.equal(await currentOrders, true)
  assert.equal(profile.recentOrders[0].order_no, 'SECOND')
  assert.equal(profile.loadingOrders, false)
})

for (const detail of [useGuestOrderDetail, useOrderDetail]) {
  test(detail.name + ' rejects business errors disguised as successful downloads and permits retry', async t => {
    let result = Response.json({ status_code: 404, msg: 'missing' })
    const { page, files } = mount(t, detail, {}, path => path.endsWith('/download') ? result : reply(order))
    await settle()
    const { toasts } = useToast()
    const before = toasts.value.length
    await page.handleDownloadFulfillment(order.order_no)
    assert.deepEqual(files, [])
    assert.equal(toasts.value.length, before + 1)
    assert.equal(toasts.value.at(-1).type, 'error')
    result = new Response('EXAMPLE-TEXT', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
    await page.handleDownloadFulfillment(order.order_no)
    assert.deepEqual(files, ['fulfillment-EXAMPLE.txt'])
  })
}

test('clearing guest details discards an unfinished download', async t => {
  const { page, files } = mount(t, useGuestOrderDetail, {}, path => path.endsWith('/download') ? new Response('EXAMPLE') : reply(order))
  await settle()
  const pending = page.handleDownloadFulfillment(order.order_no)
  page.clearAuth()
  await pending
  assert.deepEqual(files, [])
})

test('clearing guest lookup while loading never restores late results or errors', async t => {
  let started: () => void
  const pending = new Promise<void>(resolve => { started = resolve })
  let finish: (response: Response) => void
  const response = new Promise<Response>(resolve => { finish = resolve })
  const { page } = mount(t, useGuestOrders, {}, () => { started(); return response })
  await pending
  page.clearSaved()
  finish!(reply([order]))
  await settle()
  assert.equal(page.loading.value, false)
  assert.equal(page.hasSavedAuth.value, false)
  assert.deepEqual(page.orders.value, [])
  assert.equal(page.error.value, '')
})

test('an exact guest lookup never reduces subsequent list queries to one order per page', async t => {
  const { page, calls } = mount(t, useGuestOrders, {}, path => path.includes('order_no=')
    ? Response.json({ status_code: 0, data: [order], pagination: { page: 1, page_size: 1, total: 1, total_page: 1 } })
    : reply([order]))
  page.orderNo.value = order.order_no
  await page.handleSearch()
  page.orderNo.value = ''
  await page.handleSearch()
  assert.match(calls.at(-1)!, /page_size=20/)
})

test('a gateway return awaiting confirmation never reopens the cashier automatically', async t => {
  const query = { ...payQuery, epay_return: '1' }
  const { redirects, calls, page } = mount(t, usePayment, query, path => path.includes('/payments/latest')
    ? reply(cashier) : reply(order))
  await settle()
  assert.equal(page.showResultView.value, true)
  assert.deepEqual(redirects, [])
  assert.ok(calls.every(call => call.startsWith('GET ')))
  assert.equal(page.paymentGuideTip.value, i18n.global.t('unigift.ordersV3.safePayment'))
})

test('a payment already expired on arrival never opens or leaves a cached link', async t => {
  const { page, redirects } = mount(t, usePayment, payQuery, path => path.includes('/payments/latest')
    ? reply({ ...cashier, expires_at: '2020-01-01T00:00:00Z' }) : reply(order))
  await settle()
  assert.deepEqual(redirects, [])
  assert.equal(page.showResultView.value, false)
  assert.equal(page.cachedPayment.value, null)
})

test('an expired payment link does not freeze the order countdown when switching methods', async t => {
  let now = 1900000000000
  t.mock.method(Date, 'now', () => now)
  const expires_at = new Date(now + 60000).toISOString()
  const { page } = mount(t, usePayment, payQuery, path => path.includes('/payments/latest')
    ? reply({ ...cashier, expires_at: new Date(now + 10000).toISOString() }) : reply({ ...order, expires_at }))
  await settle()
  assert.equal(page.countdownText.value, '00:10')
  now += 61000
  page.handleChangePaymentMethod()
  await settle()
  assert.equal(page.orderExpired.value, true)
  assert.equal(page.canSubmitPayment.value, false)
  assert.equal(page.cachedPayment.value, null)
})

test('ordinary checkout opens a valid cashier once but cannot restore it after expiry', async t => {
  const expires_at = new Date(Date.now() + 60000).toISOString()
  const { page, redirects } = mount(t, usePayment, payQuery, path => path.includes('/payments/latest')
    ? reply({ ...cashier, expires_at }) : reply(order))
  await settle()
  assert.deepEqual(redirects, [cashier.pay_url])
  page.handleChangePaymentMethod()
  useAppStore().serverTimeOffset = 61000
  page.restoreCachedPayment()
  assert.equal(page.showResultView.value, false)
  assert.equal(page.cachedPayment.value, null)
})

test('the payment countdown cannot outlive the order deadline', async t => {
  t.mock.method(Date, 'now', () => 1900000000000)
  const expires_at = new Date(Date.now() + 60000).toISOString()
  const { page } = mount(t, usePayment, payQuery, path => path.includes('/payments/latest')
    ? reply({ ...cashier, expires_at: new Date(Date.now() + 600000).toISOString() }) : reply({ ...order, expires_at }))
  await settle()
  assert.equal(page.countdownText.value, '01:00')
})

test('an order paid before the debounced click runs cannot submit another payment', async t => {
  const { page, calls } = mount(t, usePayment, payQuery, path => path.includes('/payments/latest') ? reply(null) : reply(order))
  await settle()
  page.selectedChannelId.value = 1
  assert.equal(page.canSubmitPayment.value, true)
  const submit = page.handlePayment()
  page.order.value.status = 'paid'
  await submit
  assert.equal(page.canSubmitPayment.value, false)
  assert.ok(calls.every(call => call.startsWith('GET ')))
})

for (const setup of [useGuestOrderDetail, usePayment]) {
  test(setup.name + ' distinguishes an unavailable service from incorrect guest information', async t => {
    const { page } = mount(t, setup, payQuery, () => Response.json({ status_code: 500, msg: 'Service unavailable' }))
    await settle()
    assert.equal((page.authError || page.guestAuthError).value, 'Service unavailable')
  })
}

test('cart input does not silently truncate decimals and exponents to the first digits', async t => {
  const { page } = mount(t, () => {
    useCartStore().addItem({ productId: 1, skuId: 3, slug: 'item', priceAmount: '12' }, 3)
    return useCart()
  })
  await settle()
  const item = page.cartItems.value[0]
  for (const value of ['1.5', '2e2', '', '0']) {
    const target = { value }
    page.handleQtyChange(item, { target })
    assert.equal(target.value, '3')
    assert.equal(item.quantity, 3)
  }
  page.handleQtyChange(item, { target: { value: '12' } })
  assert.equal(item.quantity, 12)
})

test('a changed product updates purchase restrictions before guest checkout', async t => {
  const { page } = mount(t, () => {
    useCartStore().addItem({ productId: 1, skuId: 3, slug: 'item', priceAmount: '12', purchaseType: 'member', paymentChannelIds: [5] })
    return useCheckout({ confirmQuote: true })
  })
  await settle()
  assert.equal(page.cartItems.value[0].purchaseType, 'guest')
  assert.deepEqual(page.paymentChannels.value.map((row: typeof channel) => row.id), [1])
})

test('a removed SKU cannot inherit the price or stock of the only remaining option', async t => {
  const { page } = mount(t, () => {
    useCartStore().addItem({ productId: 1, skuId: 3, slug: 'item', priceAmount: '12.00',
      skuCode: 'SMALL', fulfillmentType: 'auto', skuAutoStockAvailable: 10 })
    return useCart()
  }, {}, () => reply({ id: 1, fulfillment_type: 'auto', skus: [
    { id: 4, sku_code: 'LARGE', is_active: true, price_amount: '40', auto_stock_available: 5 },
  ] }))
  await settle()
  const item = page.cartItems.value[0]
  assert.equal(item.priceAmount, '12.00')
  assert.equal(item.skuCode, 'SMALL')
  assert.equal(page.itemMaxQuantity(item), 0)
})

test('when storage fills up, guest checkout still reaches the order payment page once', async t => {
  const { page, calls, redirects } = mount(t, () => {
    useCartStore().addItem({ productId: 1, skuId: 3, slug: 'item', priceAmount: '12', purchaseType: 'guest' })
    localStorage.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }
    return useCheckout({ confirmQuote: true })
  })
  await settle()
  page.guestEmail.value = auth.email
  page.guestPassword.value = auth.order_password
  await nextTick()
  await page.handleSubmit()
  assert.equal(calls.filter(path => path.endsWith('/create-and-pay')).length, 1)
  assert.deepEqual(redirects, ['/pay?guest=1&order_no=EXAMPLE'])
  assert.equal(page.cartItems.value.length, 0)
})

test('guest checkout counts Unicode characters like the order service', async t => {
  const { page } = mount(t, () => {
    useCartStore().addItem({ productId: 1, skuId: 3, slug: 'item', priceAmount: '12', purchaseType: 'guest' })
    return useCheckout({ confirmQuote: true })
  })
  await settle()
  page.guestEmail.value = auth.email
  page.guestPassword.value = '🍏🍏🍏'
  assert.equal(page.canSubmit.value, false)
  page.guestPassword.value = '🍏🍏🍏🍏🍏🍏'
  assert.equal(page.canSubmit.value, true)
})
