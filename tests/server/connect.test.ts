import assert from 'node:assert/strict'
import { test } from 'node:test'
import { toDirectUrl } from '../../server/database/connect.ts'

test('the shared Neon address becomes the direct one, and other addresses stay as they are', () => {
  const direct = 'postgresql://u:a-pooler.b@ep-cool-1.sa-east-1.aws.neon.tech/portal?sslmode=require'
  assert.equal(toDirectUrl(direct.replace('ep-cool-1', 'ep-cool-1-pooler')), direct)
  assert.equal(toDirectUrl(direct), direct)
  assert.equal(toDirectUrl('postgres://u:p@db-pooler.local:5432/portal'), 'postgres://u:p@db-pooler.local:5432/portal')
})
