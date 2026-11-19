import assert from 'node:assert/strict'
import { env } from 'node:process'
import { join } from 'node:path'
import { URL, pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const { chromium } = await import(pathToFileURL(join(env.RUNNER_TEMP, 'smartresolve-browser', 'node_modules', 'playwright', 'index.mjs')).href)
const browser = await chromium.launch()
const base = env.CHECK_URL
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
      await page.getByRole('link', { name: 'Activate an institution account' }).click()
      await page.getByRole('heading', { name: 'Activate your institution account' }).waitFor({ timeout: 8000 })
      await page.getByRole('link', { name: 'For institutions' }).click()
      await page.getByRole('heading', { name: 'SmartResolve for institutions' }).waitFor({ timeout: 8000 })
      assert.equal(await page.getByRole('link', { name: 'Platform reviewer sign-in' }).count(), 0)
      await page.goto(base + '/#platform-review')
      await page.getByRole('heading', { name: 'Platform review', exact: true }).waitFor({ timeout: 8000 })
      await page.getByRole('link', { name: 'Forgot password?' }).waitFor({ timeout: 8000 })
      assert.equal(await page.getByRole('heading', { name: 'Institution applications', exact: true }).count(), 0)
      await page.getByRole('link', { name: 'Forgot password?' }).click()
      await page.getByLabel('Reviewer email').waitFor({ timeout: 8000 })
      await page.getByRole('link', { name: 'SmartResolve' }).click()
      await page.getByRole('heading', { name: 'Report concerns. Follow their resolution.' }).waitFor({ timeout: 8000 })
    } finally { await page.close() }
  }
  if (base.startsWith('http://127.0.0.1:')) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    try {
      await page.route('https://tpwcopgahxfmrjohdifi.supabase.co/**', async route => {
        const req = route.request()
        const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' }
        if (req.method() === 'OPTIONS') {
          await route.fulfill({ status: 204, headers })
          return
        }
        const path = new URL(req.url()).pathname
        const payload = req.postData() ?? ''
        const data = path === '/auth/v1/user'
          ? { factors: [{ id: 'fixture', status: 'verified', factor_type: 'totp' }] }
          : path.endsWith('/challenge') ? { id: 'fixture-challenge' }
          : path.endsWith('/verify') ? { access_token: 'fixture-aal2' }
          : path === '/auth/v1/token' ? { access_token: 'fixture-aal1', user: { email: 'admin@example.test' } }
          : payload.includes('institution-sign-in') ? { access_token: 'fixture-aal1', role: 'first_admin' }
          : /\r?\n\r?\napplications\r?\n/.test(payload) ? { applications: [{ id: 'app-1', name: 'Fixture University', status: 'pending', institution_type: 'university', location: 'Test City' }] }
          : /\r?\n\r?\ndirectory\r?\n/.test(payload) ? { institutions: [{ id: 'school-1', name: 'Fixture University', code: 'FIXTURE', active: true }] }
          : /\r?\n\r?\nstatus\r?\n/.test(payload) ? { applications: [] }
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
      await page.goto(base + '/#platform-review')
      await page.getByLabel('Official contact email').fill('reviewer@example.test')
      await page.getByLabel('Password', { exact: true }).fill('FixturePassword1!')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.getByLabel('Authenticator code').fill('123456')
      await page.getByRole('button', { name: 'Verify code' }).click()
      await page.getByRole('button', { name: /Review applications/ }).click()
      await page.getByRole('button', { name: /Fixture University/ }).click()
      await page.getByRole('button', { name: 'Save decision' }).waitFor()
      assert.equal(await page.getByRole('button', { name: 'Schedule suspension' }).count(), 0)
      await page.getByRole('button', { name: /Back to reviewer tasks/ }).click()
      await page.getByRole('button', { name: /Institution directory/ }).click()
      await page.getByRole('button', { name: /Fixture University/ }).click()
      await page.getByRole('button', { name: 'Schedule suspension' }).waitFor()
      assert.equal(await page.getByRole('button', { name: 'Save decision' }).count(), 0)
      await page.goto(base + '/#institutions')
      await page.getByLabel('Official contact email').fill('applicant@example.test')
      await page.getByLabel('Password', { exact: true }).fill('FixturePassword1!')
      await page.getByRole('button', { name: 'Sign in', exact: true }).click()
      await page.getByRole('button', { name: /Apply for your institution/ }).click()
      await page.getByLabel('Proof of authority').waitFor()
      await page.getByRole('button', { name: /Back to institution tasks/ }).click()
      await page.getByRole('button', { name: /Application status/ }).click()
      await page.getByText('No applications yet.', { exact: true }).waitFor()
      globalThis.console.log('Mobile task navigation passed for institution administrators, applicants and platform reviewers.')
    } finally { await page.close() }
  }
  globalThis.console.log('Public routes and gated reviewer UI passed at desktop and phone viewport sizes.')
} finally { await browser.close() }
