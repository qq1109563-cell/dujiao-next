import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeInternalRedirect } from '../src/utils/navigation.ts'
import { safeHttpLink, safeLink } from '../src/utils/safeLink.ts'

test('post-auth redirects accept only a single-slash storefront path', () => {
  assert.equal(normalizeInternalRedirect('/checkout?step=2'), '/checkout?step=2')
  assert.equal(normalizeInternalRedirect('//evil.example'), '/me/orders')
  assert.equal(normalizeInternalRedirect('https://evil.example'), '/me/orders')
  assert.equal(normalizeInternalRedirect('/\\evil.example'), '/me/orders')
  assert.equal(normalizeInternalRedirect('/me/orders\u000aevil'), '/me/orders')
  assert.equal(normalizeInternalRedirect('https://evil.example', ''), '')
})

test('configured links reject executable schemes and unsafe external URLs', () => {
  assert.equal(safeLink('javascript:alert(1)'), '')
  assert.equal(safeLink('data:text/html,evil'), '')
  assert.equal(safeLink('//evil.example'), '')
  assert.equal(safeLink('/terms'), '/terms')
  assert.equal(safeHttpLink('javascript:alert(1)'), '')
  assert.equal(safeHttpLink('https://example.test/path'), 'https://example.test/path')
})
