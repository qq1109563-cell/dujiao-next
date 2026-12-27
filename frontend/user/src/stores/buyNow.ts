import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { CartItem } from './cart'

const selectionKey = 'unigift-buy-now'

// Persist only the public selection. The product page verifies current stock,
// price, limits and access before rebuilding the in-memory checkout item.
export function takeBuyNowSelection() {
    try {
        const raw = sessionStorage.getItem(selectionKey)
        if (!raw) return null
        sessionStorage.removeItem(selectionKey)
        const { slug, skuId, quantity } = JSON.parse(raw)
        if (typeof slug !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(slug)) return null
        if (!Number.isSafeInteger(skuId) || skuId <= 0 || !Number.isSafeInteger(quantity) || quantity <= 0) return null
        return { slug, skuId, quantity }
    } catch { return null }
}

function saveSelection(item?: CartItem) {
    try {
        sessionStorage.removeItem(selectionKey)
        if (!item) return
        const { slug, skuId, quantity } = item
        sessionStorage.setItem(selectionKey, JSON.stringify({ slug, skuId, quantity }))
    } catch { /* Private browsing can prohibit storage. Keep the live selection. */ }
}

export const useBuyNowStore = defineStore('buyNow', () => {
    const item = ref<CartItem | null>(null)

    const hasItem = computed(() => item.value !== null)

    const setItem = (newItem: CartItem, remember = false) => {
        item.value = { ...newItem }
        saveSelection(remember ? newItem : undefined)
    }

    const clear = () => {
        item.value = null
        saveSelection()
    }

    return {
        item,
        hasItem,
        setItem,
        clear,
    }
})
