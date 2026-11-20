import assert from 'node:assert/strict'
import { env } from 'node:process'
import { join } from 'node:path'
import { URL, pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const { chromium } = await import(pathToFileURL(join(env.RUNNER_TEMP, 'smartresolve-browser', 'node_modules', 'playwright', 'index.mjs')).href)
const browser = await chromium.launch()
const base = env.CHECK_URL
const production = base === 'https://smart-resolve-omega.vercel.app'
async function checkStackedField(field) {
  const layout = await field.evaluate(control => {
    const label = control.closest('label')
    const style = globalThis.getComputedStyle(label)
    const fieldRect = control.getBoundingClientRect()
    const labelRect = label.getBoundingClientRect()
    return { stacked: style.display === 'grid', fits: fieldRect.right <= labelRect.right + 1,
      fullWidth: Math.abs(fieldRect.width - labelRect.width) < 2, height: fieldRect.height }
  })
  assert.ok(layout.stacked && layout.fits && layout.fullWidth && layout.height >= 44, JSON.stringify(layout))
}
try {
  for (const viewport of [{ width: 1366, height: 900 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport })
    try {
      let ready = false
      for (let attempt = 0; attempt < 25; attempt++) {
        try {
          await page.goto(base + '/#sign-in', { timeout: 5000 })
          await page.getByLabel('Matric number').waitFor({ timeout: 3000 })
          ready = true
          break
        } catch { await delay(3000) }
      }
      assert.ok(ready, 'Institution sign-in did not reach the deployment')
      await page.getByLabel('School code').waitFor({ timeout: 8000 })
      await page.getByLabel('Password', { exact: true }).waitFor({ timeout: 8000 })
      await page.getByLabel('Staff or admin').check()
      await page.getByLabel('Verified school email').waitFor({ timeout: 8000 })
      await page.getByRole('link', { name: production ? 'Activate an account' : 'Activate an institution account' }).click()
      await page.getByRole('heading', { name: 'Activate your institution account' }).waitFor({ timeout: 8000 })
      await page.getByRole('link', { name: 'For institutions' }).click()
      await page.getByRole('heading', { name: production ? 'Register your institution' : 'SmartResolve for institutions' }).waitFor({ timeout: 8000 })
      assert.equal(await page.getByRole('link', { name: 'Platform reviewer sign-in' }).count(), 0)
      await page.goto(base + '/#platform-review')
      await page.getByRole('heading', { name: 'Platform review', exact: true }).waitFor({ timeout: 8000 })
      await page.getByRole('link', { name: 'Forgot password?' }).waitFor({ timeout: 8000 })
      assert.equal(await page.getByRole('heading', { name: 'Institution applications', exact: true }).count(), 0)
      await page.getByRole('link', { name: 'Forgot password?' }).click()
      await page.getByLabel('Reviewer email').waitFor({ timeout: 8000 })
      await page.getByRole('link', { name: 'SmartResolve', exact: true }).first().click()
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 8000 })
      if (production) assert.equal(await page.getByLabel('Demo workspace').count(), 0)
    } finally { await page.close() }
  }
  if (base.startsWith('http://127.0.0.1:')) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    try {
      let firstMfaSetup = false
      let categoryExists = false
      let reviewerAllowed = false
      let reviewerMfaRequests = 0
      await page.route('https://tpwcopgahxfmrjohdifi.supabase.co/**', async route => {
        const req = route.request()
        const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PUT, OPTIONS' }
        if (req.method() === 'OPTIONS') {
          await route.fulfill({ status: 204, headers })
          return
        }
        const path = new URL(req.url()).pathname
        const payload = req.postData() ?? ''
        if (payload.includes('reviewer-access')) {
          await route.fulfill({ status: reviewerAllowed ? 200 : 403, json: reviewerAllowed ? { allowed: true } : { error: 'Platform reviewer access is required.' }, headers })
          return
        }
        if (path === '/auth/v1/user' && req.method() === 'GET') reviewerMfaRequests += 1
        if (payload.includes('create-category')) categoryExists = true
        if (payload.includes('remove-category')) categoryExists = false
        if (payload.includes('name="action"\r\n\r\nmanagement')) {
          await route.fulfill({ json: { role: 'first_admin', units: [], categories: categoryExists ? [{ id: 'fixture-category', name: 'Fixture Category' }] : [], permissions: [], enrollments: [
            { id: 'fixture-staff', full_name: 'Fixture Staff', email: 'staff@example.test', role: 'officer', activated_at: null, expires_at: '2099-01-01T00:00:00Z' },
          ] }, headers })
          return
        }
        const sampleComplaint = { id: 'fixture-complaint', tracking_id: 'SR-FIXTURE-2026-000001', title: 'Fixture broken equipment', status: 'pending', confidential: true, complaint_categories: { name: 'Facilities' } }
        const data = payload.includes('student-complaint-categories') ? { categories: [{ id: 'fixture-category', name: 'Facilities' }] }
          : payload.includes('submit-complaint') ? { trackingId: sampleComplaint.tracking_id }
          : (payload.includes('institution-complaints') || payload.includes('student-complaints')) ? { complaints: [sampleComplaint] }
          : payload.includes('name="action"\r\n\r\napplications') ? { applications: [{ id: 'fixture-review', name: 'Reviewer Fixture School', status: 'pending' }] }
          : payload.includes('name="action"\r\n\r\ndirectory') ? { institutions: [] }
          : payload.includes('name="action"\r\n\r\nstatus') ? { applications: [] }
          : payload.includes('name="action"\r\n\r\napply') ? { id: 'fixture-application' }
          : path === '/auth/v1/user' && req.method() === 'PUT' ? {}
          : path === '/auth/v1/user'
          ? { factors: firstMfaSetup ? [] : [{ id: 'fixture', status: 'verified', factor_type: 'totp' }] }
          : path === '/auth/v1/factors' ? { id: 'fixture', totp: { secret: 'DEMOSETUPKEY' } }
          : path.endsWith('/challenge') ? { id: 'fixture-challenge' }
          : path.endsWith('/verify') ? { access_token: 'fixture-aal2' }
          : path === '/auth/v1/token' ? { access_token: 'fixture-enrollment', user: { email: 'student@example.test' } }
          : payload.includes('institution-sign-in') ? { access_token: 'fixture-aal1', role: payload.includes('STUDENT-01') ? 'student' : 'first_admin' }
          : { role: 'first_admin', enrollments: [], units: [], categories: [], permissions: [] }
        await route.fulfill({ json: data, headers })
      })
      await page.goto(base + '/#sign-in')
      await page.getByLabel('Staff or admin').check()
      await page.getByLabel('School code').fill('FIXTURE')
      await page.getByLabel('Verified school email').fill('admin@example.test')
      await page.getByLabel('Password', { exact: true }).fill('FixturePassword1!')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.getByLabel('Authenticator code').fill('123456')
      await page.getByRole('button', { name: 'Verify code' }).click()
      await page.getByRole('button', { name: 'Manage institution accounts', exact: true }).click()
      const cards = page.locator('.management-card')
      await cards.first().waitFor()
      assert.equal(await cards.count(), 6)
      for (const [index, title] of ['Add student or staff', 'Import students', 'Enrollments', 'Admin permissions', 'Organization units', 'Complaint categories'].entries()) {
        await cards.nth(index).click()
        await page.getByRole('heading', { name: title, exact: true }).waitFor()
        assert.equal(await cards.count(), 0)
        await page.getByRole('button', { name: 'Back to management' }).click()
        await cards.first().waitFor()
      }
      globalThis.console.log('All six mobile management cards and their back links passed.')
      let studentRequest = ''
      await page.route('**/functions/v1/institution-onboarding', async route => {
        const payload = route.request().postData() ?? ''
        if (payload.includes('STUDENT-01')) studentRequest = payload
        await route.fallback()
      })
      await page.goto(base + '/?ui-review=1')
      await page.getByRole('navigation', { name: 'Public navigation' }).getByRole('link', { name: 'Sign in', exact: true }).click()
      await page.getByRole('heading', { name: 'Sign in to SmartResolve', exact: true }).waitFor()
      assert.equal(await page.getByRole('button', { name: 'Review sign-in' }).count(), 0)
      await page.getByLabel('School code').fill('FIXTURE')
      await page.getByLabel('Matric number').fill('STUDENT-01')
      await page.getByLabel('Password', { exact: true }).fill('FixturePassword1!')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.getByText('Signed in to your institution account.').waitFor()
      assert.match(studentRequest, /FIXTURE/)
      assert.match(studentRequest, /institution-sign-in/)
      await page.getByRole('button', { name: 'Open complaint form' }).click()
      const complaint = page.getByRole('region', { name: 'Submit complaint' })
      await complaint.getByRole('radio', { name: 'Facilities' }).check()
      await complaint.getByRole('button', { name: 'Continue' }).click()
      await checkStackedField(complaint.getByLabel('Complaint title'))
      await complaint.getByLabel('Complaint title').fill('Fixture broken equipment')
      await complaint.getByLabel('Detailed description').fill('The fixture equipment needs inspection.')
      await complaint.getByRole('radio', { name: 'Confidential' }).check()
      await complaint.getByRole('button', { name: 'Continue' }).click()
      await complaint.locator('dd').getByText('Facilities', { exact: true }).waitFor()
      await complaint.getByRole('button', { name: 'Submit complaint', exact: true }).click()
      await complaint.getByText('SR-FIXTURE-2026-000001', { exact: true }).waitFor()
      await page.getByRole('button', { name: 'My Complaints', exact: true }).click()
      const myComplaints = page.getByRole('region', { name: 'My Complaints' })
      await myComplaints.getByRole('button', { name: 'Load complaints' }).click()
      await myComplaints.getByRole('heading', { name: 'Fixture broken equipment' }).waitFor()
      await myComplaints.getByText('SR-FIXTURE-2026-000001', { exact: false }).waitFor()
      await myComplaints.getByText('pending', { exact: true }).waitFor()
      await page.getByRole('link', { name: 'Activate an account' }).click()
      await page.getByLabel('Official contact email').fill('student@example.test')
      await page.getByLabel('Password', { exact: true }).fill('FixturePassword1!')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.getByLabel('School code').fill('FIXTURE')
      await page.getByLabel('Matric number').fill('STUDENT-01')
      await page.getByRole('button', { name: 'Activate account' }).click()
      await page.getByText('Your institution account is activated.', { exact: true }).waitFor()
      assert.match(studentRequest, /activate-enrollment/)
      globalThis.console.log('Connected preview student sign-in and activation passed with tenant-scoped fixtures.')
      let recoveryReturn = ''
      await page.route('**/auth/v1/recover?*', async route => {
        recoveryReturn = new URL(route.request().url()).searchParams.get('redirect_to')
        assert.equal(route.request().postDataJSON().code_challenge_method, 's256')
        await route.fallback()
      })
      await page.goto(base + '/?ui-review=1#/account-sign-in')
      await page.getByRole('link', { name: 'Forgot password?' }).click()
      await page.getByLabel('Verified school email').fill('student@example.test')
      await page.getByRole('button', { name: 'Send reset link' }).click()
      await page.getByText('If the email is registered', { exact: false }).waitFor()
      assert.equal(recoveryReturn, base + '/?ui-review=1&account-recovery=1')
      await page.goto(recoveryReturn + '&code=fixture-code')
      await page.getByLabel('New password', { exact: true }).fill('NewFixturePassword1!')
      await page.getByLabel('Confirm new password', { exact: true }).fill('NewFixturePassword1!')
      await page.getByRole('button', { name: 'Update password' }).click()
      await page.getByText('Password updated.', { exact: false }).waitFor()
      globalThis.console.log('Connected preview password recovery and reset passed with mocked Supabase responses.')
      firstMfaSetup = true
      await page.goto(base + '/?ui-review=1#/account-sign-in')
      await page.getByLabel('Staff or admin').check()
      await page.getByLabel('School code').fill('FIXTURE')
      await page.getByLabel('Verified school email').fill('admin@example.test')
      await page.getByLabel('Password', { exact: true }).fill('FixturePassword1!')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.getByText('DEMOSETUPKEY', { exact: true }).waitFor()
      const manage = page.getByRole('button', { name: 'Manage institution accounts', exact: true })
      assert.equal(await manage.count(), 0)
      assert.equal(await page.locator('.management-card').count(), 0)
      await page.getByLabel('Authenticator code').fill('123456')
      await page.getByRole('button', { name: 'Verify code' }).click()
      await manage.click()
      await page.getByRole('heading', { name: 'Institution overview' }).waitFor()
      globalThis.console.log('Connected preview first-time MFA and management gating passed with mocked Supabase responses.')
      await page.goto(base + '/?ui-review=1#/register')
      await page.getByLabel('Official contact email').fill('student@example.test')
      await page.getByLabel('Password', { exact: true }).fill('FixturePassword1!')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.getByLabel('Institution name').fill('Fixture Institution')
      await page.getByLabel('Institution type').selectOption('Polytechnic')
      await page.getByLabel('Location').fill('Katsina')
      await page.getByRole('button', { name: 'Continue' }).click()
      await page.getByLabel('Choose attachments').setInputFiles({
        name: 'evidence.pdf', mimeType: 'application/pdf', buffer: globalThis.Buffer.from('%PDF-1.4'),
      })
      await page.getByRole('button', { name: 'Continue' }).click()
      await page.getByRole('button', { name: 'Submit application' }).click()
      await page.getByText('Application received.', { exact: true }).waitFor()
      await page.getByText('Fixture Institution', { exact: false }).waitFor()
      await page.getByRole('button', { name: 'Verify with authenticator to manage accounts' }).click()
      await page.getByLabel('Authenticator code').fill('123456')
      await page.getByRole('button', { name: 'Verify code' }).click()
      await page.getByRole('button', { name: 'Manage institution accounts', exact: true }).click()
      await page.getByRole('heading', { name: 'Institution overview', exact: true }).waitFor()
      const accountSummary = page.getByRole('region', { name: 'Institution account summary' })
      await accountSummary.getByText('Pending activation', { exact: true }).waitFor()
      await accountSummary.getByRole('article').filter({ hasText: 'Pending activation' }).getByText('1', { exact: true }).waitFor()
      await accountSummary.getByRole('article').filter({ hasText: 'Staff' }).getByText('1', { exact: true }).waitFor()
      await page.locator('.sr-reviewer-shell').getByLabel('Theme').selectOption('dark')
      await page.getByRole('button', { name: 'Open institution navigation' }).click()
      await page.getByRole('navigation', { name: 'Institution Admin navigation' }).getByRole('button', { name: 'All management tools', exact: true }).click()
      const managementCard = page.locator('.sr-reviewer-shell .management-card').first()
      await managementCard.waitFor()
      const themeColors = await managementCard.evaluate(card => ({
        background: globalThis.getComputedStyle(card).backgroundColor,
        surface: globalThis.getComputedStyle(card.closest('.sr')).getPropertyValue('--surface').trim(),
      }))
      assert.equal(themeColors.surface, '#1b2d26')
      assert.equal(themeColors.background, 'rgb(27, 45, 38)')
      assert.equal(await page.getByRole('heading', { name: 'Register your institution', exact: true }).count(), 0)
      assert.equal(await page.getByRole('link', { name: 'Check application status', exact: true }).count(), 0)
      await page.getByRole('button', { name: 'Open institution navigation' }).click()
      await page.getByRole('navigation', { name: 'Institution Admin navigation' }).getByRole('button', { name: 'Students', exact: true }).click()
      await page.getByRole('button', { name: 'Add student', exact: true }).waitFor()
      await page.goto(base + '/?ui-review=1#/account-sign-in')
      await page.getByLabel('Staff or admin').check()
      await page.getByLabel('School code').fill('FIXTURE')
      await page.getByLabel('Verified school email').fill('admin@example.test')
      await page.getByLabel('Password', { exact: true }).fill('FixturePassword1!')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.getByLabel('Authenticator code').fill('123456')
      await page.getByRole('button', { name: 'Verify code' }).click()
      await page.getByRole('button', { name: 'Manage institution accounts', exact: true }).click()
      await page.getByRole('button', { name: 'Open student directory' }).click()
      await page.getByRole('button', { name: 'Add student', exact: true }).click()
      await checkStackedField(page.getByLabel('Full name', { exact: true }))
      await page.setViewportSize({ width: 1366, height: 900 })
      await checkStackedField(page.getByLabel('Full name', { exact: true }))
      await page.setViewportSize({ width: 390, height: 844 })
      await page.getByLabel('Full name', { exact: true }).fill('Fixture Student')
      await page.getByLabel('Email', { exact: true }).fill('enrolled@example.test')
      await page.getByLabel('Matric number').fill('TEST-02')
      await page.getByRole('button', { name: 'Save enrollment' }).click()
      await page.getByText('Saved.', { exact: true }).waitFor()
      await page.getByRole('button', { name: 'Open institution navigation' }).click()
      await page.getByRole('navigation', { name: 'Institution Admin navigation' }).getByRole('button', { name: 'Staff & permissions' }).click()
      await page.getByText('Fixture Staff', { exact: true }).waitFor()
      await page.getByText('Manage pending enrollment', { exact: true }).click()
      await page.getByRole('button', { name: 'Send staff invitation' }).click()
      await page.getByText('Invitation sent.', { exact: true }).waitFor()
      await page.getByRole('button', { name: 'Add staff', exact: true }).click()
      await checkStackedField(page.getByLabel('Email', { exact: true }))
      await page.getByLabel('Role', { exact: false }).selectOption('officer')
      assert.equal(await page.getByLabel('Matric number').count(), 0)
      const navigateInstitution = async title => {
        await page.getByRole('button', { name: 'Open institution navigation' }).click()
        await page.getByRole('navigation', { name: 'Institution Admin navigation' }).getByRole('button', { name: title, exact: true }).click()
      }
      await navigateInstitution('Complaint management')
      await page.getByRole('button', { name: 'Load complaints' }).click()
      await page.getByRole('heading', { name: 'Fixture broken equipment' }).waitFor()
      await page.getByText('Confidential', { exact: true }).waitFor()
      await navigateInstitution('Institution structure')
      await checkStackedField(page.getByLabel('Unit name'))
      await page.getByLabel('Unit name').fill('Fixture Department')
      await page.getByRole('button', { name: 'Add unit' }).click()
      await page.getByText('Saved.', { exact: true }).waitFor()
      await navigateInstitution('Complaint categories')
      await checkStackedField(page.getByLabel('Category name'))
      await page.getByLabel('Category name').fill('Fixture Category')
      await page.getByRole('button', { name: 'Add category' }).click()
      const categoryCard = page.locator('.sr-category-card').filter({ hasText: 'Fixture Category' })
      await categoryCard.waitFor()
      await categoryCard.getByRole('button', { name: 'Remove Fixture Category' }).click()
      await page.getByRole('dialog', { name: 'Remove complaint category?' }).getByRole('button', { name: 'Cancel' }).click()
      await categoryCard.waitFor()
      await categoryCard.getByRole('button', { name: 'Remove Fixture Category' }).click()
      await page.getByRole('dialog').getByRole('button', { name: 'Confirm removal' }).click()
      await page.getByText('Category removed.', { exact: true }).waitFor()
      await categoryCard.waitFor({ state: 'hidden' })
      const requestsBefore = reviewerMfaRequests
      await page.goto(base + '/?ui-review=1#/platform-review')
      await page.getByLabel('Official contact email').fill('applicant@example.test')
      await page.getByLabel('Password', { exact: true }).fill('FixturePassword1!')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.getByText('This account does not have Platform Reviewer access.', { exact: true }).waitFor()
      assert.equal(await page.getByLabel('Authenticator code').count(), 0)
      assert.equal(reviewerMfaRequests, requestsBefore)
      reviewerAllowed = true
      await page.getByLabel('Official contact email').fill('reviewer@example.test')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.getByLabel('Authenticator code').waitFor()
      assert.equal(await page.getByRole('heading', { name: 'Institution applications', exact: true }).count(), 0)
      await page.getByLabel('Authenticator code').fill('123456')
      await page.getByRole('button', { name: 'Verify code' }).click()
      await page.getByRole('heading', { name: 'Platform overview' }).waitFor()
      await page.getByRole('button', { name: 'Open reviewer navigation' }).click()
      await page.getByRole('navigation', { name: 'Reviewer navigation' }).getByRole('button', { name: 'Institution applications' }).click()
      await page.getByRole('heading', { name: /Reviewer Fixture School/ }).waitFor()
      await checkStackedField(page.getByLabel('Reason', { exact: true }))
      await page.locator('.sr-reviewer-shell').getByLabel('Theme').selectOption('dark')
      await page.getByRole('button', { name: 'Open reviewer navigation' }).click()
      const reviewerNav = page.getByRole('navigation', { name: 'Reviewer navigation' })
      for (const label of ['Overview', 'Institution applications', 'Institution directory', 'Appeals', 'Platform security', 'Platform operations', 'Platform analytics']) {
        await reviewerNav.getByRole('button', { name: label, exact: true }).waitFor()
      }
      await page.getByRole('link', { name: 'Help and support' }).waitFor()
      await page.getByRole('button', { name: 'Sign out', exact: true }).click()
      await page.getByRole('heading', { name: 'Platform reviewer sign-in' }).waitFor()
      await page.goto(base + '/?ui-review=1&staff-invite=1#type=invite&access_token=fixture-invitation')
      await page.getByRole('heading', { name: 'Accept your staff invitation', exact: true }).waitFor()
      assert.equal(new URL(page.url()).hash, '#/staff-invite')
      await page.getByLabel('New password', { exact: true }).fill('FixturePassword1!')
      await page.getByLabel('Confirm password', { exact: true }).fill('FixturePassword1!')
      await page.getByRole('button', { name: 'Save password' }).click()
      await page.getByText('Password saved.', { exact: false }).waitFor()
      await page.getByRole('link', { name: 'Continue to institution activation' }).click()
      await checkStackedField(page.getByLabel('Official contact email'))
      await page.getByLabel('Official contact email').fill('staff@example.test')
      await page.getByLabel('Password', { exact: true }).fill('FixturePassword1!')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      const activationForm = page.locator('form').filter({ has: page.getByRole('button', { name: 'Activate account', exact: true }) })
      await activationForm.locator('input[name="schoolCode"]').fill('FIXTURE')
      await activationForm.locator('select').selectOption('officer')
      assert.equal(await activationForm.locator('input[name="schoolCode"]').inputValue(), 'FIXTURE')
      assert.equal(await page.getByLabel('Matric number').count(), 0)
      await page.getByRole('button', { name: 'Activate account' }).click()
      await page.getByText('Your institution account is activated.', { exact: true }).waitFor()
      assert.equal(await page.getByRole('navigation', { name: 'Reviewer navigation' }).count(), 0)

    } finally { await page.close() }
  }
  globalThis.console.log('Public routes and gated reviewer UI passed at desktop and phone viewport sizes.')
} finally { await browser.close() }
