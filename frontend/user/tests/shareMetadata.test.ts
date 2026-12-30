import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { shareArt } from '../src/templates/unigift/cardActions.ts'
import { publicBase, publicImage, productCanonical, socialImageTags, productOffer } from '../src/utils/shareMetadata.ts'

const store = 'https://store.example/shop'

test('public URLs exclude query strings, fragments and credentials', () => {
  assert.equal(publicBase(store + '/?source=private#receipt', ''), store)
  assert.equal(publicBase('https://user@invalid.example', store), store)
  assert.equal(productCanonical(store, 'gift 卡?#'), store + '/products/gift%20%E5%8D%A1%3F%23')
  for (const slug of ['', '.', '..', 'a/b', 'a\\b']) assert.equal(productCanonical(store, slug), '')
  assert.equal(publicImage('https://cdn.example/a b.jpg?key=private#hash', store), 'https://cdn.example/a%20b.jpg')
  assert.equal(publicImage('/uploads/a b.png?private', store, 'https://cdn.example/'), 'https://cdn.example/uploads/a%20b.png')
  assert.equal(publicImage('/mxs/store.png', store, 'https://cdn.example/'), store + '/mxs/store.png')
  for (const invalid of ['//other.example/image', 'data:demo', 'https://user@other.example/', 'javascript:void(0)', 'http://', 'a\\b', '', '?key=1']) {
    assert.equal(publicImage(invalid, store), '')
  }
})

test('no image means a summary without orphaned image tags', () => {
  assert.deepEqual(socialImageTags('', 'Gift card'), [{ name: 'twitter:card', content: 'summary' }])
  const tags = socialImageTags(store + '/mxs/us-50.png', 'US$50 gift card')
  assert.ok(tags.some(tag => tag.property === 'og:image:alt' && tag.content === 'US$50 gift card'))
  assert.ok(tags.some(tag => tag.name === 'twitter:image:alt' && tag.content === 'US$50 gift card'))
  assert.ok(tags.some(tag => tag.name === 'twitter:card' && tag.content === 'summary_large_image'))
})

test('JSON-LD omits hidden and unknown prices and respects availability', () => {
  assert.deepEqual(productOffer('14.00', 'USD', false, false), {
    '@type': 'Offer', price: '14.00', priceCurrency: 'USD', availability: 'https://schema.org/OutOfStock',
  })
  assert.equal(productOffer('50', 'CNY', true, true), undefined)
  assert.equal(productOffer('0', 'USD', false, true)?.availability, 'https://schema.org/InStock')
  for (const price of [undefined, null, '', 'NaN', '-1']) assert.equal(productOffer(price, 'USD', false, true), undefined)
})

function pngSize(src: string) {
  const png = readFileSync(new URL('../public' + src, import.meta.url))
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  return png.readUInt32BE(16) + 'x' + png.readUInt32BE(20)
}

test('the web app manifest and all six built-in sharing URLs resolve to correctly sized PNGs', () => {
  const app = JSON.parse(readFileSync(new URL('../public/mxs/store.webmanifest', import.meta.url), 'utf8'))
  assert.equal(app.name, 'MXS Store')
  assert.equal(app.start_url, '/')
  assert.equal(app.scope, '/')
  const sizes = app.icons.map((icon: { src: string; sizes: string; type: string }) => {
    assert.equal(icon.type, 'image/png')
    assert.equal(pngSize(icon.src), icon.sizes)
    return icon.sizes
  })
  assert.ok(sizes.includes('192x192') && sizes.includes('512x512'))
  assert.equal(pngSize('/mxs/touch.png'), '180x180')
  const covers = ['', '5', '10', '20', '50', '100', '200', '500', '1000'].map(n => shareArt('MXS Store', n && 'apple-gift-card-us-' + n, ''))
  assert.equal(new Set(covers).size, 9)
  for (const path of covers) assert.equal(pngSize(path), '1200x630')
})
