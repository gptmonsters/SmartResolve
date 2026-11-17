import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY } = process.env
assert.ok(API_URL && ANON_KEY && SERVICE_ROLE_KEY, 'Local Supabase configuration is missing')
assert.equal(new URL(API_URL).hostname, '127.0.0.1')

async function auth(path, options = {}) {
  const { body, method = 'POST', admin = false, token } = options
  const key = admin ? SERVICE_ROLE_KEY : ANON_KEY
  const response = await fetch(`${API_URL}/auth/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      authorization: `Bearer ${token ?? key}`,
      'content-type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { ok: response.ok, data: await response.json() }
}

async function link(type, email, password) {
  const result = await auth('admin/generate_link', {
    admin: true,
    body: { type, email, ...(password ? { password } : {}) },
  })
  assert.ok(result.ok, `Failed to generate ${type} link`)
  assert.ok(result.data.hashed_token, 'Provider did not return a token hash')
  return result.data.hashed_token
}

const verify = (type, token_hash) => auth('verify', { body: { type, token_hash } })
const password = () => `W2!${randomUUID()}`
const email = () => `w2-${randomUUID()}@example.com`

async function activate(address, credential) {
  const hash = await link('signup', address, credential)
  const result = await verify('signup', hash)
  assert.ok(result.ok, 'Activation failed')
  assert.equal(result.data.user.email, address)
  assert.ok(!(await verify('signup', hash)).ok, 'Activation token was reusable')
  return result.data.user.id
}

const alpha = { email: email(), password: password(), school: 'ALPHA' }
const beta = { email: email(), password: password(), school: 'BETA' }
alpha.id = await activate(alpha.email, alpha.password)
beta.id = await activate(beta.email, beta.password)
assert.notEqual(alpha.id, beta.id)

const duplicate = await auth('admin/users', {
  admin: true,
  body: { email: alpha.email, password: password(), email_confirm: true },
})
assert.ok(!duplicate.ok, 'Duplicate email created a second identity')

const signIn = (email, password) => auth('token?grant_type=password', { body: { email, password } })
const directory = new Map([
  ['student:ALPHA:MAT001', alpha],
  [`staff:BETA:${beta.email}`, beta],
])

async function login(identifier, credential) {
  const account = directory.get(identifier)
  if (!account) return null

  const result = await signIn(account.email, credential)
  if (!result.ok || result.data.user.id !== account.id) return null
  return result.data
}

assert.equal((await login('student:ALPHA:MAT001', alpha.password)).user.id, alpha.id)
const betaSession = await login(`staff:BETA:${beta.email}`, beta.password)
assert.equal(betaSession.user.id, beta.id)
assert.equal(await login('student:BETA:MAT001', alpha.password), null)
assert.equal(await login(`staff:BETA:${beta.email}`, alpha.password), null)

const recoveryHash = await link('recovery', alpha.email)
const recovery = await verify('recovery', recoveryHash)
assert.ok(recovery.ok, 'Recovery verification failed')
assert.equal(recovery.data.user.id, alpha.id)
assert.ok(!(await verify('recovery', recoveryHash)).ok, 'Recovery token was reusable')
const replacement = password()
assert.ok((await auth('user', {
  method: 'PUT',
  token: recovery.data.access_token,
  body: { password: replacement },
})).ok, 'Password update failed')
assert.equal(await login('student:ALPHA:MAT001', alpha.password), null)
assert.equal((await login('student:ALPHA:MAT001', replacement)).user.id, alpha.id)
assert.equal((await login(`staff:BETA:${beta.email}`, beta.password)).user.id, beta.id)
const betaUser = await auth('user', { method: 'GET', token: betaSession.access_token })
assert.ok(betaUser.ok, 'Resetting Alpha invalidated the Beta session')
assert.equal(betaUser.data.id, beta.id)
console.log('Distinct identities, duplicate-email rejection, account routing, activation, recovery and reset isolation passed.')
