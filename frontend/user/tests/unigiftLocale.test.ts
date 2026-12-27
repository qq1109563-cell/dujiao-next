import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const src = fileURLToPath(new URL('../src/', import.meta.url))
function flatten(obj: Record<string, unknown>, prefix = ''): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(obj)) {
    const name = prefix ? prefix + '.' + key : key
    if (value && typeof value === 'object') Object.assign(result, flatten(value as Record<string, unknown>, name))
    else if (typeof value === 'string') result[name] = value
  }
  return result
}
const locales = ['zh-CN','zh-TW','en-US'].map(lang => {
  const messages = JSON.parse(readFileSync(join(src, 'i18n/locales', lang + '.json'), 'utf-8'))
  return flatten(messages.unigift, 'unigift')
})

test('the three gift storefront languages have matching, nonempty messages and interpolation parameters', () => {
  const keys = Object.keys(locales[0]!).sort()
  const params = (value: string) => (value.match(/\{\w+\}/g) || []).sort()
  for (const language of locales) {
    assert.deepEqual(Object.keys(language).sort(), keys)
    for (const key of keys) {
      assert.ok(language[key]?.trim(), key)
      assert.deepEqual(params(language[key]!), params(locales[0]![key]!), key)
    }
  }
})

test('literal keys in gift storefront components exist in the translation bundle', () => {
  const root = join(src,'templates/unigift')
  for (const file of readdirSync(root,{recursive:true,encoding:'utf8'})) {
    if (!/\.(ts|vue)$/.test(file)) continue
    const source = readFileSync(join(root,file),'utf-8')
    for (const match of source.matchAll(/['"](unigift(?:[.][a-zA-Z\d]+)+)['"]/g)) {
      assert.ok(locales[0]![match[1]!], file + ': ' + match[1])
    }
  }
})
