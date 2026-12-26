import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const own = new URL('../src/', import.meta.url)
const portal = new URL('../../portal-virgente/src/', import.meta.url)
const skip = !existsSync(portal) && 'a pasta portal-virgente não está ao lado desta'

test('src: every copied file is still equal to the one in the portal', { skip }, () => {
  const files = readdirSync(own, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.ts'))
  const changed = files.filter((name) => {
    const original = new URL(name, portal)
    return !existsSync(original) || readFileSync(original, 'utf8') !== readFileSync(new URL(name, own), 'utf8')
  })
  assert.ok(files.length > 0)
  assert.deepEqual(changed, [])
})
