import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..', 'src', 'templates', 'unigift')
const read = (file: string) => readFileSync(join(root, file), 'utf8')

test('unigift mobile controls retain accessible touch targets', () => {
  const watch = read('components/StockWatch.vue')
  const home = read('styles/home.css')
  const member = read('styles/member.css')
  const layout = read('styles/layout.css')

  assert.match(watch, /.ug-watch button \{ min-height: 44px;/)
  assert.doesNotMatch(watch, /min-height: 28px/)
  assert.match(home, /.ug-collections a \{[^}]*min-height: 44px;/)
  assert.match(member, /.um-segment button \{[^}]*min-height: 44px;/)
  assert.match(layout, /.ug-tools \.ug-icon \{ width: 44px; \}/)
})

test('unigift short-screen overlays remain reachable with keyboard and scrolling', () => {
  const deck = read('components/CardDeck.vue')
  const layout = read('styles/layout.css')
  const detail = read('styles/detail.css')
  const product = read('ProductDetail.vue')

  assert.match(deck, /role="group" tabindex="0"/)
  assert.match(layout, /.ug-dialog \{[^}]*overflow-y: auto;/)
  assert.match(detail, /:has\(input:focus, textarea:focus, select:focus\) \.ug-detail__actions \{ visibility: hidden;/)
  assert.match(product, /:aria-expanded="regionOpen"/)
  assert.match(product, /@toggle="syncRegionOpen"/)
})
