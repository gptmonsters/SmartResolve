import { useState } from 'react'
import type { ReactNode } from 'react'
import { Brand, Icon } from './components'
import type { Screen } from './model'

type Session = { signOut: () => void; busy: boolean }

export function AdministrationShell({ title, context, pages, page, navigate, themeControl, session, openNavigationLabel, children }: {
  title: string; context: string; pages: Screen[]; page: string; navigate: (page: string) => void
  themeControl: ReactNode; session: Session; openNavigationLabel: string; children: ReactNode
}) {
  const [collapsed, setCollapsed] = useState(false)
  const [open, setOpen] = useState(false)
  return <div className="sr-shell sr-reviewer-shell" data-view={page} data-collapsed={collapsed}>
    {open && <button type="button" className="sr-drawer-backdrop" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <aside className="sr-sidebar" data-open={open}>
      <div className="sr-sidebar-brand"><Brand /><button type="button" className="sr-icon sr-mobile-only" aria-label="Close workspace navigation" onClick={() => setOpen(false)}><Icon name="close" /></button></div>
      <div className="sr-school"><span><Icon name="building" /></span><div><strong>{context}</strong><small>{title}</small></div></div>
      <nav aria-label={title + " navigation"}>{pages.map(item =>
        <button className="sr-reviewer-nav-item" type="button" key={item.key} aria-label={item.title} title={collapsed ? item.title : undefined} aria-current={page === item.key ? 'page' : undefined} onClick={() => { navigate(item.key); setOpen(false) }}>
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
        <button type="button" className="sr-icon sr-mobile-only" aria-label={openNavigationLabel} aria-expanded={open} onClick={() => setOpen(true)}><Icon name="menu" /></button>
        <div className="sr-breadcrumb"><span>{title}</span><Icon name="chevron" size={13} /><strong>{pages.find(item => item.key === page)?.title}</strong></div>
        <div className="sr-header-actions">{themeControl}</div>
      </header>

      <div className="sr-dashboard">{children}</div>
    </div>
  </div>
}
