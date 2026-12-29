import test from 'node:test'
import assert from 'node:assert/strict'
import { retryAsync } from '../src/utils/retry.ts'

test('permanent and stale reads stop without scheduling more attempts', async () => {
  let calls = 0
  const original = new Error('request rejected')
  await assert.rejects(retryAsync(async () => {
    calls++
    throw original
  }, { shouldRetry: () => false }), (error: unknown) => error === original)
  assert.equal(calls, 1)
})

test('retryAsync retries a failed request once before succeeding', async () => {
  let attempts = 0
  const value = await retryAsync(async () => {
    attempts += 1
    if (attempts === 1) throw new Error('temporary')
    return 'ok'
  })
  assert.equal(value, 'ok')
  assert.equal(attempts, 2)
})

test('retryAsync preserves the final error after the retry budget', async () => {
  let attempts = 0
  await assert.rejects(
    retryAsync(async () => {
      attempts += 1
      throw new Error('offline')
    }),
    /offline/
  )
  assert.equal(attempts, 2)
})
