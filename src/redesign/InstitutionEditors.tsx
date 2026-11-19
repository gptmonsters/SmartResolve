import { useState } from 'react'
import { Dialog, Icon } from './components'
import { readComplaintFields } from './complaintFields'
import type { ComplaintField } from './complaintFields'

const permissions = [
  { key: 'review', label: 'Review incoming complaints' },
  { key: 'assign', label: 'Assign and reassign complaints' },
  { key: 'update', label: 'Update assigned complaints' },
  { key: 'resolve', label: 'Propose a resolution' },
  { key: 'close', label: 'Review closure and reopening requests' },
  { key: 'directory', label: 'Manage the student and staff directory' },
]

export function RolePermissions() {
  const [role, setRole] = useState<'officer' | 'admin'>('officer')
  const [drafts, setDrafts] = useState({ officer: ['update', 'resolve'], admin: permissions.map(item => item.key) })
  const [reviewed, setReviewed] = useState(false)
  const selected = drafts[role]

  return <form className="sr-form" onSubmit={event => { event.preventDefault(); setReviewed(true) }}>
    <p className="sr-muted">Preview the permissions available to each role. Closure decisions stay with institution administrators.</p>
    <label className="sr-field">Institution role<select value={role} onChange={event => {
      setRole(event.target.value === 'admin' ? 'admin' : 'officer')
      setReviewed(false)
    }}><option value="officer">Complaints Officer</option><option value="admin">Institution Admin</option></select></label>
    <fieldset><legend>Permissions</legend><div className="sr-choice-grid">
      {permissions.map(({ key, label }) => {
        const locked = role === 'officer' && ['assign', 'close', 'directory'].includes(key)
        return <label key={key} className="sr-choice"><input type="checkbox" disabled={locked} checked={selected.includes(key)} onChange={event => {
          setDrafts({ ...drafts, [role]: event.target.checked ? [...selected, key] : selected.filter(item => item !== key) })
          setReviewed(false)
        }} />{label}{locked && <small>Admin only</small>}</label>
      })}
    </div></fieldset>
    <button className="sr-button sr-primary"><Icon name="shield" size={17} />Review permissions</button>
    {reviewed && <p role="status" className="sr-notice">{selected.length} permissions selected. This review did not change account access.</p>}
  </form>
}

export function ComplaintFieldsEditor() {
  const [fields, setFields] = useState(readComplaintFields)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [fieldToDelete, setFieldToDelete] = useState<ComplaintField | null>(null)
  function update(id: string, patch: Partial<ComplaintField>) {
    setFields(current => current.map(field => field.id === id ? { ...field, ...patch } : field))
    setMessage('')
  }
  return <><form className="sr-form" onSubmit={event => {
    event.preventDefault()
    const clean = fields.map(field => ({ ...field, label: field.label.trim() }))
    if (clean.some(field => !field.label) || new Set(clean.map(field => field.label.toLowerCase())).size !== clean.length) {
      setError('Enter a different label for every field.')
      return
    }
    try {
      sessionStorage.setItem('smartresolve-demo-complaint-fields', JSON.stringify(clean))
      setError('')
      setMessage('Updated this browser tab’s demo complaint form.')
    } catch {
      setError('This browser could not store the demo fields.')
    }
  }}>
    <p className="sr-muted">Configure additional fields, then open Student → Submit a complaint in this tab to try them.</p>
    {fields.map((field, index) => <fieldset className="sr-section" key={field.id}>
      <legend>Field {index + 1}</legend>
      <div className="sr-form-grid">
        <label className="sr-field">Field label<input required maxLength={60} value={field.label} onChange={event => update(field.id, { label: event.target.value })} /></label>
        <label className="sr-field">Field type<select value={field.type} onChange={event => update(field.id, { type: event.target.value === 'textarea' ? 'textarea' : 'text' })}>
          <option value="text">Short text</option><option value="textarea">Long text</option>
        </select></label>
      </div>
      <div className="sr-inline">
        <label className="sr-choice"><input type="checkbox" checked={field.required} onChange={event => update(field.id, { required: event.target.checked })} />Required</label>
        <button className="sr-button sr-secondary" type="button" onClick={() => setFieldToDelete(field)}>Delete field {index + 1}</button>
      </div>
    </fieldset>)}
    <div className="sr-inline">
      <button className="sr-button sr-secondary" type="button" disabled={fields.length >= 8} onClick={() => {
        setFields(current => [...current, { id: crypto.randomUUID(), label: '', type: 'text', required: false }])
        setMessage('')
      }}><Icon name="plus" size={17} />Add field</button>
      <button className="sr-button sr-primary">Apply to demo form</button>
    </div>
    {error && <p className="sr-error" role="alert">{error}</p>}
    {message && <p className="sr-notice" role="status">{message}</p>}
  </form>
    {fieldToDelete && <Dialog title="Delete complaint field?" onClose={() => setFieldToDelete(null)}>
      <p>{fieldToDelete.label.trim() || 'This field'} will be removed from the draft. Apply the changes to remove it from the demo complaint form in this tab.</p>
      <div className="sr-inline">
        <button type="button" className="sr-button sr-secondary" onClick={() => setFieldToDelete(null)}>Cancel</button>
        <button type="button" className="sr-button sr-primary" onClick={() => {
          setFields(current => current.filter(field => field.id !== fieldToDelete.id))
          setFieldToDelete(null)
          setError('')
          setMessage('Field removed from the draft. Apply to update the demo form.')
        }}>Confirm deletion</button>
      </div>
    </Dialog>}
  </>
}
