import { useState } from 'react'
import { Wizard } from './forms'
import { Badge, Icon } from './components'

type Category = { id: string; name: string }
type Complaint = { id: string; tracking_id: string; title: string; status: string; confidential: boolean; complaint_categories: { name: string } | null }
type Request = (action: string, form: FormData) => Promise<unknown>

export function StudentComplaintForm({ request }: { request: Request }) {
  const [view, setView] = useState<'submit' | 'list'>('submit')
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function open() {
    setBusy(true)
    setError('')
    try {
      const result = await request('student-complaint-categories', new FormData()) as { categories: Category[] }
      setCategories(result.categories)
    } catch { setError('Could not load complaint categories. Try again.') }
    finally { setBusy(false) }
  }

  return <>
    <nav className="sr-tabs" aria-label="Student complaints">
      <button type="button" className="sr-button" aria-pressed={view === 'submit'} onClick={() => setView('submit')}>Submit complaint</button>
      <button type="button" className="sr-button" aria-pressed={view === 'list'} onClick={() => setView('list')}>My Complaints</button>
    </nav>
    {view === 'list' && <InstitutionComplaintQueue student request={request} />}
    <section aria-label="Submit complaint" hidden={view !== 'submit'}>
    {categories?.length ? <Wizard kind="complaint" connectedComplaint={{ categories, submit: async form => {
      const result = await request('submit-complaint', form) as { trackingId?: string }
      if (!result.trackingId) throw new Error('Missing tracking ID')
      return result.trackingId
    } }} /> : <div className="sr-panel sr-section">
      <h2>Submit a complaint</h2>
      {error && <p className="sr-error" role="alert">{error}</p>}
      {categories?.length === 0 && <p>No active complaint categories are available for your institution.</p>}
      <button type="button" className="sr-button sr-primary" disabled={busy} onClick={() => void open()}><Icon name="plus" size={18} />{categories ? 'Refresh categories' : 'Open complaint form'}</button>
    </div>}
    </section>
  </>
}

export function InstitutionComplaintQueue({ request, student = false }: { request: Request; student?: boolean }) {
  const [records, setRecords] = useState<Complaint[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function load() {
    setBusy(true)
    setError('')
    try {
      const result = await request(student ? 'student-complaints' : 'institution-complaints', new FormData()) as { complaints: Complaint[] }
      setRecords(result.complaints)
    } catch {
      setError(student ? 'Could not load your complaints. Try again.' : 'Could not load complaints. Confirm that you have complaint review permission and try again.')
    } finally { setBusy(false) }
  }
  return <section className="sr-panel sr-section" aria-label={student ? "My Complaints" : "Institution complaints"}>
    {student && <h2>My Complaints</h2>}
    <div className="sr-inline"><button type="button" className="sr-button sr-secondary" disabled={busy} onClick={() => void load()}>{records ? 'Refresh complaints' : 'Load complaints'}</button></div>
    {error && <p role="alert" className="sr-error">{error}</p>}
    {records?.length === 0 && <p>{student ? 'You have not submitted any complaints.' : 'No complaints have been submitted.'}</p>}
    {records && records.length > 0 && <ul className="sr-stack">{records.map(record => <li className="application-entry" key={record.id}>
      <h2>{record.title}</h2><p>{record.tracking_id} · {record.complaint_categories?.name ?? 'Category unavailable'}</p>
      <div className="sr-inline"><Badge status={record.status.replaceAll('_', ' ')} />{record.confidential && <Badge status="Confidential" />}</div>
    </li>)}</ul>}
  </section>
}
