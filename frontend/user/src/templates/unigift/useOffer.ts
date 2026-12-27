import { useLocalized, useProductLabels } from '../../composables/useProduct'
import { formatSale, offerState, type Product } from './catalog'

export function useOffer() {
  const { siteCurrency, getLocalizedText } = useLocalized()
  const { getCardExclusivePrice, hasPromotionPrice, getPromotionPriceAmount } = useProductLabels()
  const pending = (item: Product) => offerState(item, siteCurrency.value) === 'pending'
  const isSoldOut = (item: Product) => offerState(item, siteCurrency.value) === 'out'
  function price(item: Product) {
    if (pending(item)) return ''
    const amount = getCardExclusivePrice(item) ?? (hasPromotionPrice(item) ? getPromotionPriceAmount(item) : item.price_amount)
    return formatSale(amount, siteCurrency.value)
  }
  const status = (item: Product) => pending(item) ? 'unigift.soon' : isSoldOut(item) ? 'unigift.later' : 'unigift.available'
  return { pending, status, price, isSoldOut, siteCurrency, getLocalizedText }
}
