import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { env } from 'node:process'
import { pathToFileURL } from 'node:url'

const { chromium } = await import(pathToFileURL(join(env.RUNNER_TEMP, 'smartresolve-browser/node_modules/playwright/index.mjs')).href)
const browser = await chromium.launch()
const url = 'http://127.0.0.1:4173/?ui-review=1#/'
const screenshots = 'artifacts/ui'
const modules = {
  student: 'overview submit complaints notifications feedback profile security help',
  officer: 'overview assigned history notifications profile security',
  admin: 'overview complaints students staff structure categories sla reports settings audit notifications',
  platform: 'overview applications institutions appeals security operations reports',
}
const routes = [
  ...'home sign-in activation verify-email recovery reset mfa expired unauthorized suspended appeal status first-admin staff-invite support register'.split(' '),
  ...Object.entries(modules).flatMap(([role, screens]) => screens.split(' ').map(screen => role + '/' + screen)),
]
await mkdir(screenshots, { recursive: true })
try {
  for (const width of [360, 390, 768, 1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    for (const route of routes) {
      await page.goto(url + (route === 'home' ? '' : route))
      const heading = page.getByRole('heading', { level: 1 }).first()
      await heading.waitFor()
      assert.doesNotMatch(await heading.innerText(), /Page unavailable/i, route)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), route + ' overflow at ' + width)
      if ([390, 1440].includes(width) && ['home','sign-in','register','student/overview','student/submit','officer/overview','admin/overview','admin/complaints','platform/overview'].includes(route)) {
        await page.screenshot({ path: join(screenshots, width + '-' + route.replace('/', '-') + '.png'), fullPage: true })
      }
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  await page.goto(url + 'student/overview')
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await page.getByRole('button', { name: 'Expand sidebar' }).click()
  const theme = page.getByLabel('Theme')
  for (const value of ['dark', 'light', 'system']) {
    await theme.selectOption(value)
    assert.equal(await theme.inputValue(), value)
  }
  await page.getByRole('button', { name: 'Find a page' }).click()
  await page.getByRole('dialog').waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await page.getByRole('dialog').count(), 0)
  await page.getByRole('navigation', { name: 'Student navigation' }).getByRole('link', { name: 'My complaints' }).click()
  await page.getByRole('heading', { name: 'My complaints', exact: true }).waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('navigation', { name: 'Student navigation' }).getByRole('link', { name: 'Feedback history' }).click()
  await page.getByRole('heading', { name: 'Feedback history' }).waitFor()
  globalThis.console.log(routes.length + ' routes checked across five viewport sizes')
} finally {
  await browser.close()
}
