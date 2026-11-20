import { useEffect, useRef, useState } from 'react'
import { Badge, Dialog, Icon } from './redesign/components'
import type { FormEvent } from 'react'

type Entry = { full_name: string; email: string; matric?: string; role: string; unit_id?: string }
type Enrollment = Entry & { id: string; account_id: string | null; activated_at: string | null; expires_at: string }
type Unit = { id: string; name: string; unit_type: string }
type Workspace = {
  role: string
  enrollments: Enrollment[]
  units: Unit[]
  categories: { id: string; name: string }[]
  permissions: { account_id: string; permission_code: string }[]
}
const unitTypes = ['school', 'faculty', 'department', 'programme', 'level', 'section', 'class', 'arm']
const sections = [
  { id: 'add', title: 'Add student or staff', description: 'Register one person and assign their role.' },
  { id: 'import', title: 'Import students', description: 'Review and upload a student CSV.' },
  { id: 'enrollments', title: 'Enrollments', description: 'Check activation status, edit pending records or send an invitation.' },
  { id: 'permissions', title: 'Admin permissions', description: 'Grant or revoke access for activated admins.' },
  { id: 'units', title: 'Organization units', description: 'Set up departments, classes and other units.' },
  { id: 'categories', title: 'Complaint categories', description: 'Add categories for reporting issues.' },
] as const

type Section = (typeof sections)[number]['id']

const permissions = ['manage_accounts', 'review_complaints', 'assign_complaints', 'approve_closure']

function csvPreview(source: string): { entries: Entry[]; errors: string[] } {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const text = source.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n').replaceAll('\r','\n')
  for (let index = 0; index < text.length; index++) {
    const character = text[index]
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        cell += '"'
        index++
      } else {
        quoted = !quoted
      }
    } else if (!quoted && (character === ',' || character === '\n')) {
      row.push(cell.trim())
      cell = ''
      if (character === '\n') {
        rows.push(row)
        row = []
      }
    } else {
      cell += character
    }
  }
  if (quoted) return { entries: [], errors: ['A quoted field is missing its closing quote.'] }
  rows.push([...row, cell.trim()])
  const headers = rows.shift()?.map(header => header.toLowerCase())
  if (headers?.join(',') !== 'full_name,email,matric') {
    return { entries: [], errors: ['Use the CSV header full_name,email,matric in that order.'] }
  }

  const entries: Entry[] = []
  const errors: string[] = []
  const emailSeen = new Set<string>()
  const matricSeen = new Set<string>()
  rows.forEach((values, index) => {
    if (!values.some(Boolean)) return
    const [full_name, rawEmail, rawMatric] = values
    const email = rawEmail?.toLowerCase()
    const matric = rawMatric?.toLowerCase()
    if (values.length !== 3 || full_name.length < 2 || full_name.length > 160 ||
      !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254 ||
      !matric || matric.length > 80) {
      errors.push(`Record ${index + 2}: check the name, email and matric number.`)
    } else if (emailSeen.has(email) || matricSeen.has(matric)) {
      errors.push(`Record ${index + 2}: duplicate email or matric number in the file.`)
    } else {
      entries.push({ full_name, email, matric, role: 'student' })
      emailSeen.add(email)
      matricSeen.add(matric)
    }
  })
  if (entries.length < 1 || entries.length > 100) errors.push('Provide between 1 and 100 students per batch.')
  return { entries, errors }
}

export function InstitutionManager({ load, change, directory, fixedSection }: {
  directory?: 'students' | 'staff'
  fixedSection?: 'units' | 'categories'
  load: () => Promise<Workspace>
  change: (action: string, form: FormData) => Promise<unknown>
}) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [busy, setBusy] = useState(true)
  const [message, setMessage] = useState('')
  const [categoryToRemove, setCategoryToRemove] = useState<Workspace['categories'][number] | null>(null)
  const [selectedSection, setSection] = useState<Section | null>(null)
  const section = fixedSection ?? selectedSection
  const heading = useRef<HTMLHeadingElement>(null)
  const openSection = useRef<HTMLButtonElement | null>(null)
  const [role, setRole] = useState(directory === 'staff' ? 'officer' : 'student')
  const [preview, setPreview] = useState<ReturnType<typeof csvPreview> | null>(null)

  useEffect(() => {
    let current = true
    load().then(result => {
      if (current) setWorkspace(result)
    }).catch(() => {
      if (current) setMessage('Account management is unavailable for this account.')
    }).finally(() => {
      if (current) setBusy(false)
    })
    return () => { current = false }
  }, [load])

  useEffect(() => {
    if (section) heading.current?.focus()
    else openSection.current?.focus()
  }, [section])

  function closeSection() {
    setMessage('')
    setPreview(null)
    setSection(null)
  }

  async function save(action: string, form: FormData, onSuccess?: () => void) {
    setBusy(true)
    setMessage('')
    try {
      await change(action, form)
      onSuccess?.()
      setMessage(action === 'invite-staff' ? 'Invitation sent.' : action === 'remove-category' ? 'Category removed.' : 'Saved.')
      try { setWorkspace(await load()) } catch { setMessage('Saved. Reload this page to see the updated records.') }
    } catch (error) {
      if (action === 'invite-staff') {
        setMessage(error instanceof Error && error.cause === 409
          ? 'This email already has an account. Ask the staff member to sign in on the activation page.'
          : 'Could not send the invitation. Check that enrollment is current and wait before retrying.')
        return
      }
      setMessage(error instanceof Error && error.cause === 409
        ? 'A duplicate record exists. Check emails, matric numbers, or names.'
        : 'Could not save these changes. Check the values and your institution permissions.')
    } finally {
      setBusy(false)
    }
  }

  function provision(entries: Entry[], onSuccess?: () => void) {
    const form = new FormData()
    form.set('entries', JSON.stringify(entries))
    void save('provision', form, onSuccess)
  }

  function submitProvision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const target = event.currentTarget
    const form = new FormData(target)
    const unit = String(form.get('unit_id') ?? '')
    provision([{
      full_name: String(form.get('full_name')),
      email: String(form.get('email')),
      matric: role === 'student' ? String(form.get('matric')) : undefined,
      role, unit_id: unit || undefined,
    }], () => target.reset())
  }

  function submit(action: string, event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const target = event.currentTarget
    void save(action, new FormData(target), () => target.reset())
  }

  const currentSection = sections.find(item => item.id === section)
  const enrollments = workspace?.enrollments.filter(item => !directory || (directory === 'students' ? item.role === 'student' : item.role !== 'student')) ?? []
  const directoryTitle = directory === 'students' ? 'Students' : 'Staff & permissions'

  return <section className="institution-manager" aria-label="Institution management">
    {!section && <h2>{directory ? directoryTitle : "Manage institution accounts"}</h2>}
    {busy && !workspace && <p role="status">Loading institution records…</p>}
    {message && <p className="public-state" role="status">{message}</p>}
    {workspace && <>
      {!section && directory && <>
        <div className="sr-inline">
          <button type="button" className="sr-button sr-primary" onClick={event => { openSection.current = event.currentTarget; setSection('add'); setMessage('') }}>
            <Icon name="plus" size={17} />{directory === 'students' ? 'Add student' : 'Add staff'}
          </button>
          {directory === 'students' && <button type="button" className="sr-button sr-secondary" onClick={event => { openSection.current = event.currentTarget; setSection('import'); setMessage('') }}>Import CSV</button>}
          {directory === 'staff' && workspace.role === 'first_admin' && <button type="button" className="sr-button sr-secondary" onClick={event => { openSection.current = event.currentTarget; setSection('permissions'); setMessage('') }}>Admin permissions</button>}
        </div>
      </>}
      {!section && !directory && <div className="management-grid">
        {sections.filter(item => item.id !== 'permissions' || workspace.role === 'first_admin').map(item => (
          <button type="button" className="management-card" key={item.id}
            onClick={event => {
              openSection.current = event.currentTarget
              setMessage('')
              setSection(item.id)
            }}
            ref={element => {
              if (element && openSection.current?.dataset.section === item.id) openSection.current = element
            }}
            data-section={item.id}>
            <strong>{item.title}</strong>
            <span>{item.description}</span>
            <span className="management-card-arrow" aria-hidden="true">→</span>
          </button>
        ))}
      </div>}
      {(currentSection || (directory && !section)) && <div className="management-panel">
        {currentSection && <>
          {!fixedSection && <button type="button" className="link management-back" disabled={busy} onClick={closeSection}>{directory ? 'Back to directory' : '← Back to management'}</button>}
          <h2 tabIndex={-1} ref={heading}>{directory && section === 'add' ? (directory === 'students' ? 'Add student' : 'Add staff') : currentSection.title}</h2>
        </>}
        {section === 'add' && <form onSubmit={submitProvision}>
        {directory !== 'students' && <label>Role<select value={role} onChange={event => setRole(event.target.value)}>
          {!directory && <option value="student">Student</option>}<option value="officer">Complaints Officer</option>
          {workspace.role === 'first_admin' && <option value="admin">Institution Admin</option>}
        </select></label>}
        <label>Full name<input name="full_name" minLength={2} maxLength={160} required /></label>
        <label>Email<input name="email" type="email" maxLength={254} required /></label>
        {role === 'student' && <label>Matric number<input name="matric" maxLength={80} required /></label>}
        <label>Organization unit<select name="unit_id"><option value="">None</option>{workspace.units.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <button className="public-button" disabled={busy}>Save enrollment</button>
      </form>}
      {section === 'import' && <>
      <label>CSV file<input type="file" accept=".csv,text/csv" disabled={busy} onChange={async event => {
        const file = event.target.files?.[0]
        setPreview(null)
        if (!file) return
        if (file.size > 131072) {
          setPreview({ entries: [], errors: ['The CSV must be 128 KB or smaller.'] })
          return
        }
        try { setPreview(csvPreview(await file.text())) } catch {
          setPreview({ entries: [], errors: ['The CSV file could not be read.'] })
        }
      }} /></label>
      <p>Each record needs <code>full_name,email,matric</code>.</p>
      {preview && <>
        {preview.errors.length > 0 && <ul>{preview.errors.map(error => <li key={error}>{error}</li>)}</ul>}
        {preview.entries.length > 0 && <details open><summary>{preview.entries.length} valid records</summary>
          <ul>{preview.entries.map(entry => <li key={entry.email}>{entry.full_name} · {entry.email} · {entry.matric}</li>)}</ul>
        </details>}
        <button type="button" className="public-button" disabled={busy || preview.errors.length > 0}
          onClick={() => provision(preview.entries, () => setPreview(null))}>Import students</button>
      </>}
      </>}
      {(section === 'enrollments' || (directory && !section)) && <>
      {enrollments.length === 0 && <p className="muted">No enrollments yet.</p>}
      <ul>{enrollments.map(item => {
        const expired = new Date(item.expires_at).getTime() <= Date.now()
        return <li className="application-entry" key={item.id}>
          <strong>{item.full_name}</strong> · {item.email} · {item.role} · <Badge status={item.activated_at ? 'Active' : expired ? 'Expired' : 'Awaiting activation'} />
          {!item.activated_at && (item.role !== 'admin' || workspace.role === 'first_admin') && <details>
            <summary>Manage pending enrollment</summary>
            <form key={item.email + item.full_name} onSubmit={event => submit('update-enrollment', event)}>
              <input type="hidden" name="enrollmentId" value={item.id} />
              <label>Full name<input name="name" defaultValue={item.full_name} minLength={2} maxLength={160} required /></label>
              <label>Email<input name="email" type="email" defaultValue={item.email} maxLength={254} required /></label>
              <button className="public-button" disabled={busy}>Save details</button>
            </form>
            <button type="button" className="link" disabled={busy} onClick={() => {
              const form = new FormData()
              form.set('enrollmentId', item.id)
              void save('renew-enrollment', form)
            }}>Renew activation for 7 days</button>
            {item.role !== 'student' && <button type="button" className="link" disabled={busy || expired} onClick={() => {
              const form = new FormData()
              form.set('enrollmentId', item.id)
              void save('invite-staff', form)
            }}>Send staff invitation</button>}
          </details>}
        </li>
      })}</ul>
      </>}
      {section === 'permissions' && workspace.role === 'first_admin' && <>
        {!workspace.enrollments.some(item => item.role === 'admin' && item.account_id) && <p className="muted">There are no activated admins to manage yet.</p>}
        {workspace.enrollments.filter(item => item.role === 'admin' && item.account_id).map(item => <form key={item.id} onSubmit={event => submit('account-permission', event)}>
          <input type="hidden" name="accountId" value={item.account_id ?? ''} />
          <p>{item.full_name} · {workspace.permissions.filter(permission => permission.account_id === item.account_id).map(permission => permission.permission_code.replaceAll('_',' ')).join(', ') || 'No delegated permissions'}</p>
          <label>Permission<select name="permission">{permissions.map(permission => <option key={permission} value={permission}>{permission.replaceAll('_',' ')}</option>)}</select></label>
          <label>Change<select name="enabled"><option value="true">Grant</option><option value="false">Revoke</option></select></label>
          <button className="public-button" disabled={busy}>Save permission</button>
        </form>)}
      </>}
      {section === 'units' && <>
      {workspace.units.length === 0 && <p className="muted">No organization units yet.</p>}
      <ul>{workspace.units.map(item => <li key={item.id}>{item.name} · {item.unit_type}</li>)}</ul>
      <form onSubmit={event => submit('create-unit', event)}>
        <label>Unit name<input name="name" minLength={2} maxLength={160} required /></label>
        <label>Type<select name="type">{unitTypes.map(type => <option key={type}>{type}</option>)}</select></label>
        <label>Parent unit<select name="parentId"><option value="">None</option>{workspace.units.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <button className="public-button" disabled={busy}>Add unit</button>
      </form>
      </>}
      {section === 'categories' && <>
      {workspace.categories.length === 0 && <p className="muted">No complaint categories yet.</p>}
      {workspace.categories.length > 0 && <ul className="sr-category-list">{workspace.categories.map(item => <li className="sr-category-card" key={item.id}>
        <span className="sr-feature-icon"><Icon name="folder" size={18} /></span>
        <strong>{item.name}</strong>
        <button type="button" className="sr-button sr-secondary" disabled={busy} aria-label={'Remove ' + item.name} onClick={() => setCategoryToRemove(item)}>Remove</button>
      </li>)}</ul>}
      <form onSubmit={event => submit('create-category', event)}>
        <label>Category name<input name="name" minLength={2} maxLength={160} required /></label>
        <button className="public-button" disabled={busy}>Add category</button>
      </form>
      {categoryToRemove && <Dialog title="Remove complaint category?" onClose={() => { if (!busy) setCategoryToRemove(null) }}>
        <p>Remove {categoryToRemove.name} from new complaints? Existing complaints will keep this category.</p>
        <div className="sr-inline">
          <button type="button" className="sr-button sr-secondary" disabled={busy} onClick={() => setCategoryToRemove(null)}>Cancel</button>
          <button type="button" className="sr-button sr-primary" disabled={busy} onClick={() => {
            const form = new FormData()
            form.set('categoryId', categoryToRemove.id)
            setCategoryToRemove(null)
            void save('remove-category', form, () => {
              setWorkspace(current => current ? { ...current, categories: current.categories.filter(item => item.id !== categoryToRemove.id) } : current)
            })
          }}>Confirm removal</button>
        </div>
      </Dialog>}
      </>}
      </div>}
    </>}
  </section>
}
