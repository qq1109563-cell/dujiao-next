import test from 'node:test'
import assert from 'node:assert/strict'
import { readStorage, writeStorage, removeStorage } from '../src/utils/browserStorage.ts'

test('restricted storage does not interrupt a guest visit', t => {
    const initial = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    t.after(() => {
        if (initial) Object.defineProperty(globalThis, 'localStorage', initial)
        else Reflect.deleteProperty(globalThis, 'localStorage')
    })
    const denied = () => { throw new DOMException('Storage disabled', 'SecurityError') }
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: denied })
    assert.equal(readStorage('locale'), null)
    assert.equal(writeStorage('locale', 'zh-TW'), false)
    assert.doesNotThrow(() => removeStorage('locale'))

    const items = new Map<string, string>()
    const store = {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => { items.set(key, value) },
        removeItem: (key: string) => items.delete(key),
    }
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: store })
    assert.equal(writeStorage('locale', 'en-US'), true)
    store.setItem = denied
    assert.equal(writeStorage('locale', 'zh-CN'), false)
    assert.equal(readStorage('locale'), 'en-US')
    removeStorage('locale')
    assert.equal(readStorage('locale'), null)
})
