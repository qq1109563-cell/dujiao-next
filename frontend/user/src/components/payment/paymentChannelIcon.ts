export type PaymentChannelIcon = 'alipay' | 'wechat' | 'usdt' | 'paypal' | 'stripe' | 'card' | 'generic'

type PaymentChannelLike = {
  channel_type?: unknown
  provider_type?: unknown
  name?: unknown
}

const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase()

/** Resolve a stable brand key from the fields exposed by payment channels. */
export const resolvePaymentChannelIcon = (channel?: PaymentChannelLike | null): PaymentChannelIcon => {
  const fields = [channel?.channel_type, channel?.provider_type, channel?.name].map(normalize)

  for (const value of fields) {
    if (/alipay|支付宝/.test(value)) return 'alipay'
    if (/wechat|wxpay|微信/.test(value)) return 'wechat'
    if (/usdt|trc20|erc20|crypto|epusdt|tokenpay|币/.test(value)) return 'usdt'
    if (/paypal|贝宝/.test(value)) return 'paypal'
    if (/stripe/.test(value)) return 'stripe'
    if (/card|visa|mastercard|bank|银行卡/.test(value)) return 'card'
  }

  return 'generic'
}
