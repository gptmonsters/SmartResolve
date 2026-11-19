import { useState } from 'react'
import { Badge, Dialog, Records } from './components'
import { complaints } from './model'
import type { RecordItem } from './model'

const snapshot = '2026-11-19T15:00:00+01:00'
const fixtures = [
  { complaint: complaints[0], target: 'Resolution', due: '2026-11-19T13:00:00+01:00', completed: null, escalated: '2026-11-19T13:15:00+01:00', team: 'Facilities lead' },
  { complaint: complaints[1], target: 'First response', due: '2026-11-19T16:00:00+01:00', completed: null, escalated: null, team: 'Examinations office' },
  { complaint: complaints[2], target: 'Resolution', due: '2026-11-18T17:00:00+01:00', completed: '2026-11-18T16:00:00+01:00', escalated: null, team: 'Library services' },
  { complaint: complaints[3], target: 'First response', due: '2026-11-19T12:00:00+01:00', completed: '2026-11-19T13:00:00+01:00', escalated: '2026-11-19T12:15:00+01:00', team: 'Finance lead' },
]

const formatter = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' })
const formatTime = (date: string) => formatter.format(new Date(date))

const deadlines = fixtures.map(item => {
  const late = Date.parse(item.completed ?? snapshot) > Date.parse(item.due)
  const status = item.completed ? (late ? 'Completed late' : 'Met target') : (late ? 'Overdue' : 'On track')
  return { ...item, status }
})

export function SlaHistory() {
  const [view, setView] = useState<'deadlines' | 'escalations'>('deadlines')
  const [selected, setSelected] = useState<(typeof deadlines)[number] | null>(null)
  const records: RecordItem[] = deadlines.flatMap(item => {
    const timestamp = view === 'deadlines' ? item.due : item.escalated
    if (!timestamp) return []
    const label = view === 'deadlines' ? 'Due' : 'Escalated'
    return [{
      ...item.complaint,
      title: item.complaint.title + ' · ' + label + ' ' + formatTime(timestamp),
      category: item.target,
      status: view === 'deadlines' ? item.status : 'Escalated',
      date: timestamp.slice(0, 10),
    }]
  })
  return <section className="sr-stack" aria-label="SLA history">
    <div className="sr-panel sr-section">
      <h2>SLA history</h2>
      <p>Demo snapshot as of {formatTime(snapshot)} WAT. Open a record to see its target and escalation details.</p>
      <div className="sr-tabs" aria-label="SLA history views">
        <button type="button" className="sr-button" aria-pressed={view === 'deadlines'} onClick={() => setView('deadlines')}>Deadlines</button>
        <button type="button" className="sr-button" aria-pressed={view === 'escalations'} onClick={() => setView('escalations')}>Escalation history</button>
      </div>
    </div>
    <Records key={view} rows={records} title={view === 'deadlines' ? 'Complaint deadlines' : 'Escalated complaints'} onOpen={row => setSelected(deadlines.find(item => item.complaint.id === row.id) ?? null)} />
    {selected && <Dialog title="SLA record details" onClose={() => setSelected(null)}>
      <p>{selected.complaint.id} · {selected.complaint.title}</p>
      <Badge status={selected.status} />
      <dl className="sr-review">
        <div><dt>Target</dt><dd>{selected.target}</dd></div>
        <div><dt>Deadline</dt><dd>{formatTime(selected.due)} WAT</dd></div>
        <div><dt>Completed</dt><dd>{selected.completed ? formatTime(selected.completed) + ' WAT' : 'Awaiting completion'}</dd></div>
        <div><dt>Escalation</dt><dd>{selected.escalated ? formatTime(selected.escalated) + ' WAT · ' + selected.team : 'No escalation recorded'}</dd></div>
      </dl>
    </Dialog>}
  </section>
}
