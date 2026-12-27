import { amountToCents, centsToAmount } from './money.ts'

export interface CheckoutQuote {
  expected_currency: string
  expected_total_amount: string
}

// The expected amount protects the customer's confirmation. The server still
// computes the actual payable price from the current catalog and discounts.
export function checkoutQuote(amount: unknown, currency: unknown): CheckoutQuote | null {
  if (typeof currency !== 'string' || !/^[A-Za-z]{3}$/.test(currency.trim())) return null
  if (typeof amount !== 'number' && typeof amount !== 'string') return null
  if (!/^[0-9]+(?:[.][0-9]{1,2})?$/.test(String(amount).trim())) return null
  const cents = amountToCents(amount)
  if (cents === null || cents < 0) return null
  return { expected_currency: currency.trim().toUpperCase(), expected_total_amount: centsToAmount(cents) }
}

export function sameCheckoutQuote(shown: CheckoutQuote | null, latest: CheckoutQuote | null) {
  return !!shown && !!latest && shown.expected_currency === latest.expected_currency &&
    shown.expected_total_amount === latest.expected_total_amount
}
