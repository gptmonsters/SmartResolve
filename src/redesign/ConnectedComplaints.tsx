import { useState } from 'react'
import { Badge, Icon } from './components'

type Category = { id: string; name: string }
type Complaint = { id: string; tracking_id: string; title: string; status: string; confidential: boolean; complaint_categories: { name: string } | null }
type Request = (action: string, form: FormData) => Promise<unknown>

export function StudentComplaintForm({ request }: { request: Request }) {
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [tracking, setTracking] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function open() {
    setBusy(true)
    setError('')
    try {
      const result = await request('student-complaint-categories', new FormData()) as { categories: Category[] }
      setCategories(result.categories)
      setTracking('')
    } catch { setError('Could not load complaint categories. Try again.') }
    finally { setBusy(false) }
  }

  return <section className="sr-panel sr-section" aria-label="Submit complaint">
    <h2>Submit a complaint</h2>
    {error && <p className="sr-error" role="alert">{error}</p>}
    {tracking && <p className="sr-notice" role="status">Complaint submitted. Tracking ID <strong>{tracking}</strong></p>}
    {(categories === null || tracking) && <button type="button" className="sr-button sr-primary" disabled={busy} onClick={() => void open()}><Icon name="plus" size={18} />{tracking ? 'Submit another complaint' : 'Open complaint form'}</button>}
    {categories?.length === 0 && <p>No active complaint categories are available for your institution.</p>}
    {categories && categories.length > 0 && !tracking && <form className="sr-form" onSubmit={async event => {
      event.preventDefault()
      if (busy) return
      const data = new FormData(event.currentTarget)
      setBusy(true)
      setError('')
      try {
        const result = await request('submit-complaint', data) as { trackingId?: string }
        if (!result.trackingId) throw new Error('Missing tracking ID')
        setTracking(result.trackingId)
      } catch { setError('Submission could not be confirmed. Contact your institution before sending the same complaint again.') }
      finally { setBusy(false) }
    }}>
      <label>Complaint category<select required name="categoryId" defaultValue=""><option value="" disabled>Select a category</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <label>Title<input required name="title" minLength={5} maxLength={150} /></label>
      <label>Description<textarea required name="description" minLength={20} maxLength={5000} /></label>
      <label>Privacy<select name="privacy"><option value="identified">Identified</option><option value="confidential">Confidential</option></select></label>
      <p>Confidential complaints restrict access to your identity.</p>
      <button className="sr-button sr-primary" disabled={busy}>Submit complaint</button>
    </form>}
  </section>
}

export function InstitutionComplaintQueue({ request }: { request: Request }) {
  const [records, setRecords] = useState<Complaint[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function load() {
    setBusy(true)
    setError('')
    try {
      const result = await request('institution-complaints', new FormData()) as { complaints: Complaint[] }
      setRecords(result.complaints)
    } catch {
      setError('Could not load complaints. Confirm that you have complaint review permission and try again.')
    } finally { setBusy(false) }
  }
  return <section className="sr-panel sr-section" aria-label="Institution complaints">
    <div className="sr-inline"><button type="button" className="sr-button sr-secondary" disabled={busy} onClick={() => void load()}>{records ? 'Refresh complaints' : 'Load complaints'}</button></div>
    {error && <p role="alert" className="sr-error">{error}</p>}
    {records?.length === 0 && <p>No complaints have been submitted.</p>}
    {records && records.length > 0 && <ul className="sr-stack">{records.map(record => <li className="application-entry" key={record.id}>
      <h2>{record.title}</h2><p>{record.tracking_id} · {record.complaint_categories?.name ?? 'Category unavailable'}</p>
      <div className="sr-inline"><Badge status={record.status.replaceAll('_', ' ')} />{record.confidential && <Badge status="Confidential" />}</div>
    </li>)}</ul>}
  </section>
}
