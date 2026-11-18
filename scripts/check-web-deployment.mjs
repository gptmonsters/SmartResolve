import assert from 'node:assert/strict'
import { env } from 'node:process'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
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
  globalThis.console.log('Public routes and gated reviewer UI passed at desktop and phone viewport sizes.')
} finally { await browser.close() }
