import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Glyph, RecordItem } from './model'

const paths: Record<Glyph | 'arrow' | 'menu' | 'search' | 'chevron' | 'sun' | 'close' | 'check' | 'upload' | 'logo' | 'home' | 'back' | 'moon' | 'monitor' | 'alert' | 'info' | 'download' | 'import', string> = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  file: 'M6 3h8l4 4v14H6z M14 3v5h4 M9 12h6 M9 16h6',
  plus: 'M12 5v14 M5 12h14',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  user: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2',
  shield: 'M12 22s7-3 7-9V5l-7-3-7 3v8c0 6 7 9 7 9 M9 12l2 2 4-4',
  people: 'M15 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M3 21v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2 M19 5a3 3 0 0 1 0 6 M21 15l2 3',
  building: 'M3 21h18 M5 21V8l7-5 7 5v13 M9 10h1 M14 10h1 M9 14h1 M14 14h1 M11 21v-3h2v3',
  chart: 'M3 3v18h18 M7 15l4-5 4 2 5-6',
  settings: 'M4 7h16 M4 12h16 M4 17h16 M8 4v6 M15 9v6 M9 14v6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 7v5l3 2',
  help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2 M12 17v.1',
  folder: 'M3 5h7l2 3h9v11H3z',
  home: 'M3 10l9-7 9 7 M5 9v11h5v-6h4v6h5V9',
  back: 'M20 12H4 M10 6l-6 6 6 6',
  moon: 'M20.5 14.2A9 9 0 0 1 9.8 3.5a9 9 0 1 0 10.7 10.7Z',
  monitor: 'M3 5h18v12H3z M12 17v4 M8 21h8',
  alert: 'M12 3 2.5 20h19L12 3Z M12 9v4 M12 16.5v.1',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 11v5 M12 8v.1',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 16v4h16v-4',
  import: 'M6 3h8l4 4v14H6z M14 3v5h4 M12 18v-7 M9 14l3-3 3 3',
  arrow: 'M4 12h15 M13 6l6 6-6 6',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  search: 'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0 M14 14l6 6',
  chevron: 'M9 5l7 7-7 7',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2',
  close: 'M5 5l14 14 M19 5L5 19',
  check: 'M5 12l4 4L19 6',
  upload: 'M12 16V4 M7 9l5-5 5 5 M4 16v4h16v-4',
  logo: 'M3 9l9-5 9 5-9 5-9-5 M7 11v5c3 2 7 2 10 0v-5 M21 10v5',
}

export function Icon({ name, size = 20 }: { name: keyof typeof paths; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={paths[name]} /></svg>
}

export function Brand() {
  return <a className="sr-brand" href="#/"><span><Icon name="logo" size={23} /></span>SmartResolve</a>
}

const statusIcons = { positive: 'check', danger: 'alert', warning: 'clock', info: 'info' } as const

export function Badge({ status }: { status: string }) {
  const tone = /resolved|closed|active|approved|operational|recorded|met target/i.test(status) && !/inactive/i.test(status) ? 'positive'
    : /urgent|suspended|overdue|completed late|escalated/i.test(status) ? 'danger'
      : /pending|review|waiting|evidence/i.test(status) ? 'warning' : 'info'
  return <span className="sr-badge" data-tone={tone}><Icon name={statusIcons[tone]} size={13} />{status}</span>
}

export function Empty({ title, text }: { title: string; text: string }) {
  return <div className="sr-empty"><Icon name="folder" size={28} /><h3>{title}</h3><p>{text}</p></div>
}

export function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const node = dialog.current
    node?.showModal()
    return () => node?.close()
  }, [])
  return <dialog ref={dialog} className="sr-dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="sr-panel-head"><h2 id={id}>{title}</h2><button className="sr-icon" aria-label="Close dialog" onClick={onClose}><Icon name="close" /></button></div>
    {children}
  </dialog>
}

export function Records({ rows, title = 'Records', onOpen, compact = false }: {
  rows: RecordItem[]
  title?: string
  onOpen: (row: RecordItem) => void
  compact?: boolean
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [since, setSince] = useState('')
  const [priority, setPriority] = useState('')
  const [sort, setSort] = useState('latest')
  const [page, setPage] = useState(0)
  const hasPriority = rows.some(row => row.priority)
  const availableStatuses = [...new Set(rows.map(row => row.status))]
  const availableCategories = [...new Set(rows.map(row => row.category))]
  const filtered = useMemo(() => rows.filter(row => {
    const q = query.trim().toLowerCase()
    return [row.title, row.id, row.category].some(value => value.toLowerCase().includes(q)) &&
      (!status || row.status === status) && (!category || row.category === category) && (!since || row.date >= since) && (!priority || row.priority === priority)
  }).sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : sort === 'oldest' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)), [rows, query, status, category, since, priority, sort])
  const size = compact ? 4 : 6
  const safePage = Math.min(page, Math.max(0, Math.ceil(filtered.length / size) - 1))
  const visible = filtered.slice(safePage * size, (safePage + 1) * size)
  return <section className="sr-panel sr-records">
    <div className="sr-panel-head"><div><h2>{title}</h2><p>{filtered.length} {filtered.length === 1 ? 'record' : 'records'}</p></div></div>
    {!compact && <div className="sr-filters">
      <label className="sr-search"><Icon name="search" size={17} /><input aria-label="Search records" placeholder="Search by name or reference" type="search" value={query} onChange={e => { setQuery(e.target.value); setPage(0) }} /></label>
      <label className="sr-visually-labeled"><span>Status</span><select aria-label="Filter status" value={status} onChange={e => { setStatus(e.target.value); setPage(0) }}><option value="">All statuses</option>{availableStatuses.map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="sr-visually-labeled"><span>Category</span><select aria-label="Filter category" value={category} onChange={e => { setCategory(e.target.value); setPage(0) }}><option value="">All categories</option>{availableCategories.map(value => <option key={value}>{value}</option>)}</select></label>
      {hasPriority && <label className="sr-visually-labeled"><span>Priority</span><select aria-label="Filter priority" value={priority} onChange={e => { setPriority(e.target.value); setPage(0) }}><option value="">All priorities</option><option>Urgent</option><option>Normal</option></select></label>}
      <label className="sr-visually-labeled"><span>From</span><input aria-label="From date" type="date" value={since} onChange={e => { setSince(e.target.value); setPage(0) }} /></label>
      <label className="sr-visually-labeled"><span>Sort</span><select aria-label="Sort records" value={sort} onChange={e => { setSort(e.target.value); setPage(0) }}><option value="latest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Name A–Z</option></select></label>
    </div>}
    {visible.length ? <table className="sr-table"><thead><tr><th scope="col">Reference & title</th><th scope="col">Category</th><th scope="col">Status</th><th scope="col">Updated</th><th scope="col"><span className="sr-only">Open</span></th></tr></thead>
      <tbody>{visible.map(row => <tr key={row.id}>
        <td><button className="sr-record-title" onClick={() => onOpen(row)}><strong>{row.title}</strong><small>{row.id}</small></button></td>
        <td>{row.category}</td><td><div className="sr-inline"><Badge status={row.status} />{row.priority === 'Urgent' && <Badge status={row.priority} />}</div></td><td><time dateTime={row.date}>{row.date}</time></td>
        <td><button className="sr-icon" aria-label={'Open ' + row.title} onClick={() => onOpen(row)}><Icon name="chevron" size={17} /></button></td>
      </tr>)}</tbody></table> : <Empty title="No matching records" text="Try another search, category or status." />}
    {!compact && <div className="sr-pagination"><span>{filtered.length ? safePage * size + 1 : 0}–{Math.min((safePage + 1) * size, filtered.length)} of {filtered.length}</span><div>
      <button className="sr-button sr-secondary" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}><Icon name="back" size={15} />Previous</button>
      <button className="sr-button sr-secondary" disabled={(safePage + 1) * size >= filtered.length} onClick={() => setPage(safePage + 1)}>Next<Icon name="arrow" size={15} /></button>
    </div></div>}
  </section>
}
