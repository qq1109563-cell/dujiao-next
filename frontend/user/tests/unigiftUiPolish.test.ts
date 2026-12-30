import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..', 'src', 'templates', 'unigift')
const read = (file: string) => readFileSync(join(root, file), 'utf8')

test('unigift dock is hidden on every order and payment detail route', () => {
  const layout = read('layout/UnigiftLayout.vue')
  const start = layout.indexOf('const hideDock = computed')
  const end = layout.indexOf('const logoError', start)
  assert.notEqual(start, -1, 'hideDock computed state should exist')
  assert.notEqual(end, -1, 'hideDock declaration should be bounded')

  const hideDock = layout.slice(start, end)
  for (const routeName of [
    'order-detail',
    'guest-order-detail',
    'recharge-order-detail',
    'product-detail',
    'cart',
    'checkout',
    'payment',
  ]) {
    assert.match(hideDock, new RegExp(`[\"']${routeName}[\"']`), `hideDock should include ${routeName}`)
  }
})

test('unigift checkout captcha exposes a labelled provider-specific region', () => {
  const checkout = read('Checkout.vue')
  for (const className of [
    'uo-captcha__label',
    'uo-captcha__image',
    'uo-captcha__turnstile',
    'uo-captcha--image',
    'uo-captcha--turnstile',
  ]) {
    assert.match(checkout, new RegExp(`\\b${className}\\b`), `Checkout should include ${className}`)
  }
})

test('unigift payment renders one conditional polling hint and styled payment code hooks', () => {
  const payment = read('Payment.vue')
  const pollingHints = [...payment.matchAll(/payment\.pollingHint/g)]
  assert.ok(pollingHints.length >= 1 && pollingHints.length <= 2, 'payment.pollingHint should have at most one hint per mutually exclusive view')
  const hintContexts = pollingHints.map(({ index = 0 }) => payment.slice(Math.max(0, index - 220), index + 80))
  for (const context of hintContexts) assert.match(context, /v-if="[^"]*pollingActive/)
  if (pollingHints.length === 2) {
    assert.ok(hintContexts.some(context => /showResultView/.test(context)), 'result view hint should be conditional')
    assert.ok(hintContexts.some(context => /!showResultView/.test(context)), 'non-result view hint should be conditional')
  }
  assert.match(payment, /uo-polling__dot/)
  assert.match(payment, /uo-countdown--urgent/)

  const paymentCode = read('components/OrderPaymentCode.vue')
  assert.match(paymentCode, /uo-qr-frame/)
})

test('unigift product stock filter hides the empty unpaged state but stays closable in stock mode', () => {
  const products = read('Products.vue')
  const showStockFilter = products.match(/const showStockFilter\s*=\s*computed\(\(\)\s*=>[\s\S]*?\nconst input/)
  assert.ok(showStockFilter, 'Products should define showStockFilter')
  assert.match(showStockFilter[0], /inStock\.value\s*\|\|/)
  assert.match(showStockFilter[0], /paged\.value/)
  assert.match(showStockFilter[0], /visible\.value\.length/)

  const stockButton = products.match(/<button\b(?=[^>]*class="ug-stock-filter")[^>]*>/)?.[0]
  assert.ok(stockButton, 'Products should keep the stock filter button')
  assert.match(stockButton, /v-if="[^"]*\bshowStockFilter\b/)
  assert.match(stockButton, /:aria-pressed="inStock"/)
})

test('unigift order styles cover captcha, polling, countdown, QR, batch and motion states', () => {
  const orders = read('styles/orders.css')
  for (const className of [
    'uo-captcha--image',
    'uo-polling__dot',
    'uo-countdown--urgent',
    'uo-qr-frame',
    'uo-batch-done',
  ]) {
    assert.match(orders, new RegExp(`\\.${className}\\b`), `orders.css should define .${className}`)
  }
  assert.match(orders, /prefers-reduced-motion/)
})

test('unigift detail and base styles preserve mobile spacing, contrast and focus consistency', () => {
  const detail = read('styles/detail.css')
  const detailSelector = '.ug-route-product-detail .ug-detail'
  const detailIndex = detail.indexOf(detailSelector)
  assert.notEqual(detailIndex, -1, 'detail.css should include the mobile product detail selector')
  assert.match(detail.slice(Math.max(0, detailIndex - 180), detailIndex), /@media/)
  const detailBlock = detail.slice(detailIndex, detail.indexOf('}', detailIndex))
  assert.match(detailBlock, /padding-bottom\s*:/)

  const cartIndex = detail.indexOf('.ug-detail__cart')
  assert.notEqual(cartIndex, -1, 'detail.css should style the mobile cart control')
  const cartBlock = detail.slice(cartIndex, detail.indexOf('}', cartIndex))
  assert.match(cartBlock, /color\s*:/)
  assert.match(cartBlock, /background\s*:/)

  const base = read('styles/base.css')
  assert.match(base, /--ug-border-input\s*:/)
  const focusRules = [...base.matchAll(/[^{}]*:focus-visible[^{}]*\{[^}]*\}/g)].map(match => match[0])
  assert.ok(focusRules.length, 'base.css should define a shared focus-visible rule')
  for (const rule of focusRules) assert.match(rule, /outline\s*:\s*2px solid/)
})

test('unigift stock watch gives an unsubscribed control a title hint', () => {
  const stockWatch = read('components/StockWatch.vue')
  const button = stockWatch.match(/<button\b[^>]*>/)?.[0]
  assert.ok(button, 'StockWatch should render a button')
  assert.match(button, /:title="[^"]*"/)
  assert.match(button, /(?:!saved|!watching|saved\s*\?|watching\s*\?)/)
})
