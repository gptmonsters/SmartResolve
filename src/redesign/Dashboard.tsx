import { EvidenceViewer } from './EvidenceViewer'
import { downloadDemoReport } from './reportExport'
import type { ReportFormat } from './reportExport'
import { SlaHistory } from './SlaHistory'
import { ComplaintFieldsEditor, RolePermissions } from './InstitutionEditors'
import { useState } from 'react'
import { Badge, Dialog, Empty, Icon, Records } from './components'
import { DemoForm, Wizard } from './forms'
import { recordsFor, roles, stages } from './model'
import type { Glyph, RecordItem, Role, Screen } from './model'

const links: Record<Role, { href: string; text: string; table: string }> = {
  student: { href: 'submit', text: 'Submit a complaint', table: 'complaints' },
  officer: { href: 'assigned', text: 'Open assigned queue', table: 'assigned' },
  admin: { href: 'complaints', text: 'Review complaint queue', table: 'complaints' },
  platform: { href: 'applications', text: 'Review applications', table: 'applications' },
}

const metrics: Record<Role, { label: string; status?: string; icon: Glyph; tone: string }[]> = {
  student: [{ label: 'Total complaints', icon:'file', tone:'green' },{ label: 'Pending', status:'Pending', icon:'clock', tone:'amber' },{ label:'In progress',status:'In progress',icon:'settings',tone:'blue' },{ label:'Resolved',status:'Resolved',icon:'shield',tone:'green' },{label:'Closed',status:'Closed',icon:'folder',tone:'slate'}],
  officer: [{label:'Assigned queue',icon:'file',tone:'green'},{label:'Pending actions',status:'Assigned',icon:'clock',tone:'amber'},{label:'In progress',status:'In progress',icon:'settings',tone:'blue'},{label:'Urgent cases',status:'Urgent',icon:'bell',tone:'rose'},{label:'Resolved',status:'Resolved',icon:'folder',tone:'green'}],
  admin: [{label:'Total complaints',icon:'file',tone:'green'},{label:'Pending review',status:'In review',icon:'clock',tone:'amber'},{label:'In progress',status:'In progress',icon:'settings',tone:'blue'},{label:'Awaiting closure',status:'Resolved',icon:'folder',tone:'green'},{label:'Urgent',status:'Urgent',icon:'bell',tone:'rose'}],
  platform: [{label:'Institutions',icon:'building',tone:'green'},{label:'Pending applications',status:'Pending',icon:'clock',tone:'amber'},{label:'Active institutions',status:'Active',icon:'people',tone:'blue'},{label:'Suspended',status:'Suspended',icon:'shield',tone:'rose'}],
}

const settingsFields: Record<string, string[]> = {
  'Institution profile': ['Institution name','Support email','Location'],
  Branding: ['Display name','Primary brand color','Logo URL'],
  'Complaint settings': ['Reopening window (days)','Restricted category'],
  Notifications: ['Notification email','Email preferences'],
  'Service levels': ['Response target (hours)','Resolution target (hours)','Escalation contact'],
  'Data retention': ['Retention period (days)','Legal hold reason'],
  'Role permissions': ['Role name','Authorized permission'],
  'Account profile': ['Full name','Contact email'],
  'Password and MFA': ['Current password','New password'],
  'Platform settings': ['Platform name','Operations email'],
  'Feature flags': ['Flag name','Target institution'],
  Announcements: ['Announcement title','Message'],
  'Incident monitoring': ['Incident title','Description'],
}

function Chart({ rows, platform = false, live = false }: { rows: RecordItem[]; platform?: boolean; live?: boolean }) {
  const groups = platform ? ['Pending','Approved', live ? 'Rejected' : 'Needs evidence'] : stages
  const values = groups.map(label => rows.filter(row => row.status === label).length)
  const peak = Math.max(1, ...values)
  if (!values.some(Boolean)) return <Empty title="No chart data" text="The chart appears when records are available." />
  return <div role="img" aria-label={groups.map((label,i) => label + ' ' + values[i]).join(', ')} className="sr-bars">
    {groups.map((label,index) => <div className="sr-bar-column" key={label}>
      <div className="sr-bar-track"><div className="sr-bar" data-alt={index % 2 === 1} style={{height: values[index] ? (values[index] / peak) * 100 + '%' : '2%'}}><span>{values[index]}</span></div></div>
      <small>{label}</small>
    </div>)}
  </div>
}

function CategoryBreakdown({ rows }: { rows: RecordItem[] }) {
  const groups = [...new Set(rows.map(row => row.category))].map(category => ({ category, count: rows.filter(row => row.category === category).length })).sort((a,b) => b.count-a.count)
  if (!groups.length) return <Empty title="No categories" text="Category totals appear here when available." />
  return <div className="sr-breakdown">{groups.slice(0, 5).map(group => <div key={group.category}><div><span>{group.category}</span><strong>{group.count}</strong></div><progress max={rows.length} value={group.count} aria-label={group.category} /></div>)}</div>
}

export function Overview({ role, onOpen, live, onNavigate }: { role: Role; onOpen: (row: RecordItem) => void; live?: { applications: RecordItem[]; institutions: RecordItem[] }; onNavigate?: (page: string) => void }) {
  const link = links[role]
  const listing = live?.applications ?? recordsFor(role, link.table)
  const measure = role === 'platform' ? (live?.institutions ?? recordsFor(role, 'institutions')) : listing
  const dashboard = role === 'admin' ? 'Institution overview' : role === 'officer' ? 'Officer overview' : role === 'platform' ? 'Platform overview' : 'Student overview'
  return <>
    <section className="sr-hero">
      <div className="sr-hero-content"><span>WORKSPACE OVERVIEW</span><h1>{dashboard}</h1><p>{roles[role].screens[0].summary}</p>
      {onNavigate
        ? <button type="button" className="sr-button sr-hero-button" onClick={() => onNavigate(link.href)}>{link.text}<Icon name="arrow" size={18} /></button>
        : <a className="sr-button sr-hero-button" href={'#/' + role + '/' + link.href}>{link.text}<Icon name="arrow" size={18} /></a>}</div>
      <div className="sr-hero-art" aria-hidden="true"><div /><div /><div /></div>
    </section>
    <section className="sr-metrics" aria-label="Summary metrics">
      {metrics[role].map(metric => <article className="sr-panel sr-metric" key={metric.label}>
        <span className="sr-metric-icon" data-tone={metric.tone}><Icon name={metric.icon} size={18} /></span>
        <p>{metric.label}</p><strong>{metric.status ? (live && metric.status === 'Pending' ? listing : measure).filter(row => row.status === metric.status || row.priority === metric.status).length : measure.length}</strong>
      </article>)}
    </section>
    <div className="sr-chart-grid">
      <section className="sr-panel"><div className="sr-panel-head"><div><h2>{role === 'platform' ? 'Application pipeline' : 'Complaint status'}</h2><p>{live ? 'Distribution across the applications loaded' : 'Distribution across the current sample records'}</p></div><Icon name="chart" /></div><Chart rows={listing} platform={role === 'platform'} live={Boolean(live)} /></section>
      <section className="sr-panel"><div className="sr-panel-head"><div><h2>{role === 'platform' ? 'Institution types' : 'By category'}</h2><p>Most frequent categories</p></div></div><CategoryBreakdown rows={measure} /></section>
    </div>
    <div className="sr-activity-grid">
      <Records rows={listing} title={role === 'platform' ? 'Recent applications' : 'Recent complaints'} onOpen={onOpen} compact />
      <section className="sr-panel"><div className="sr-panel-head"><h2>Recent activity</h2></div>
        <ul className="sr-timeline">{listing.slice(0,3).map(row => <li key={row.id}><i /><div><strong>{row.status}</strong><p>{row.title}</p><small>{row.date}</small></div></li>)}</ul>
      </section>
    </div>
    {role === 'admin' && <div className="sr-metrics sr-extra-metrics">
      {['New complaints','Assigned','Overdue','Reopening requests','Average resolution','Student satisfaction'].map((label,index) => <article className="sr-panel sr-metric" key={label}><p>{label}</p><strong>{[listing.filter(item => item.status === 'Pending').length,listing.filter(item => item.status === 'Assigned').length,1,0,'3.2 days','4.2 / 5'][index]}</strong></article>)}
    </div>}
    {role === 'officer' && <section className="sr-panel sr-section"><h2>SLA warnings</h2><p>{listing.filter(item => item.priority === 'Urgent').length} sample urgent cases need attention.</p><a href="#/officer/assigned">View assigned complaints</a></section>}
    {role === 'platform' && <section className="sr-panel sr-section"><h2>Operational health</h2>{live
      ? <><p>Service health data is unavailable.</p><button type="button" className="sr-button sr-secondary" onClick={() => onNavigate?.('security')}>Review platform security</button></>
      : <><p><Badge status="Operational" /> Demonstration service status</p><a href="#/platform/security">Review platform security</a></>}</section>}
  </>
}

type DetailAction = { title: string; fields: string[] }

function actionsFor(role: Role, row: RecordItem): DetailAction[] {
  if (row.id.startsWith('SR-')) {
    if (role === 'student') return [
      { title: 'Write a message', fields: ['Message'] },
      ...(['Resolved','Closed'].includes(row.status) ? [{title:'Leave feedback',fields:['Rating (1–5)','Feedback note']},{title:'Request reopening',fields:['Reopening reason']}] : []),
    ]
    if (role === 'officer') return [{ title:'Add progress update',fields:['Status','Progress note'] },{ title:'Submit resolution',fields:['Resolution note'] },{ title:'Write a message',fields:['Message'] },{ title:'Add internal note',fields:['Internal note'] }]
    return [{ title:'Assign or reassign',fields:['Officer','Assignment reason'] },{ title:'Review closure',fields:['Decision','Closure reason'] },{ title:'Review reopening',fields:['Decision','Review reason'] }]
  }
  if (role === 'platform') {
    if (row.id.startsWith('APP-')) return [{title:'Approve application',fields:['Review note']},{title:'Reject application',fields:['Rejection reason']},{title:'Request additional evidence',fields:['Evidence requirements','Review note']}]
    if (row.id.startsWith('APL-')) return [{title:'Review appeal',fields:['Decision','Review reason']}]
    return [{title:'Schedule suspension',fields:['Effective date','Suspension reason']},{title:'Reactivate institution',fields:['Reactivation reason']}]
  }
  if (row.id.startsWith('NBU-')) return [
    {title:'Edit student',fields:['Full name','Matric number','Student email','Organization unit']},
    {title:row.status === 'Suspended' ? 'Reactivate student' : 'Suspend student',fields:['Change reason']},
  ]
  if (row.id.startsWith('STA-')) return [
    {title:'Edit staff details',fields:['Full name','Staff email']},
    {title:'Review role and permissions',fields:['Role','Permission scope','Change reason']},
    ...(row.status === 'Invited' ? [{title:'Review invitation resend',fields:['Staff email']}] : []),
  ]
  if (row.id.startsWith('UNIT-')) return [{title:'Edit organization unit',fields:['Unit name','Unit type','Parent unit']},{title:'Review unit deactivation',fields:['Change reason']}]
  if (row.id.startsWith('CAT-')) return [{title:'Edit complaint category',fields:['Category name','Ordering position','Sensitive routing']},{title:'Review category deactivation',fields:['Change reason']}]
  if (row.id.startsWith('SLA-') && row.status === 'Active') return [{title:'Edit SLA policy',fields:['Policy name','Response target','Resolution target','Escalation rule']}]
  return []
}

function Detail({ role, row, onBack }: { role: Role; row: RecordItem; onBack: () => void }) {
  const [action, setAction] = useState<DetailAction | null>(null)
  const [reviewed, setReviewed] = useState(false)
  const complaint = row.id.startsWith('SR-')
  const position = stages.findIndex(stage => stage === row.status)
  return <>
    <button className="sr-button sr-secondary" onClick={onBack}><Icon name="back" size={17} />Back to records</button>
    <section className="sr-panel sr-section sr-detail-head">
      <p className="sr-muted">{row.id} · {row.category}</p><h1>{row.title}</h1>
      <div className="sr-inline"><Badge status={row.status} />{row.priority && <Badge status={row.priority} />}{row.confidential && <Badge status="Confidential" />}</div>
      <p>{row.detail}</p><small>Last updated {row.date}</small>
    </section>
    {complaint && <div className="sr-chart-grid">
      <section className="sr-panel sr-section"><h2>Complaint progress</h2><ol className="sr-timeline">{stages.map((stage,index)=><li key={stage} data-current={index===position}><i /><div><strong>{stage}</strong><p>{index <= position ? 'Completed or current' : 'Not reached'}</p></div></li>)}</ol></section>
      <div className="sr-stack">
        <section className="sr-panel sr-section"><h2>Evidence and attachments</h2><Empty title="No attachments in this record" text="Authorized attachments will appear here." /></section>
        <section className="sr-panel sr-section"><h2>Messages and resolution</h2><p>{row.status === 'Closed' || row.status === 'Resolved' ? 'The assigned officer completed work and recorded a resolution.' : 'No resolution has been recorded for this sample case yet.'}</p>{row.confidential && <p className="sr-notice">Student identity is restricted for this complaint.</p>}</section>
      </div>
    </div>}
    {!complaint && role === 'platform' && <div className="sr-chart-grid">{row.id.startsWith('APP-') && <EvidenceViewer applicationId={row.id} />}<section className="sr-panel sr-section"><h2>Review history</h2><p>Latest sample status · {row.status}</p></section></div>}
    {actionsFor(role,row).length > 0 && <section className="sr-panel sr-section"><h2>Available actions</h2><div className="sr-inline">{actionsFor(role,row).map(item => <button key={item.title} className="sr-button sr-secondary" onClick={() => { setAction(item); setReviewed(false) }}>{item.title}</button>)}</div></section>}
    {action && <Dialog title={action.title} onClose={() => setAction(null)}>
      {reviewed ? <p className="sr-notice" role="status">Preview reviewed. This action did not change any server data.</p> : <><p className="sr-muted">Demonstration only. No real action is sent.</p><DemoForm fields={action.fields} onReview={() => setReviewed(true)} /></>}
    </Dialog>}
  </>
}

const createActions: Record<string, DetailAction> = {
  students: { title:'Add student',fields:['Full name','Matric number','Student email','Organization unit'] },
  staff: { title:'Invite staff',fields:['Full name','Staff email','Role','Permission scope'] },
  structure: { title:'Add organization unit',fields:['Unit name','Unit type','Parent unit'] },
  categories: { title:'Add complaint category',fields:['Category name','Ordering position','Sensitive routing'] },
  sla: { title:'Add SLA policy',fields:['Policy name','Response target','Resolution target','Escalation rule'] },
}

function Reports({ role }: { role: Role }) {
  const [range, setRange] = useState('30')
  const [department, setDepartment] = useState('')
  const [exportType, setExportType] = useState<ReportFormat | null>(null)
  const current = recordsFor(role, links[role].table)
  const cutoff = range === '7' ? '2026-11-13' : '2026-10-21'
  const rows = current.filter(row => row.date >= cutoff && (!department || row.category === department))
  return <>
    <section className="sr-panel sr-section"><div className="sr-form-grid">
      <label className="sr-field">Date range<select value={range} onChange={e => setRange(e.target.value)}><option value="30">Last 30 days</option><option value="7">Last 7 days</option></select></label>
      <label className="sr-field">{role === 'platform' ? 'Institution type' : 'Category'}<select aria-label={role === 'platform' ? 'Institution type' : 'Category'} value={department} onChange={e => setDepartment(e.target.value)}><option value="">All</option>{[...new Set(current.map(row => row.category))].map(value => <option key={value}>{value}</option>)}</select></label></div>
      <div className="sr-inline"><button className="sr-button sr-secondary" disabled={!rows.length} onClick={() => setExportType('CSV')}><Icon name="download" size={16} />Review CSV export</button><button className="sr-button sr-secondary" disabled={!rows.length} onClick={() => setExportType('PDF')}><Icon name="download" size={16} />Review PDF export</button></div>
    </section>
    <div className="sr-chart-grid"><section className="sr-panel sr-section"><h2>{role === 'platform' ? 'Onboarding outcomes' : 'Resolution outcomes'}</h2><Chart rows={rows} platform={role === 'platform'} /></section><section className="sr-panel sr-section"><h2>Category distribution</h2><CategoryBreakdown rows={rows} /></section></div>
    {role !== 'platform' && <section className="sr-panel sr-section"><h2>Performance indicators</h2><p>Officer performance, SLA compliance, reopen trends and student satisfaction will use authorized institutional data.</p></section>}
    {exportType && <Dialog title={'Review ' + exportType + ' export'} onClose={() => setExportType(null)}><p>{rows.length} demonstration records match the filters.</p>
      <p>Last {range} days · {department || 'All categories'} · Demo data only</p>
      <button className="sr-button sr-primary" type="button" onClick={() => downloadDemoReport(exportType, rows, 'Last ' + range + ' days | ' + (department || 'All categories'))}>
        <Icon name="download" size={16} />Download {exportType}
      </button></Dialog>}
  </>
}

function Settings({ groups, institution = false }: { groups: string[]; institution?: boolean }) {
  const [group, setGroup] = useState(groups[0])
  const [noted, setNoted] = useState(false)
  return <section className="sr-panel sr-section">
    <div className="sr-tabs" aria-label="Settings groups">{groups.map(name => <button className="sr-button" aria-pressed={name === group} key={name} onClick={() => { setGroup(name); setNoted(false) }}>{name}</button>)}</div>
    <h2>{group}</h2>
    {group === 'Custom complaint fields' ? <ComplaintFieldsEditor />
      : institution && group === 'Role permissions' ? <RolePermissions />
        : <DemoForm key={group} fields={settingsFields[group] ?? ['Description']} onReview={() => setNoted(true)} />}
    {noted && <p className="sr-notice" role="status">Changes reviewed in this demo. Settings were not saved to a server.</p>}
  </section>
}

export function Dashboard({ role, screen }: { role: Role; screen: Screen }) {
  const [row, setRow] = useState<RecordItem | null>(null)
  const [action, setAction] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  const [csv, setCsv] = useState(false)
  const key = screen.key
  if (row) return <Detail role={role} row={row} onBack={() => setRow(null)} />
  if (key === 'overview') return <Overview role={role} onOpen={setRow} />
  if (key === 'submit') return <><div className="sr-page-heading"><div><h1>{screen.title}</h1><p>{screen.summary}</p></div></div><Wizard kind="complaint" /></>
  const create = createActions[key]
  return <>
    <div className="sr-page-heading"><div><h1>{screen.title}</h1><p>{screen.summary}</p></div>
      {create && <div className="sr-inline"><button className="sr-button sr-primary" onClick={() => { setAction(true); setReviewed(false) }}><Icon name="plus" size={17} />{create.title}</button>
        {key === 'students' && <button className="sr-button sr-secondary" onClick={() => setCsv(!csv)}><Icon name={csv ? 'back' : 'import'} size={17} />{csv ? 'Back to directory' : 'Import CSV'}</button>}</div>}
    </div>
    {csv ? <Wizard kind="csv" /> : key === 'reports' ? <Reports role={role} />
      : key === 'profile' ? <Settings groups={['Account profile','Notifications']} />
        : key === 'settings' ? <Settings institution groups={['Institution profile','Branding','Complaint settings','Custom complaint fields','Notifications','Service levels','Data retention','Role permissions']} />
          : key === 'help' ? <section className="sr-panel sr-section"><h2>Support resources</h2><details><summary>When should I submit a complaint?</summary><p>Use your institution’s portal for academic, facilities, billing, or student services concerns.</p></details><details><summary>Who can see a confidential complaint?</summary><p>Only authorized reviewers can access protected identity information.</p></details><a className="sr-button sr-secondary" href="#/support">Public help and support</a></section>
            : key === 'security' && role !== 'platform' ? <Settings groups={['Password and MFA','Account profile']} />
              : <><Records rows={recordsFor(role,key)} onOpen={setRow} title={key === 'sla' ? 'SLA policies' : screen.title} />
                {key === 'sla' && <SlaHistory />}
                {key === 'operations' && <Settings groups={['Platform settings','Feature flags','Announcements','Incident monitoring']} />}
                {key === 'security' && role === 'platform' && <Settings groups={['Password and MFA','Role permissions']} />}</>}
    {create && action && <Dialog title={create.title} onClose={() => setAction(false)}>{reviewed ? <p className="sr-notice" role="status">This was a demonstration. No records were saved.</p> : <DemoForm fields={create.fields} onReview={() => setReviewed(true)} />}</Dialog>}
  </>
}
