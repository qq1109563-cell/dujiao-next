import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { guestOrderAPI } from '../api'
import { orderStatusVariant, orderStatusLabel } from '../utils/status'
import { debounceAsync } from '../utils/debounce'
import { amountToCents } from '../utils/money'
import { clearGuestOrderAuth, loadGuestOrderAuth, saveGuestOrderAuth } from '../utils/guestOrderAuth'

/**
 * 游客订单查询/列表逻辑（classic + vault 共用）。
 */
export function useGuestOrders() {
  const { t } = useI18n()

  const savedAuth = ref<{ email: string; order_password: string }>({ email: '', order_password: '' })
  const email = ref('')
  const orderPassword = ref('')
  const orderNo = ref('')
  const loading = ref(false)
  const error = ref('')
  const orders = ref<any[]>([])
  const listPageSize = 20
  let requestId = 0
  const lastRequestedPage = ref(1)
  const failedPage = ref<number | null>(null)
  const pagination = ref({
    page: 1,
    page_size: listPageSize,
    total: 0,
    total_page: 1,
  })

  type GuestOrderQuery = {
    email: string
    orderPassword: string
    orderNo: string
  }

  const currentQuery = (): GuestOrderQuery => ({
    email: email.value,
    orderPassword: orderPassword.value,
    orderNo: orderNo.value,
  })

  const resetPagination = () => {
    pagination.value = {
      page: 1,
      page_size: listPageSize,
      total: 0,
      total_page: 1,
    }
  }

  const loadSavedAuth = () => {
    savedAuth.value = loadGuestOrderAuth()
    email.value = savedAuth.value.email
    orderPassword.value = savedAuth.value.order_password
  }

  const hasSavedAuth = computed(() => Boolean(savedAuth.value.email || savedAuth.value.order_password))

  const persistAuth = () => {
    const payload = {
      email: email.value,
      order_password: orderPassword.value,
    }
    saveGuestOrderAuth(payload)
    savedAuth.value = payload
  }

  const clearSaved = () => {
    requestId++
    debouncedLoadOrders.cancel()
    loading.value = false
    clearGuestOrderAuth()
    savedAuth.value = { email: '', order_password: '' }
    email.value = ''
    orderPassword.value = ''
    orderNo.value = ''
    orders.value = []
    lastRequestedPage.value = 1
    failedPage.value = null
    resetPagination()
    error.value = ''
  }

  const handleSearch = async () => {
    error.value = ''
    if (!email.value || !orderPassword.value) {
      error.value = t('guestOrders.errors.missing')
      return
    }
    persistAuth()
    orders.value = []
    lastRequestedPage.value = 1
    failedPage.value = null
    resetPagination()
    await queueLoadOrders(1)
  }

  const loadOrders = async (page: number, query: GuestOrderQuery) => {
    const current = ++requestId
    loading.value = true
    error.value = ''
    try {
      const response = await guestOrderAPI.list({
        email: query.email,
        order_password: query.orderPassword,
        order_no: query.orderNo || undefined,
        page,
        // The exact-number endpoint always responds with a one-item page.
        page_size: listPageSize,
      })
      if (current !== requestId) return
      orders.value = response.data.data || []
      pagination.value = response.data.pagination || pagination.value
      failedPage.value = null
      if (query.orderNo && orders.value.length === 0) {
        error.value = t('guestOrders.errors.notFound')
      }
    } catch (err: any) {
      if (current !== requestId) return
      failedPage.value = page
      error.value = err.message || t('guestOrders.errors.searchFailed')
    } finally {
      if (current === requestId) loading.value = false
    }
  }

  const debouncedLoadOrders = debounceAsync(loadOrders, 300)

  const queueLoadOrders = (page: number) => {
    // Invalidate an in-flight response as soon as a new lookup is queued. This
    // keeps a slower previous search from replacing the current exact search.
    requestId++
    loading.value = true
    lastRequestedPage.value = page
    return debouncedLoadOrders(page, currentQuery())
  }

  const retryLoadOrders = () => {
    if (!email.value || !orderPassword.value) return Promise.resolve(undefined)
    error.value = ''
    failedPage.value = null
    return queueLoadOrders(lastRequestedPage.value)
  }

  const emptyMessage = computed(() => {
    if (orderNo.value) {
      return t('guestOrders.emptyOrderNo')
    }
    return t('guestOrders.empty')
  })

  const changePage = (page: number) => {
    if (page < 1 || page > pagination.value.total_page) return
    error.value = ''
    failedPage.value = null
    return queueLoadOrders(page)
  }

  const statusLabel = (status: string) => orderStatusLabel(t, status)
  const statusVariant = (status: string) => orderStatusVariant(status)

  // vault 模板：BadgeTone → vault pill 类名（classic 不使用）
  const statusPillClass = (status?: string) => {
    const map: Record<string, string> = {
      success: 'pill-done',
      warning: 'pill-low',
      danger: 'pill-sale',
      info: 'pill-stock',
      accent: 'pill-sale',
      neutral: 'pill-out',
    }
    return map[orderStatusVariant(status)] || 'pill-out'
  }

  const formatMoney = (amount?: string, currency?: string) => {
    if (amount === null || amount === undefined || amount === '') return '-'
    if (currency === null || currency === undefined || currency === '') {
      return String(amount)
    }
    return `${amount} ${currency}`
  }

  const formatDiscountMoney = (amount?: string, currency?: string) => {
    return hasDiscountAmount(amount) ? `-${formatMoney(amount, currency)}` : formatMoney(amount, currency)
  }

  const hasDiscountAmount = (amount?: string) => {
    if (amount === null || amount === undefined || amount === '') return false
    const valueCents = amountToCents(amount)
    return valueCents !== null && valueCents > 0
  }

  const hasDiscount = (order: any) => {
    if (!order) return false
    return hasDiscountAmount(order.discount_amount) || hasDiscountAmount(order.promotion_discount_amount)
  }

  const formatDate = (raw?: string) => {
    if (!raw) return ''
    const date = new Date(raw)
    if (Number.isNaN(date.getTime())) return raw
    return date.toLocaleString()
  }

  onMounted(() => {
    loadSavedAuth()
    if (hasSavedAuth.value) {
      queueLoadOrders(1)
    }
  })

  onUnmounted(() => {
    requestId++
    debouncedLoadOrders.cancel()
  })

  return {
    savedAuth,
    email,
    orderPassword,
    orderNo,
    loading,
    error,
    orders,
    pagination,
    hasSavedAuth,
    clearSaved,
    handleSearch,
    retryLoadOrders,
    failedPage,
    emptyMessage,
    changePage,
    statusLabel,
    statusVariant,
    statusPillClass,
    formatMoney,
    formatDiscountMoney,
    hasDiscountAmount,
    hasDiscount,
    formatDate,
  }
}
