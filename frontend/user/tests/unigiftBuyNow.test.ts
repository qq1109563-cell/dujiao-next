import test from 'node:test'
import assert from 'node:assert/strict'
import { createPinia } from 'pinia'
import { useBuyNowStore, takeBuyNowSelection } from '../src/stores/buyNow.ts'

const item = { productId: 3, skuId: 9, slug: 'apple-gift-card-us-200', quantity: 2, priceAmount: '1446.00', title: 'Apple Gift Card', manualFormSchema: { private: true } }

function setup() {
  const session = new Map<string, string>()
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    setItem: (key: string, value: string) => session.set(key, value),
    removeItem: (key: string) => session.delete(key),
    getItem: (key: string) => session.get(key),
  } })
  return { store: useBuyNowStore(createPinia()), session }
}

test('reload consumes only the selected public slug, SKU and quantity once', () => {
  const { store, session } = setup()
  store.setItem(item, true)
  assert.equal(session.size, 1)
  const expected = { slug: item.slug, skuId: 9, quantity: 2 }
  assert.deepEqual(JSON.parse([...session.values()][0]!), expected)
  assert.deepEqual(takeBuyNowSelection(), expected)
  assert.equal(takeBuyNowSelection(), null)
  assert.equal(session.size, 0)
})

test('completion and non-persistent purchases erase the prior selection', () => {
  const { store } = setup()
  store.setItem(item, true)
  store.clear()
  assert.equal(store.item, null)
  assert.equal(takeBuyNowSelection(), null)
  store.setItem(item, true)
  store.setItem(item)
  assert.equal(takeBuyNowSelection(), null)
})

test('invalid selections and unavailable storage cannot start a checkout', () => {
  const { store, session } = setup()
  for (const changes of [{ quantity: -1 }, { quantity: 1.8 }, { skuId: 0 }, { slug: '../other' }]) {
    store.setItem({ ...item, ...changes }, true)
    assert.equal(takeBuyNowSelection(), null)
    assert.equal(session.size, 0)
  }
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, get() { throw new Error('disabled') } })
  store.setItem(item, true)
  assert.equal(store.item?.quantity, 2)
  assert.equal(takeBuyNowSelection(), null)
  store.clear()
  assert.equal(store.item, null)
})
