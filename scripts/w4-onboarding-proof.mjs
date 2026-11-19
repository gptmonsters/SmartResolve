import assert from 'node:assert/strict'
import { createHmac, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { Buffer, File } from 'node:buffer'
import { env } from 'node:process'
import { setTimeout as delay } from 'node:timers/promises'
import { URL, URLSearchParams } from 'node:url'

const { API_URL, ANON_KEY, SERVICE_ROLE_KEY } = env
assert.equal(new URL(API_URL).hostname, '127.0.0.1')
const functionPath = '/functions/v1/institution-onboarding'

async function call(path, { token, json, form, admin = false, method = 'POST' } = {}) {
  const key = admin ? SERVICE_ROLE_KEY : ANON_KEY
  const headers = { apikey: key }
  if (token || admin) headers.authorization = 'Bearer ' + (token ?? key)
  if (json) headers['content-type'] = 'application/json'
  const response = await globalThis.fetch(API_URL + path, {
    method, headers, body: json ? JSON.stringify(json) : form,
  })
  return { status: response.status, data: await response.json().catch(() => null) }
}

async function action(token, action, fields = {}) {
  const form = new globalThis.FormData()
  form.set('action', action)
  for (const [name, value] of Object.entries(fields)) form.set(name, value)
  return call(functionPath, { token, form })
}

async function provision() {
  const email = randomUUID() + '@example.test'
  const password = randomUUID() + '!Aa8'
  const created = await call('/auth/v1/admin/users', {
    admin: true, json: { email, password, email_confirm: true },
  })
  assert.equal(created.status, 200)
  const signIn = await call('/auth/v1/token?grant_type=password', { json: { email, password } })
  assert.equal(signIn.status, 200)
  return { id: created.data.id, token: signIn.data.access_token, email, password }
}

function totp(secret) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits = [...secret.replace(/=+$/, '')].map(character => alphabet.indexOf(character).toString(2).padStart(5, '0')).join('')
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map(byte => Number.parseInt(byte, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)))
  const digest = createHmac('sha1', key).update(counter).digest()
  const result = digest.readUInt32BE(digest[digest.length - 1] & 15) & 0x7fffffff
  return String(result % 1_000_000).padStart(6, '0')
}

async function mfa(token, signInAgain) {
  const enrolled = await call('/auth/v1/factors', { token, json: { factor_type: 'totp', friendly_name: 'SmartResolve' } })
  assert.ok(enrolled.status >= 200 && enrolled.status < 300)
  if (signInAgain) {
    const session = await call('/auth/v1/token?grant_type=password', { json: signInAgain })
    assert.equal(session.status, 200)
    token = session.data.access_token
    const profile = await call('/auth/v1/user', { token, method: 'GET' })
    assert.equal(profile.status, 200)
    assert.ok(profile.data.factors?.some(factor => factor.id === enrolled.data.id && factor.status === 'unverified' && factor.friendly_name === 'SmartResolve'), 'Pending enrollment must be visible after signing in again')
  }
  const path = '/auth/v1/factors/' + enrolled.data.id
  const challenge = await call(path + '/challenge', { token, json: {} })
  assert.equal(challenge.status, 200)
  const verified = await call(path + '/verify', {
    token, json: { challenge_id: challenge.data.id, code: totp(enrolled.data.totp.secret) },
  })
  assert.equal(verified.status, 200)
  return verified.data.access_token
}

let ready = false
for (let attempt = 0; attempt < 30; attempt++) {
  const result = await action(null, 'status').catch(() => null)
  if (result?.status === 401 && result.data?.error === 'Sign in first.') {
    ready = true
    break
  }
  await delay(1000)
}
assert.ok(ready, 'Local Edge Function did not start')

const applicant = await provision()
const reviewer = await provision()
assert.match(reviewer.id, /^[0-9a-f-]{36}$/)
const db = execFileSync('docker', ['ps', '--filter', 'name=supabase_db_', '--format', '{{.Names}}'], { encoding: 'utf8' }).trim()
assert.match(db, /^supabase_db_[\w-]+$/)
execFileSync('docker', ['exec', db, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1',
  '-c', "insert into public.platform_reviewers (auth_user_id) values ('" + reviewer.id + "')"], { stdio: 'ignore' })

assert.equal((await action(reviewer.token, 'applications')).status, 403)
const reviewerToken = await mfa(reviewer.token, { email: reviewer.email, password: reviewer.password })
const applicantToken = await mfa(applicant.token)
assert.equal((await action(applicantToken, 'applications')).status, 403)

const created = await action(applicant.token, 'apply', {
  name: 'Fixture Polytechnic', type: 'polytechnic', location: 'Fixture District',
  evidence: new File(['%PDF-1.4\nfixture proof'], 'proof.pdf', { type: 'application/pdf' }),
})
assert.equal(created.status, 201, 'Application API should accept fixture proof')
const applicationId = created.data.id

const queue = await action(reviewerToken, 'applications')
assert.equal(queue.status, 200)
assert.equal(queue.data.applications.find(row => row.id === applicationId)?.status, 'pending')
const signed = await action(reviewerToken, 'evidence', { applicationId })
assert.equal(signed.status, 200)
const storageUrl = new URL(signed.data.url)
assert.match(storageUrl.pathname, /^\/storage\/v1\/object\/sign\/institution-evidence\//)
const proof = await globalThis.fetch(API_URL + storageUrl.pathname + storageUrl.search)
assert.equal(proof.status, 200)
assert.match(await proof.text(), /^%PDF-/)

const approved = await action(reviewerToken, 'review', {
  applicationId, decision: 'approve', reason: 'Fixture authority reviewed',
})
assert.equal(approved.status, 200, 'Reviewer should approve the fixture')
const status = await action(applicant.token, 'status')
assert.equal(status.status, 200)
assert.match(status.data.applications[0].institutions.code, /^FP[0-9A-F]{6}$/)
assert.equal((await action(applicant.token, 'activate', { applicationId })).status, 403)
assert.equal((await action(applicantToken, 'activate', { applicationId })).status, 200)
assert.equal((await action(applicantToken, 'activate', { applicationId })).status, 400)
assert.equal((await action(reviewerToken, 'directory')).data.institutions[0].active, true)
globalThis.console.log('Application, private evidence, platform review, school code, and MFA activation passed.')

const directory = await action(reviewerToken, 'directory')
const institutionId = directory.data.institutions[0].id
const effectiveAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()
assert.equal((await action(applicantToken, 'schedule-suspension', { institutionId, effectiveAt, reason: 'Unauthorized' })).status, 403)
assert.equal((await action(reviewerToken, 'schedule-suspension', { institutionId, effectiveAt, reason: 'Advance notice fixture' })).status, 200)
const planned = await action(applicantToken, 'status')
assert.ok(planned.data.applications[0].institutions.institution_suspension_notices.some(notice => notice.reason === 'Advance notice fixture' && notice.cancelled_at === null))
assert.equal((await action(reviewerToken, 'cancel-suspension', { institutionId })).status, 200)
assert.equal((await action(reviewerToken, 'suspend', { institutionId, reason: 'Emergency fixture' })).status, 200)
assert.equal((await action(applicantToken, 'appeal', { institutionId, reason: 'Remediation fixture' })).status, 200)
assert.equal((await action(reviewerToken, 'directory')).data.institutions[0].institution_appeals[0].reason, 'Remediation fixture')
assert.equal((await action(reviewerToken, 'reactivate', { institutionId, reason: 'Appeal reviewed' })).status, 200)
globalThis.console.log('Notice visibility, reviewer-only scheduling, cancellation, suspension, appeal and reactivation passed.')

const student = await provision()
const category = await action(applicantToken, 'create-category', { name: 'W5 library' })
assert.equal(category.status, 201)
const unit = await action(applicantToken, 'create-unit', { name: 'Computing', type: 'department' })
assert.equal(unit.status, 201)
const entries = JSON.stringify([{
  full_name: 'Synthetic Student', email: student.email, matric: 'W5001', role: 'student', unit_id: unit.data.id,
}])
assert.equal((await action(applicant.token, 'provision', { entries })).status, 403)
assert.equal((await action(student.token, 'management')).status, 403)
assert.equal((await action(applicantToken, 'provision', { entries })).status, 201)
assert.equal((await action(applicantToken, 'provision', { entries })).status, 409)
const institutionCode = status.data.applications[0].institutions.code
assert.equal((await action(student.token, 'activate-enrollment', { schoolCode: institutionCode, matric: 'WRONG' })).status, 403)
assert.equal((await action(student.token, 'activate-enrollment', { schoolCode: institutionCode, matric: 'W5001' })).status, 200)
const managed = await action(applicantToken, 'management')
assert.equal(managed.status, 200)
assert.equal(managed.data.enrollments.length, 1)
assert.ok(managed.data.enrollments[0].activated_at)
assert.ok(managed.data.categories.some(item => item.name === 'W5 library'))
globalThis.console.log('MFA-gated provisioning, organization, categories and student activation passed.')

const signInFields = { schoolCode: institutionCode, identifier: 'W5001', password: student.password, kind: 'student' }
const invalid = await action(null, 'institution-sign-in', { ...signInFields, schoolCode: 'OTHER1' })
assert.equal(invalid.status, 401)
const wrongPassword = await action(null, 'institution-sign-in', { ...signInFields, password: 'wrong-fixture-password' })
assert.equal(wrongPassword.status, 401)
assert.deepEqual(invalid.data, wrongPassword.data)
const member = await action(null, 'institution-sign-in', signInFields)
assert.equal(member.status, 200)
assert.equal(member.data.role, 'student')
const profile = await call('/auth/v1/user', { token: member.data.access_token, method: 'GET' })
assert.equal(profile.data.id, student.id)
const staff = await action(null, 'institution-sign-in', { schoolCode: institutionCode, identifier: applicant.email, password: applicant.password, kind: 'staff' })
assert.equal(staff.status, 200)
assert.equal(staff.data.role, 'first_admin')
assert.equal((await action(staff.data.access_token, 'management')).status, 403)
for (let attempt = 0; attempt < 8; attempt++) {
  assert.equal((await action(null, 'institution-sign-in', { ...signInFields, password: 'wrong-fixture-password' })).status, 401)
}
assert.equal((await action(null, 'institution-sign-in', signInFields)).status, 401)
globalThis.console.log('Student and staff login, cross-school rejection, MFA and rate limit passed.')

const inviteEmail = randomUUID() + '@example.test'
const pendingBatch = JSON.stringify([
  { full_name: 'Pending Student', email: 'typo-' + inviteEmail, matric: 'W5002', role: 'student' },
  { full_name: 'Pending Officer', email: inviteEmail, role: 'officer' },
])
assert.equal((await action(applicantToken, 'provision', { entries: pendingBatch })).status, 201)
const records = (await action(applicantToken, 'management')).data.enrollments
const pendingStudent = records.find(row => row.matric === 'w5002')
const pendingOfficer = records.find(row => row.email === inviteEmail)
assert.equal((await action(student.token, 'update-enrollment', { enrollmentId: pendingStudent.id, name: 'Denied', email: 'denied@example.test' })).status, 403)
const correctedEmail = 'corrected-' + inviteEmail
assert.equal((await action(applicantToken, 'update-enrollment', { enrollmentId: pendingStudent.id, name: 'Corrected Student', email: correctedEmail })).status, 200)
assert.equal((await action(applicantToken, 'renew-enrollment', { enrollmentId: pendingStudent.id })).status, 200)
assert.equal((await action(applicantToken, 'renew-enrollment', { enrollmentId: managed.data.enrollments[0].id })).status, 403)
const refreshed = (await action(applicantToken, 'management')).data.enrollments.find(row => row.id === pendingStudent.id)
assert.equal(refreshed.email, correctedEmail)
assert.ok(new Date(refreshed.expires_at) > new Date(pendingStudent.expires_at))
assert.equal((await action(applicantToken, 'invite-staff', { enrollmentId: pendingStudent.id })).status, 400)
const invited = await action(applicantToken, 'invite-staff', { enrollmentId: pendingOfficer.id })
assert.equal(invited.status, 200, 'Staff invitation should be sent')
assert.equal((await action(applicantToken, 'invite-staff', { enrollmentId: pendingOfficer.id })).status, 400)

let mail
for (let attempt = 0; attempt < 20; attempt++) {
  const inbox = await (await globalThis.fetch('http://127.0.0.1:54324/api/v1/messages')).json()
  mail = inbox.messages?.find(item => item.To.some(recipient => recipient.Address === inviteEmail))
  if (mail) break
  await delay(500)
}
assert.ok(mail, 'Invitation reaches the isolated test inbox')
const message = await (await globalThis.fetch('http://127.0.0.1:54324/api/v1/message/' + mail.ID)).json()
const inviteLink = [...(message.HTML ?? '').replaceAll('&amp;', '&').matchAll(/href="([^"]+)"/g)]
  .map(match => new URL(match[1])).find(url => url.pathname === '/auth/v1/verify' && url.searchParams.get('type') === 'invite')
assert.ok(inviteLink, 'Invitation includes the provider verification link')
const verifiedInvite = await globalThis.fetch(API_URL + inviteLink.pathname + inviteLink.search, { redirect: 'manual' })
const returned = new URL(verifiedInvite.headers.get('location'))
const fragment = new URLSearchParams(returned.hash.slice(1))
assert.equal(fragment.get('type'), 'invite')
const newPassword = randomUUID() + '!Aa8'
assert.equal((await call('/auth/v1/user', { method: 'PUT', token: fragment.get('access_token'), json: { password: newPassword } })).status, 200)
const invitedSession = await call('/auth/v1/token?grant_type=password', { json: { email: inviteEmail, password: newPassword } })
assert.equal(invitedSession.status, 200)
assert.equal((await action(invitedSession.data.access_token, 'activate-enrollment', { schoolCode: institutionCode })).status, 200)
globalThis.console.log('Pending record correction, renewal, staff email delivery and invited account activation passed.')
