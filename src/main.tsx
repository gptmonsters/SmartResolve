import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { FormEvent } from 'react'
import { PublicSite } from './PublicSite'
import './styles.css'
import { DesignApp } from './redesign/App'

type Role = 'Student' | 'Institution Admin' | 'Officer'
type Screen = 'Dashboard' | 'Complaints' | 'New complaint' | 'Details'
type Complaint = { id: string; title: string; category: string; status: string; description: string; department?: string; priority?: string; privacy?: string }

const sample: Complaint[] = [
  { id: 'SR-DEMO-2026-000087', title: 'Water shortage in Hostel B', category: 'Hostel & Accommodation', status: 'Resolved', description: 'Students reported an interruption to the water supply in Hostel B.' },
  { id: 'SR-DEMO-2026-000086', title: 'Missing continuous assessment result', category: 'Examinations & Results', status: 'In Progress', description: 'The continuous assessment result is missing from the student portal.' },
  { id: 'SR-DEMO-2026-000085', title: 'Classroom projector not working', category: 'Facilities & Maintenance', status: 'In Review', description: 'The classroom projector does not display the connected laptop.' },
]
const stages = ['Pending', 'In Review', 'Assigned', 'In Progress', 'Resolved', 'Closed']
const categories = ['Academic Issues', 'Examinations & Results', 'Facilities & Maintenance', 'Hostel & Accommodation', 'Fees & Payments', 'Staff Conduct', 'Safety & Security', 'General Complaints']

function App() {
  const [role, setRole] = useState<Role>('Student')
  const [screen, setScreen] = useState<Screen>('Dashboard')
  const [complaints, setComplaints] = useState(sample)
  const [active, setActive] = useState<Complaint | null>(null)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState('')
  const [draft, setDraft] = useState<Complaint | null>(null)
  const [files, setFiles] = useState<string[]>([])
  const officerList = complaints.filter(item => item.status === 'In Progress' || item.status === 'Assigned')
  const visible = role === 'Officer' ? officerList : complaints
  const filtered = visible.filter(item => [item.id, item.title, item.category, item.status].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const nav: Screen[] = role === 'Student' ? ['Dashboard', 'New complaint', 'Complaints'] : ['Dashboard', 'Complaints']
  const metrics = [
    [role === 'Officer' ? 'My queue' : 'Complaints', visible.length, 'mint'],
    ...['In Review', 'In Progress', 'Resolved'].map((status, index) =>
      [status, visible.filter(item => item.status === status).length, ['amber', 'blue', 'green'][index]]),
  ]

  function go(next: Screen) {
    if (next !== 'New complaint') {
      setDraft(null)
      setFiles([])
    }
    setScreen(next)
    setNotice('')
    window.scrollTo(0, 0)
  }

  function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title') ?? '').trim()
    const description = String(form.get('description') ?? '').trim()
    if (!title || !description) {
      setNotice('Enter a title and description.')
      return
    }
    setNotice('')
    setDraft({
      id: 'SR-DEMO-2026-' + String(88 + complaints.length - sample.length).padStart(6, '0'),
      title,
      description,
      category: String(form.get('category')),
      department: String(form.get('department')),
      priority: String(form.get('priority')),
      privacy: String(form.get('privacy')),
      status: 'Pending',
    })
  }

  function submit() {
    if (!draft) return
    setComplaints(items => [draft, ...items])
    setDraft(null)
    setFiles([])
    go('Complaints')
    setNotice('Sample complaint added for this session.')
  }

  function complaintList(items: Complaint[]) {
    return <div className="complaint-list">
      {items.length === 0 && <p className="muted empty">No complaints match this view.</p>}
      {items.map(item => <button className="complaint" type="button" key={item.id} onClick={() => {
        setActive(item)
        go('Details')
      }}>
        <span className="document-icon" aria-hidden="true">▤</span>
        <span className="complaint-text"><small>{item.id}</small><strong>{item.title}</strong><span>{item.category}</span></span>
        <span className={'status ' + item.status.toLowerCase().replaceAll(' ', '-')}>{item.status}</span>
        <span className="chevron" aria-hidden="true">›</span>
      </button>)}
    </div>
  }

  return <div className="layout">
    <aside className="sidebar">
      <div className="brand"><span aria-hidden="true">▰</span><div>SmartResolve<small>School Complaint &amp; Issue Management</small></div></div>
      <nav aria-label="Main navigation">{nav.map(item => <button key={item} type="button" aria-current={screen === item ? 'page' : undefined} onClick={() => go(item)}>
        <span aria-hidden="true">{item === 'Dashboard' ? '⌂' : item === 'Complaints' ? '▤' : '+'}</span>{item}
      </button>)}</nav>
    </aside>
    <main>
      <header className="topbar">
        <div><strong>Demo University</strong><small>UI preview · Sample data</small></div>
        <label>View as <select value={role} onChange={event => {
          setRole(event.target.value as Role)
          setQuery('')
          go('Dashboard')
        }}><option>Student</option><option>Institution Admin</option><option>Officer</option></select></label>
      </header>
      <div className="content">
        {notice && <p className="notice" role="status">{notice}</p>}
        {screen === 'Dashboard' && <>
          <section className="hero">
            <div><span className="eyebrow">{role}</span><h1>{role === 'Student' ? 'Student dashboard' : role === 'Officer' ? 'Complaints officer' : 'Institution dashboard'}</h1>
            <p>{role === 'Student' ? 'Report issues and track the progress of your complaints.' : role === 'Officer' ? 'Review assigned complaints and follow their progress.' : 'Monitor complaint activity across your institution.'}</p></div>
            {role === 'Student' && <button className="primary" onClick={() => go('New complaint')}>＋ Submit a complaint</button>}
          </section>
          <section className="metrics" aria-label="Complaint totals">{metrics.map(([label, count, color]) =>
            <div className={'metric ' + color} key={label}><span className="metric-icon" aria-hidden="true">▤</span><div><span>{label}</span><strong>{count}</strong></div></div>)}</section>
          <div className="dashboard-grid">
            <section className="panel"><div className="section-title"><h2>{role === 'Officer' ? 'My queue' : 'Recent complaints'}</h2>
              <button className="link" onClick={() => go('Complaints')}>View all →</button></div>{complaintList(visible.slice(0, 4))}</section>
            <section className="panel"><div className="section-title"><h2>{role === 'Institution Admin' ? 'Complaints by category' : 'Recent activity'}</h2></div>
              {role === 'Institution Admin'
                ? categories.filter(category => visible.some(item => item.category === category)).map(category => {
                  const count = visible.filter(item => item.category === category).length
                  return <div className="activity" key={category}><strong>{category}</strong><progress aria-label={category} max={visible.length} value={count} /><small>{count} {count === 1 ? 'complaint' : 'complaints'}</small></div>
                })
                : visible.slice(0, 3).map(item => <div className="activity" key={item.id}><strong>{item.status}</strong><small>{item.title}</small></div>)}
            </section>
          </div>
        </>}
        {screen === 'Complaints' && <section className="panel screen-panel">
          <div className="section-title"><h1>{role === 'Officer' ? 'My queue' : 'Complaints'}</h1>{role === 'Student' && <button className="primary" onClick={() => go('New complaint')}>＋ New complaint</button>}</div>
          <label className="search">Search complaints<input type="search" placeholder="Tracking ID, title or status" value={query} onChange={event => setQuery(event.target.value)} /></label>
          {complaintList(filtered)}
        </section>}
        {screen === 'New complaint' && <section className="panel screen-panel form-panel">
          <button className="link" onClick={() => go('Dashboard')}>← Dashboard</button>
          <h1>Submit a complaint</h1>
          <form onSubmit={preview} hidden={draft !== null}>
            <label>Category<select name="category" required>{categories.map(category => <option key={category}>{category}</option>)}</select></label>
            <label>Title<input name="title" required placeholder="Summarize the issue" /></label>
            <label>Description<textarea name="description" rows={5} required placeholder="Describe what happened" /></label>
            <label>Department<select name="department"><option>Computer Science</option><option>Student Affairs</option><option>Other</option></select></label>
            <div className="form-row"><label>Suggested priority<select name="priority"><option>Normal</option><option>Urgent</option></select></label>
              <label>Confidentiality<select name="privacy"><option>Identified</option><option>Confidential</option></select></label></div>
            <label>Attachments (optional)<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple onChange={event => setFiles(Array.from(event.target.files ?? [], file => file.name))} /></label>
            {files.length > 0 && <small>{files.join(', ')}</small>}
            <button className="primary" type="submit">Preview complaint</button>
          </form>
          {draft && <div className="review"><h2>{draft.title}</h2><p>{draft.category} · {draft.department} · {draft.priority} · {draft.privacy}</p><p>{draft.description}</p><p className="muted">This preview keeps sample complaints in this browser tab. Attachments are not uploaded.</p>
            <div className="form-row"><button className="secondary" onClick={() => setDraft(null)}>Edit</button><button className="primary" onClick={submit}>Add sample complaint</button></div></div>}
        </section>}
        {screen === 'Details' && active && <section className="panel screen-panel">
          <button className="link" onClick={() => go('Complaints')}>← Complaints</button>
          <p className="muted">{active.id} · {active.category}</p>
          <h1>{active.title}</h1>
          <span className={'status ' + active.status.toLowerCase().replaceAll(' ', '-')}>{active.status}</span>
          {active.department && <p className="muted">{active.department} · {active.priority} · {active.privacy}</p>}
          <h2>Description</h2><p>{active.description}</p>
          <h2>Complaint progress</h2><ol className="timeline">{stages.map((stage, index) => <li className={index <= stages.indexOf(active.status) ? 'reached' : ''} key={stage}>{stage}</li>)}</ol>
        </section>}
      </div>
    </main>
  </div>
}

const root = document.getElementById('root')
if (!root) throw new Error('SmartResolve mount point is missing')
const reviewMode = new URLSearchParams(window.location.search).get('ui-review') === '1'
const production = window.location.origin === 'https://smart-resolve-omega.vercel.app'
createRoot(root).render(<StrictMode>{production || reviewMode ? <DesignApp reviewMode={reviewMode} /> : <PublicSite preview={<App />} />}</StrictMode>)
