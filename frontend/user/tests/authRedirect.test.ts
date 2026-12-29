import assert from 'node:assert/strict'
import test from 'node:test'
import { normalizeAuthReturnPath } from '../src/utils/authRedirect.ts'

test('auth return paths stay inside the storefront', () => {
  assert.equal(normalizeAuthReturnPath('/orders/123?tab=history'), '/orders/123?tab=history')
  assert.equal(normalizeAuthReturnPath('https://evil.example/steal'), '/me/orders')
  assert.equal(normalizeAuthReturnPath('//evil.example/steal'), '/me/orders')
  assert.equal(normalizeAuthReturnPath('\\evil.example\steal'), '/me/orders')
  assert.equal(normalizeAuthReturnPath('/auth/login\\evil'), '/me/orders')
  assert.equal(normalizeAuthReturnPath('/%2f%2fevil.example/steal'), '/me/orders')
  assert.equal(normalizeAuthReturnPath('/orders/\u0000'), '/me/orders')
})

test('auth return paths support an explicit safe fallback', () => {
  assert.equal(normalizeAuthReturnPath(undefined, '/'), '/')
})
