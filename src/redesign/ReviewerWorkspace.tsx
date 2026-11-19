import { useState } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './components'

const pages = [
  { key: 'overview', label: 'Overview', icon: 'grid' },
  { key: 'applications', label: 'Institution applications', icon: 'file' },
  { key: 'institutions', label: 'Institution directory', icon: 'building' },
] as const

export function ReviewerWorkspace({ counts, children }: { counts: { pending: number; approved: number; institutions: number }; children: ReactNode }) {
  const [page, setPage] = useState<(typeof pages)[number]['key']>('overview')
  const [open, setOpen] = useState(false)
  return <div className="sr-shell sr-reviewer-shell" data-view={page}>
    {open && <button type="button" className="sr-drawer-backdrop" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <aside className="sr-sidebar" data-open={open}>
      <div className="sr-sidebar-brand"><strong><Icon name="logo" /> SmartResolve</strong><button type="button" className="sr-icon sr-mobile-only" aria-label="Close reviewer navigation" onClick={() => setOpen(false)}><Icon name="close" /></button></div>
      <div className="sr-school"><span><Icon name="building" /></span><div><strong>Platform administration</strong><small>Platform Reviewer</small></div></div>
      <nav aria-label="Reviewer navigation">{pages.map(item =>
        <button className="sr-reviewer-nav-item" type="button" key={item.key} aria-current={page === item.key ? 'page' : undefined} onClick={() => { setPage(item.key); setOpen(false) }}>
          <Icon name={item.icon} size={18} />{item.label}
        </button>)}</nav>
    </aside>
    <div className="sr-workarea">
      <header className="sr-header">
        <button type="button" className="sr-icon sr-mobile-only" aria-label="Open reviewer navigation" aria-expanded={open} onClick={() => setOpen(true)}><Icon name="menu" /></button>
        <div className="sr-breadcrumb"><span>Platform Reviewer</span><Icon name="chevron" size={13} /><strong>{pages.find(item => item.key === page)?.label}</strong></div>
      </header>
      <div className="sr-dashboard">
        {page === 'overview' && <>
          <section className="sr-hero"><div className="sr-hero-content"><h2>Platform overview</h2><p>Track institution applications and manage approved schools.</p><button type="button" className="sr-button sr-hero-button" onClick={() => setPage('applications')}>Review applications<Icon name="arrow" size={18} /></button></div></section>
          <section className="sr-metrics" aria-label="Reviewer summary">
            <article className="sr-panel sr-metric"><Icon name="clock" /><p>Pending applications</p><strong>{counts.pending}</strong></article>
            <article className="sr-panel sr-metric"><Icon name="check" /><p>Approved applications</p><strong>{counts.approved}</strong></article>
            <article className="sr-panel sr-metric"><Icon name="building" /><p>Institutions</p><strong>{counts.institutions}</strong></article>
          </section>
        </>}
        <div className="sr-panel sr-section">{children}</div>
      </div>
    </div>
  </div>
}
