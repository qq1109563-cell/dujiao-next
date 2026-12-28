import test from 'node:test'
import assert from 'node:assert/strict'
import { copyText } from '../src/utils/clipboard.ts'

test('legacy clipboard reports refusal and cleans up the temporary field and focus', async t => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'document', prior)
    else Reflect.deleteProperty(globalThis, 'document')
    if (previousNavigator) Object.defineProperty(globalThis, 'navigator', previousNavigator)
    else Reflect.deleteProperty(globalThis, 'navigator')
  })
  const textarea = { style: {}, value: '', focus() {}, select() {} }
  let added = false
  let restored = 0
  let accepted = false
  const doc = {
    activeElement: { focus() { restored++ } },
    createElement: () => textarea,
    body: {
      appendChild() { added = true },
      removeChild() { added = false },
    },
    execCommand(operation: string) {
      assert.equal(operation, 'copy')
      assert.equal(textarea.value, 'example')
      return accepted
    },
  }
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} })
  Object.defineProperty(globalThis, 'document', { configurable: true, value: doc })
  await assert.rejects(copyText('example'))
  assert.equal(added, false)
  assert.equal(textarea.value, '')
  accepted = true
  await copyText('example')
  assert.equal(added, false)
  assert.equal(textarea.value, '')
  textarea.select = () => { throw new Error('selection unavailable') }
  await assert.rejects(copyText('example'), /selection unavailable/)
  assert.equal(added, false)
  assert.equal(textarea.value, '')
  assert.equal(restored, 3)
})
