import assert from 'node:assert/strict'
import { createHmac, randomUUID } from 'node:crypto'
import { Buffer } from 'node:buffer'
import { env } from 'node:process'
import { setTimeout as delay } from 'node:timers/promises'
import { URL } from 'node:url'

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY } = env
assert.ok(API_URL && ANON_KEY && SERVICE_ROLE_KEY, 'Local Supabase configuration is missing')
assert.equal(new URL(API_URL).hostname, '127.0.0.1')

async function auth(path, options = {}) {
  const { body, method = 'POST', admin = false, token } = options
  const key = admin ? SERVICE_ROLE_KEY : ANON_KEY
  const response = await globalThis.fetch(`${API_URL}/auth/v1/${path}`, {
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
function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits = [...secret.replace(/=+$/, '')].map(character => {
    const index = alphabet.indexOf(character)
    assert.ok(index >= 0, 'Invalid base32 TOTP secret')
    return index.toString(2).padStart(5, '0')
  }).join('')
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map(byte => Number.parseInt(byte, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const digest = createHmac('sha1', key).update(counter).digest()
  const offset = digest[digest.length - 1] & 0x0f
  const number = digest.readUInt32BE(offset) & 0x7fffffff
  return String(number % 1_000_000).padStart(6, '0')
}

function assurance(token) {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).aal
}

const adminAddress = email()
const adminPassword = password()
const adminId = await activate(adminAddress, adminPassword)
const session = await signIn(adminAddress, adminPassword)
assert.ok(session.ok, 'Admin password sign-in failed')
assert.equal(session.data.user.id, adminId)
const token = session.data.access_token
assert.equal(assurance(token), 'aal1')
const enrollment = await auth('factors', { token, body: { factor_type: 'totp' } })
assert.ok(enrollment.ok, 'TOTP enrollment failed')
const factor = enrollment.data
const challenge = await auth(`factors/${factor.id}/challenge`, { token, body: {} })
assert.ok(challenge.ok, 'TOTP challenge failed')
const verified = await auth(`factors/${factor.id}/verify`, {
  token,
  body: { challenge_id: challenge.data.id, code: totp(factor.totp.secret) },
})
assert.ok(verified.ok, 'TOTP verification failed')
assert.equal(assurance(verified.data.access_token), 'aal2')
globalThis.console.log('Admin Auth fixture moved from aal1 to aal2 after TOTP verification.')
globalThis.console.log('Distinct identities, duplicate-email rejection, account routing, activation, recovery and reset isolation passed.')

async function records(path, { token, seed } = {}) {
  const key = seed ? SERVICE_ROLE_KEY : ANON_KEY
  const response = await globalThis.fetch(`${API_URL}/rest/v1/${path}`, {
    method: seed ? 'POST' : 'GET',
    headers: {
      apikey: key,
      authorization: `Bearer ${token ?? key}`,
      'content-type': 'application/json',
      prefer: 'return=representation',
    },
    body: seed ? JSON.stringify(seed) : undefined,
  })
  return { ok: response.ok, data: await response.json() }
}

const institutions = [{ institution_code: 'ALPHA' }, { institution_code: 'BETA' }]
assert.ok((await records('w2_institution_records', { seed: institutions })).ok)
assert.ok((await records('w2_accounts', { seed: [
  { user_id: alpha.id, institution_code: 'ALPHA', requires_mfa: false },
  { user_id: beta.id, institution_code: 'BETA', requires_mfa: false },
  { user_id: adminId, institution_code: 'ALPHA', requires_mfa: true },
] })).ok)

const alphaSession = await login('student:ALPHA:MAT001', replacement)
async function assertVisible(accessToken, query, expected) {
  const result = await records(`w2_institution_records${query}`, { token: accessToken })
  assert.ok(result.ok, 'Fixture read failed')
  assert.deepEqual(result.data, expected)
}

assert.ok(!(await records('w2_institution_records')).ok, 'Anonymous read was granted')
await assertVisible(alphaSession.access_token, '', [institutions[0]])
await assertVisible(betaSession.access_token, '', [institutions[1]])
await assertVisible(alphaSession.access_token, '?institution_code=eq.BETA', [])
await assertVisible(betaSession.access_token, '?institution_code=eq.ALPHA', [])
await assertVisible(token, '', [])
await assertVisible(verified.data.access_token, '', [institutions[0]])
await assertVisible(verified.data.access_token, '?institution_code=eq.BETA', [])
globalThis.console.log('Database denies cross-school reads and requires aal2 for admin fixture access.')

const mailpit = 'http://127.0.0.1:54324'

async function emailToken(address, type) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const response = await globalThis.fetch(`${mailpit}/api/v1/messages`)
    assert.ok(response.ok, 'Local test inbox unavailable')
    const { messages } = await response.json()
    for (const message of messages ?? []) {
      if (!message.To.some(recipient => recipient.Address === address)) continue
      const detail = await globalThis.fetch(`${mailpit}/api/v1/message/${message.ID}`)
      assert.ok(detail.ok, 'Could not read test email')
      const { HTML, Text } = await detail.json()
      const body = `${HTML ?? ''}\n${Text ?? ''}`.replaceAll('&amp;', '&').replaceAll('&#x3D;', '=')
      for (const match of body.matchAll(/https?:\/\/[^\s"'<>]+/g)) {
        const url = new URL(match[0])
        if (!['127.0.0.1', 'localhost'].includes(url.hostname)) continue
        if (url.port !== new URL(API_URL).port || url.pathname !== '/auth/v1/verify') continue
        if (url.searchParams.get('type') === type) {
          const token = url.searchParams.get('token')
          assert.ok(token, 'Test email missing verification token')
          return token
        }
      }
    }
    await delay(500)
  }
  assert.fail(`No ${type} message arrived in the local inbox`)
}

const mailboxAddress = email()
const mailboxPassword = password()
assert.ok((await auth('signup', {
  body: { email: mailboxAddress, password: mailboxPassword },
})).ok, 'Mailbox fixture signup failed')
const signupToken = await emailToken(mailboxAddress, 'signup')
assert.ok((await verify('signup', signupToken)).ok, 'Email confirmation failed')
assert.ok((await signIn(mailboxAddress, mailboxPassword)).ok, 'Confirmed inbox user could not sign in')
await delay(1100)
assert.ok((await auth('recover', { body: { email: mailboxAddress } })).ok, 'Recovery request failed')
const resetToken = await emailToken(mailboxAddress, 'recovery')
assert.ok((await verify('recovery', resetToken)).ok, 'Recovery email verification failed')
globalThis.console.log('Activation and recovery emails arrived in the isolated inbox and their tokens verified.')
