import { onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { toast } from './useToast'

export function useFulfillmentDownload(
  order: Ref<{ order_no?: string } | null>,
  download: (orderNo: string) => Promise<{ data: Blob }>,
) {
  const { t } = useI18n()
  const fulfillmentDownloading = ref(false)
  let generation = 0
  function invalidate() {
    generation++
    fulfillmentDownloading.value = false
  }
  // A status refresh can replace the receipt object while the same order is open.
  watch(() => order.value?.order_no, invalidate, { flush: 'sync' })
  onBeforeUnmount(invalidate)

  const handleDownloadFulfillment = async (orderNo: string) => {
    if (!order.value || !orderNo || fulfillmentDownloading.value) return
    const request = generation
    fulfillmentDownloading.value = true
    try {
      const { data } = await download(orderNo)
      if (request !== generation) return
      // Business errors can also have HTTP 200, but only a text payload is a delivery.
      if (!data.size || data.type.split(';')[0]?.trim().toLowerCase() !== 'text/plain') {
        toast.error(t('orderDetail.fulfillmentDownloadFailed'))
        return
      }
      const url = URL.createObjectURL(data)
      try {
        const a = document.createElement('a')
        a.href = url
        a.download = 'fulfillment-' + orderNo + '.txt'
        a.click()
      } finally {
        URL.revokeObjectURL(url)
      }
    } catch {
      if (request === generation) toast.error(t('orderDetail.fulfillmentDownloadFailed'))
    } finally {
      if (request === generation) fulfillmentDownloading.value = false
    }
  }

  return { fulfillmentDownloading, handleDownloadFulfillment }
}
