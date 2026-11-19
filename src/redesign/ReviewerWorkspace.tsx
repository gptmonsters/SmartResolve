import { useState } from 'react'
import type { ReactNode } from 'react'
import { Overview } from './Dashboard'
import { roles } from './model'
import type { RecordItem } from './model'
import { Brand, Empty, Icon } from './components'

const pages = roles.platform.screens

export function ReviewerWorkspace({ data, children, themeControl, session }: { data: { applications: RecordItem[]; institutions: RecordItem[] }; children: ReactNode; themeControl: ReactNode; session: { signOut: () => void; busy: boolean } }) {
  const [page, setPage] = useState('overview')
  const [collapsed, setCollapsed] = useState(false)
  const [open, setOpen] = useState(false)
  return <div className="sr-shell sr-reviewer-shell" data-view={page} data-collapsed={collapsed}>
    {open && <button type="button" className="sr-drawer-backdrop" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <aside className="sr-sidebar" data-open={open}>
      <div className="sr-sidebar-brand"><Brand /><button type="button" className="sr-icon sr-mobile-only" aria-label="Close reviewer navigation" onClick={() => setOpen(false)}><Icon name="close" /></button></div>
      <div className="sr-school"><span><Icon name="building" /></span><div><strong>Platform administration</strong><small>Platform Reviewer</small></div></div>
      <nav aria-label="Reviewer navigation">{pages.map(item =>
        <button className="sr-reviewer-nav-item" type="button" key={item.key} aria-label={item.title} title={collapsed ? item.title : undefined} aria-current={page === item.key ? 'page' : undefined} onClick={() => { setPage(item.key); setOpen(false) }}>
          <Icon name={item.icon} size={18} /><span>{item.title}</span>
        </button>)}</nav>
      <div className="sr-sidebar-foot">
        <a href="#/support" aria-label="Help and support"><Icon name="help" size={18} /><span>Help and support</span></a>
        <button type="button" className="sr-reviewer-nav-item" aria-label="Sign out" title={collapsed ? 'Sign out' : undefined} disabled={session.busy} onClick={session.signOut}>
          <Icon name="arrow" size={18} /><span>Sign out</span>
        </button>
      </div>
    </aside>
    <div className="sr-workarea">
      <header className="sr-header">
        <button type="button" className="sr-icon sr-desktop-only" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setCollapsed(!collapsed)}><Icon name="menu" /></button>
        <button type="button" className="sr-icon sr-mobile-only" aria-label="Open reviewer navigation" aria-expanded={open} onClick={() => setOpen(true)}><Icon name="menu" /></button>
        <div className="sr-breadcrumb"><span>Platform Reviewer</span><Icon name="chevron" size={13} /><strong>{pages.find(item => item.key === page)?.title}</strong></div>
        <div className="sr-header-actions">{themeControl}</div>
      </header>
      <div className="sr-dashboard">
        {page === 'overview' && <Overview role="platform" live={data} onNavigate={setPage} onOpen={() => setPage('applications')} />}
        {['appeals', 'security', 'operations', 'reports'].includes(page) && <section className="sr-panel sr-section">
          <h2>{pages.find(item => item.key === page)?.title}</h2>
          <Empty title="No connected view yet" text={page === 'appeals' ? 'Open Institution directory to see submitted appeals.' : 'This part of the Reviewer workspace has no connected records yet.'} />
        </section>}
        <div className="sr-panel sr-section">{children}</div>
      </div>
    </div>
  </div>
}
