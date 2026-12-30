import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { resolvePaymentChannelIcon } from '../src/components/payment/paymentChannelIcon.ts'

const selector = readFileSync(join(import.meta.dirname, '..', 'src', 'components', 'payment', 'PaymentChannelSelector.vue'), 'utf8')

test('payment channel icon resolver checks channel fields in order and covers supported brands', () => {
  const cases = [
    [{ channel_type: 'alipay' }, 'alipay'],
    [{ channel_type: 'wxpay' }, 'wechat'],
    [{ provider_type: '微信支付' }, 'wechat'],
    [{ name: 'USDT TRC20' }, 'usdt'],
    [{ provider_type: 'epusdt' }, 'usdt'],
    [{ name: '贝宝' }, 'paypal'],
    [{ provider_type: 'stripe' }, 'stripe'],
    [{ name: 'Visa 银行卡' }, 'card'],
    [{ name: '其他渠道' }, 'generic'],
  ] as const

  for (const [channel, expected] of cases) assert.equal(resolvePaymentChannelIcon(channel), expected)
  assert.equal(resolvePaymentChannelIcon({ channel_type: 'card', provider_type: 'alipay', name: '支付宝' }), 'card')
  assert.equal(resolvePaymentChannelIcon({ channel_type: 'unknown', provider_type: 'unknown', name: '微信' }), 'wechat')
})

test('selector keeps uploaded icons first and records image failures by channel and icon', () => {
  assert.match(selector, /channel\.icon && !hasIconFailed\(channel\)/)
  assert.match(selector, /:src="getImageUrl\(channel\.icon\)"/)
  assert.match(selector, /@error="markIconFailed\(channel\)"/)
  assert.match(selector, /reactive\(new Set<string>\(\)\)/)
  assert.match(selector, /String\(channel\?\.id \?\? ''\) \+ ':' \+ String\(channel\?\.icon \?\? ''\)/)
  assert.match(selector, /<svg v-if="resolvePaymentChannelIcon\(channel\) === 'alipay'"/)
  assert.match(selector, /<svg v-else viewBox="0 0 24 24"/)
  assert.match(selector, /aria-hidden="true" focusable="false"/)
})

test('ink cards use the compact two-column layout and expose selected and disabled states', () => {
  assert.match(selector, /grid grid-cols-1 md:grid-cols-2 gap-4/)
  assert.match(selector, /min-h-\[64px\] p-3\.5 rounded-2xl border-2 flex flex-col justify-center/)
  assert.match(selector, /selected \? 'border-foreground bg-card'/)
  assert.match(selector, /<Check v-if="props\.ink && props\.modelValue === channel\.id && !isDisabled\(channel\)"/)
  assert.match(selector, /:disabled="isDisabled\(channel\)"/)
  assert.match(selector, /disabled:opacity-60/)
  assert.match(selector, /break-words/)
  assert.match(selector, /grid gap-0\.5 text-xs/)
})

test('non-ink mode retains the default card treatment and selection badge', () => {
  assert.match(selector, /return \['p-4 border rounded-xl', selected \? 'border-primary\/45 bg-primary\/10'/)
  assert.match(selector, /<Badge v-else-if="props\.modelValue === channel\.id && !isDisabled\(channel\)"/)
  assert.match(selector, /emit\('update:modelValue', id\)/)
  assert.match(selector, /if \(!channel \|\| isDisabled\(channel\)\) return/)
})
