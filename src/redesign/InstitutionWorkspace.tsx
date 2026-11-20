import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { InstitutionManager } from '../InstitutionManager'
import { InstitutionComplaintQueue } from './ConnectedComplaints'
import { AdministrationShell } from './AdministrationShell'
import { Empty, Icon } from './components'
import { roles } from './model'

type Management = Parameters<typeof InstitutionManager>[0]

const toolsPage = { key: 'management', title: 'All management tools', summary: 'Open the institution account management tools.', icon: 'settings' } as const
const pages = [...roles.admin.screens, toolsPage]

const enrollmentMetrics = [
  { key: 'students', label: 'Students', icon: 'people', tone: 'green' },
  { key: 'staff', label: 'Staff', icon: 'user', tone: 'blue' },
  { key: 'pending', label: 'Pending activation', icon: 'clock', tone: 'amber' },
  { key: 'active', label: 'Activated accounts', icon: 'shield', tone: 'green' },
] as const

export function InstitutionWorkspace({ load, change, session, themeControl }: Pick<Management, 'load' | 'change'> & {
  session: { signOut: () => void; busy: boolean }; themeControl: ReactNode
}) {
  const [page, setPage] = useState('overview')
  const [summary, setSummary] = useState<{
    counts: Record<(typeof enrollmentMetrics)[number]['key'], number> | null
    failed: boolean
  }>({ counts: null, failed: false })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (page !== 'overview') return
    let active = true
    load().then(({ enrollments }) => {
      if (!active) return
      const students = enrollments.filter(row => row.role === 'student').length
      setSummary({
        counts: {
          students, staff: enrollments.length - students,
          pending: enrollments.filter(row => !row.activated_at && Date.parse(row.expires_at) > Date.now()).length,
          active: enrollments.filter(row => row.activated_at).length,
        },
        failed: false,
      })
    }).catch(() => {
      if (active) setSummary({ counts: null, failed: true })
    })
    return () => { active = false }
  }, [page, load, attempt])

  const screen = pages.find(item => item.key === page)
  return <AdministrationShell title="Institution Admin" context="Institution workspace" pages={pages} page={page} navigate={setPage}
    themeControl={themeControl} session={session} openNavigationLabel="Open institution navigation">
    {page === 'overview' ? <><section className="sr-hero">
      <div className="sr-hero-content"><span>WORKSPACE OVERVIEW</span><h1>Institution overview</h1><p>Manage students, staff and activation records.</p>
      <button className="sr-button sr-hero-button" type="button" onClick={() => setPage('students')}>Open student directory<Icon name="arrow" size={18} /></button></div>
      <div className="sr-hero-art" aria-hidden="true"><div /><div /><div /></div>
    </section>
      {summary.failed && <div className="sr-panel sr-section">
        <p role="status">Institution totals could not be loaded.</p>
        <button type="button" className="sr-button sr-secondary" onClick={() => {
          setSummary({ counts: null, failed: false })
          setAttempt(value => value + 1)
        }}>Retry</button>
      </div>}
      <section className="sr-metrics" aria-label="Institution account summary" aria-busy={!summary.counts && !summary.failed}>
        {enrollmentMetrics.map(metric => <article className="sr-panel sr-metric" key={metric.key}>
          <span className="sr-metric-icon" data-tone={metric.tone}><Icon name={metric.icon} size={18} /></span>
          <p>{metric.label}</p><strong>{summary.counts?.[metric.key] ?? '—'}</strong>
        </article>)}
      </section>
      <section className="sr-panel sr-section">
        <h2>Complaint status</h2>
        <p>Pending, in-progress and resolved complaint totals will appear when complaint reporting is connected.</p>
      </section>
    </> : <div className="sr-page-heading"><div><h1>{screen?.title}</h1><p>{screen?.summary}</p></div></div>}
    {page === 'complaints' ? <InstitutionComplaintQueue request={change} /> : page === 'students' || page === 'staff' || page === 'management' || page === 'structure' || page === 'categories'
      ? <div className="sr-panel sr-section"><InstitutionManager key={page} load={load} change={change} directory={page === 'students' || page === 'staff' ? page : undefined} fixedSection={page === 'structure' ? 'units' : page === 'categories' ? 'categories' : undefined} /></div>
      : page !== 'overview' && <section className="sr-panel sr-section"><Empty title="No connected view yet" text="Open All management tools to use the institution tools currently available." /></section>}
  </AdministrationShell>
}
