import assert from 'node:assert/strict'
import test from 'node:test'
import { createFamilyLoader } from '../src/templates/unigift/catalog.ts'

type Product = Record<string, any> & { slug: string }
type ProductList = { data: { data: Product[] } }


function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(res => {
    resolve = res
  })
  return { promise, resolve }
}

function response(slug = 'apple-gift-card-us-50'): ProductList {
  return { data: { data: [{ slug }] } }
}

test('concurrent identical loads share only their in-flight request', async () => {
  const first = deferred<ProductList>()
  let calls = 0
  const load = () => {
    calls++
    return first.promise
  }

  const family = createFamilyLoader(load)
  const one = family.fetch()
  const two = family.fetch()
  assert.strictEqual(one, two)
  assert.equal(calls, 1)

  first.resolve(response())
  await Promise.all([one, two])
  await family.fetch()
  assert.equal(calls, 2, 'a completed response must not be cached')
})

test('failure is removed so a retry starts a fresh request', async () => {
  let calls = 0
  const load = () => {
    calls++
    return calls === 1 ? Promise.reject(new Error('temporary')) : Promise.resolve(response())
  }

  const family = createFamilyLoader(load)
  await assert.rejects(family.fetch(), /temporary/)
  await family.fetch()
  assert.equal(calls, 2)
})

test('language and account changes never reuse another context in flight', async () => {
  const pending = [deferred<ProductList>(), deferred<ProductList>(), deferred<ProductList>()]
  let calls = 0
  const load = () => pending[calls++]!.promise

  const family = createFamilyLoader(load)
  const accountA = family.fetch()
  family.invalidate()
  const languageChanged = family.fetch()
  family.invalidate()
  const accountChanged = family.fetch()
  assert.equal(calls, 3)

  pending[0]!.resolve(response('apple-gift-card-us-50'))
  await accountA
  assert.strictEqual(family.fetch(), accountChanged, 'stale completion does not discard the current request')
  pending[1]!.resolve(response('apple-gift-card-us-100'))
  pending[2]!.resolve(response('apple-gift-card-us-200'))
  assert.deepEqual((await accountA).map(item => item.slug), ['apple-gift-card-us-50'])
  assert.deepEqual((await languageChanged).map(item => item.slug), ['apple-gift-card-us-100'])
  assert.deepEqual((await accountChanged).map(item => item.slug), ['apple-gift-card-us-200'])
})
