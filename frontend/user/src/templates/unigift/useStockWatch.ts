import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import { defineStore } from 'pinia'
import { useUserAuthStore } from '../../stores/userAuth'
import { useAppStore } from '../../stores/app'
import { createFamilyLoader, type Product } from './catalog'
import { findRestocked, readWatches, refreshWatched, WATCH_INTERVAL, WATCH_STORAGE } from './watchlist'

// No contact details, push subscription or background service. Store the selected
// public slugs locally, check the public catalog only while the shop is visible.
export const useStockWatch = defineStore('unigift-watch', () => {
  const app = useAppStore()
  const auth = useUserAuthStore()
  const family = createFamilyLoader()
  watch([() => app.locale, () => auth.user?.id, () => auth.isAuthenticated], family.invalidate, { flush: 'sync' })
  const watched = ref<string[]>([])
  const sessionOnly = ref(false)
  const latest = shallowRef<Product[]>([])
  const status = ref<'idle' | 'checking' | 'ready' | 'failed' | 'offline'>('idle')
  const retries = ref(0)
  function retry() {
    if (status.value === 'failed') retries.value++
  }
  const arrivals = computed(() => findRestocked(latest.value, watched.value, app.config?.currency || 'CNY'))
  function restore() {
    try {
      watched.value = readWatches(localStorage.getItem(WATCH_STORAGE))
      sessionOnly.value = false
    }
    catch { sessionOnly.value = true }
  }
  function toggle(slug: string) {
    watched.value = watched.value.includes(slug) ? watched.value.filter(key => key !== slug) : [...watched.value, slug]
    try {
      if (watched.value.length) localStorage.setItem(WATCH_STORAGE, JSON.stringify(watched.value))
      else localStorage.removeItem(WATCH_STORAGE)
      sessionOnly.value = false
    } catch { sessionOnly.value = true }
  }
  return { loadFamily: family.fetch, invalidateFamily: family.invalidate, watched, sessionOnly, arrivals, latest, status, retries, retry, restore, toggle }
})

export function useWatchedCatalog(items: Ref<Product[]>) {
  const store = useStockWatch()
  watch(() => store.latest, latest => {
    if (latest.length) items.value = refreshWatched(items.value, latest, store.watched)
  })
  return store
}

export function useStockChecks(loadCatalog?: () => Promise<Product[]>) {
  const store = useStockWatch()
  const visible = ref(false)
  const online = ref(true)
  function visibility() {
    visible.value = !document.hidden
    online.value = navigator.onLine
  }
  function sync(event: StorageEvent) { if (!event.key || event.key === WATCH_STORAGE) store.restore() }
  onMounted(() => {
    store.restore()
    visibility()
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('online', visibility)
    window.addEventListener('offline', visibility)
    window.addEventListener('storage', sync)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', visibility)
    window.removeEventListener('online', visibility)
    window.removeEventListener('offline', visibility)
    window.removeEventListener('storage', sync)
  })
  watch([visible, online, () => store.watched.join('|'), () => store.retries], ([isVisible, isOnline, watchKey], _, cleanup) => {
    const subscribed = Boolean(watchKey)
    store.latest = []
    store.status = subscribed && !isOnline ? 'offline' : 'idle'
    if (!isVisible || !isOnline || !subscribed) return
    let disposed = false
    let timer: number | undefined
    cleanup(() => { disposed = true; window.clearTimeout(timer); store.invalidateFamily() })
    async function check() {
      store.status = 'checking'
      try {
        const items = await (loadCatalog ?? store.loadFamily)()
        if (disposed) return
        store.latest = items
        store.status = 'ready'
      } catch {
        if (disposed) return
        store.latest = []
        store.status = 'failed'
      } finally {
        if (!disposed) timer = window.setTimeout(check, WATCH_INTERVAL)
      }
    }
    void check()
  })
  return store
}
