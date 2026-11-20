/* global document, window */
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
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
  ...'home account-sign-in account-activation verify-email recovery reset mfa expired unauthorized suspended appeal status first-admin staff-invite support register'.split(' '),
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
      await page.locator('.sr[data-route="' + route + '"]').waitFor()
      const heading = page.getByRole('heading', { level: 1 }).first()
      await heading.waitFor()
      assert.doesNotMatch(await heading.innerText(), /Page unavailable/i, route)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), route + ' overflow at ' + width)
      if ([390, 1440].includes(width) && ['home','account-sign-in','register','student/overview','student/submit','officer/overview','admin/overview','admin/complaints','platform/overview'].includes(route)) {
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
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await page.getByRole('navigation', { name: 'Student navigation' }).getByRole('link', { name: 'My complaints' }).click()
  await page.getByRole('heading', { name: 'My complaints', level: 1, exact: true }).waitFor()
  const search = page.getByRole('searchbox', { name: 'Search records' })
  await search.fill('a record that does not exist')
  await page.getByRole('heading', { name: 'No matching records' }).waitFor()
  await search.clear()
  await page.getByLabel('Filter priority').selectOption('Urgent')
  assert.equal(await page.locator('.sr-record-title').count(), 1)
  await page.getByLabel('Filter priority').selectOption('')
  const firstRecord = page.locator('.sr-record-title').first()
  await page.goto(url + 'admin/complaints')
  await page.locator('.sr[data-route="admin/complaints"]').waitFor()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  assert.ok(await page.getByRole('button', { name: 'Previous', exact: true }).isEnabled())
  await page.getByRole('button', { name: 'Previous', exact: true }).click()
  const newest = await firstRecord.innerText()
  await page.getByLabel('Sort records').selectOption('oldest')
  assert.notEqual(await firstRecord.innerText(), newest)
  await firstRecord.click()
  await page.getByRole('heading', { name: 'Available actions' }).waitFor()
  await page.goto(url + 'student/submit')
  const next = page.getByRole('button', { name: 'Continue' })
  await next.click()
  await page.getByText('Choose a complaint category.', { exact: true }).waitFor()
  await page.getByRole('radio', { name: 'Academic issues' }).check()
  await next.click()
  await page.getByLabel('Complaint title').fill('Broken classroom display')
  await page.getByLabel('Detailed description').fill('The display in the classroom has stopped working.')
  await next.click()
  await next.click()
  await page.getByRole('button', { name: 'Finish demo review' }).click()
  await page.getByText('This demonstration did not create a real record', { exact: false }).waitFor()
  await page.goto(url + 'student/overview')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await page.getByRole('navigation', { name: 'Student navigation' }).getByRole('link', { name: 'Feedback history' }).click()
  await page.getByRole('heading', { name: 'Feedback history', level: 1 }).waitFor()
  const mobileRoutes = Object.entries(modules)
    .filter(([role]) => role === 'student' || role === 'officer')
    .flatMap(([role, screens]) => screens.split(' ').map(screen => role + '/' + screen))
  for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport)
    for (const route of mobileRoutes) {
      await page.goto(url + route)
      await page.locator('.sr[data-route="' + route + '"]').waitFor()
      const bottomNav = page.getByRole('navigation', { name: 'Mobile shortcuts' })
      for (const scrollTop of [0, 100000]) {
        await page.evaluate(top => window.scrollTo(0, top), scrollTop)
        const bounds = await bottomNav.boundingBox()
        assert.ok(bounds && Math.abs(bounds.y + bounds.height - viewport.height) < 1, route + ' bottom navigation has a gap')
      }
      assert.ok(await page.evaluate(() => {
        const nav = document.querySelector('.sr-bottom-nav')
        const content = document.querySelector('.sr-dashboard')
        return content.getBoundingClientRect().bottom <= nav.getBoundingClientRect().top + 1
      }), route + ' content ends under the bottom navigation')
    }
  }
  await page.goto(url + 'admin/settings')
  await page.getByRole('button', { name: 'Role permissions', exact: true }).click()
  assert.equal(await page.getByRole('checkbox', { name: /Review closure/ }).isDisabled(), true)
  await page.getByLabel('Institution role').selectOption('admin')
  assert.equal(await page.getByRole('checkbox', { name: /Review closure/ }).isChecked(), true)
  await page.getByRole('button', { name: 'Review permissions' }).click()
  await page.getByText('This review did not change account access', { exact: false }).waitFor()
  await page.getByRole('button', { name: 'Custom complaint fields' }).click()
  await page.getByRole('button', { name: 'Add field' }).click()
  await page.getByLabel('Field label', { exact: true }).last().fill('Course code')
  await page.getByRole('checkbox', { name: 'Required', exact: true }).last().check()
  await page.getByRole('button', { name: 'Apply to demo form' }).click()
  await page.getByText('Updated this browser tab’s demo complaint form.').waitFor()
  await page.goto(url + 'student/submit')
  await page.getByRole('radio', { name: 'Academic issues' }).check()
  await page.getByRole('button', { name: 'Continue' }).click()
  assert.equal(await page.getByLabel('Course code', { exact: true }).getAttribute('required'), '')
  await page.goto(url + 'admin/settings')
  await page.getByRole('button', { name: 'Custom complaint fields' }).click()
  const deleteField = page.getByRole('button', { name: 'Delete field 2' })
  await deleteField.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  assert.equal(await page.getByLabel('Field label', { exact: true }).last().inputValue(), 'Course code')
  await deleteField.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirm deletion' }).click()
  await page.getByRole('button', { name: 'Apply to demo form' }).click()
  await page.getByText('Updated this browser tab’s demo complaint form.').waitFor()
  await page.goto(url + 'student/submit')
  await page.getByRole('radio', { name: 'Academic issues' }).check()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('Complaint title').waitFor()
  assert.equal(await page.getByLabel('Course code', { exact: true }).count(), 0)
  await page.goto(url + 'admin/sla')
  const sla = page.getByRole('region', { name: 'SLA history' })
  await sla.getByLabel('Filter status').selectOption('Overdue')
  assert.equal(await sla.locator('.sr-record-title').count(), 1)
  await sla.getByRole('button', { name: 'Escalation history' }).click()
  assert.equal(await sla.locator('.sr-record-title').count(), 2)
  await sla.locator('.sr-record-title').first().click()
  const event = page.getByRole('dialog', { name: 'SLA record details' })
  await event.getByText('Facilities lead', { exact: false }).waitFor()
  await page.keyboard.press('Escape')
  await event.waitFor({ state: 'hidden' })
  await page.goto(url + 'admin/reports')
  await page.getByLabel('Date range').selectOption('7')
  await page.getByLabel('Category', { exact: true }).selectOption('Hostel & accommodation')
  for (const format of ['CSV', 'PDF']) {
    await page.getByRole('button', { name: 'Review ' + format + ' export' }).click()
    const report = page.getByRole('dialog')
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      report.getByRole('button', { name: 'Download ' + format }).click(),
    ])
    assert.equal(download.suggestedFilename(), 'smartresolve-demo-report.' + format.toLowerCase())
    const content = await readFile(await download.path(), 'utf8')
    assert.match(content, format === 'CSV' ? /^"Reference","Title"/ : /^%PDF-1.4/)
    assert.match(content, /Hostel & accommodation/)
    assert.match(content, /Water shortage/)
    assert.doesNotMatch(content, /Missing continuous assessment/)
    await page.keyboard.press('Escape')
    await report.waitFor({ state: 'hidden' })
  }
  await page.goto(url + 'platform/applications')
  await page.getByRole('button', { name: 'Open Westfield Polytechnic' }).click()
  await page.getByRole('button', { name: 'Preview Authorization letter' }).click()
  const letter = page.getByRole('dialog', { name: 'Authorization letter' })
  const image = letter.getByRole('img', { name: /Authorization letter for Westfield Polytechnic/ })
  await image.waitFor()
  await page.waitForFunction(() => {
    const preview = document.querySelector('img.sr-evidence-preview')
    return preview?.complete && preview.naturalWidth > 0
  })
  await letter.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('button', { name: 'Preview Institutional verification record' }).click()
  const verification = page.getByRole('dialog', { name: 'Institutional verification record' })
  await verification.getByRole('img', { name: /Institutional verification record for Westfield/ }).waitFor()
  await page.waitForFunction(() => {
    const preview = document.querySelector('img.sr-evidence-preview')
    return preview?.complete && preview.naturalWidth > 0 && preview.src.endsWith('verification-record-preview.svg')
  })
  const [evidenceFile] = await Promise.all([
    page.waitForEvent('download'),
    verification.getByRole('link', { name: 'Download sample PDF' }).click(),
  ])
  assert.match(await readFile(await evidenceFile.path(), 'utf8'), /^%PDF-1.4/)
  await verification.getByRole('button', { name: 'Close dialog' }).click()
  await page.getByRole('button', { name: 'Back to records' }).click()
  await page.getByRole('button', { name: 'Open Maplewood Secondary School' }).click()
  await page.getByRole('heading', { name: 'No evidence attached' }).waitFor()
  const auditRoutes = ['account-sign-in', 'register', 'student/overview', 'student/submit', 'officer/assigned', 'admin/settings', 'admin/sla', 'admin/reports', 'platform/applications']
  const axePath = join(env.RUNNER_TEMP, 'smartresolve-browser/node_modules/axe-core/axe.min.js')
  const auditPage = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await auditPage.goto(url)
  await auditPage.getByRole('heading', { level: 1 }).waitFor()
  assert.equal(await auditPage.getByLabel('Demo workspace').count(), 0)
  assert.equal(await auditPage.getByLabel('Theme').count(), 1)
  await auditPage.getByRole('link', { name: 'Skip to content' }).waitFor()
  await auditPage.keyboard.press('Tab')
  assert.equal(await auditPage.locator(':focus').innerText(), 'Skip to content')
  await auditPage.keyboard.press('Enter')
  assert.equal(await auditPage.locator(':focus').getAttribute('id'), 'sr-content')
  const violations = []
  for (const themeName of ['light', 'dark']) {
    await auditPage.getByLabel('Theme').selectOption(themeName)
    for (const route of auditRoutes) {
      await auditPage.goto(url + route)
      await auditPage.locator('.sr[data-route="' + route + '"][data-theme="' + themeName + '"]').waitFor()
      if (!(await auditPage.evaluate(() => Boolean(window.axe)))) await auditPage.addScriptTag({ path: axePath })
      const issues = await auditPage.evaluate(async () => {
        const result = await window.axe.run('.sr', { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })
        return result.violations.map(issue => ({ id: issue.id, nodes: issue.nodes.map(node => node.target) }))
      })
      if (issues.length) violations.push({ route, themeName, issues })
    }
  }
  assert.deepEqual(violations, [], 'Accessibility violations in the Phase A preview')
  globalThis.console.log('Axe accessibility checks passed for nine routes in light and dark themes')
  await auditPage.close()
  globalThis.console.log(routes.length + ' routes checked across five viewport sizes')
} finally {
  await browser.close()
}
