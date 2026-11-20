import { useState } from 'react'
import type { ReactNode } from 'react'
import { InstitutionManager } from '../InstitutionManager'
import { AdministrationShell } from './AdministrationShell'
import { Empty, Icon } from './components'
import { roles } from './model'

type Management = Parameters<typeof InstitutionManager>[0]

const toolsPage = { key: 'management', title: 'All management tools', summary: 'Open the institution account management tools.', icon: 'settings' } as const
const pages = [...roles.admin.screens, toolsPage]

export function InstitutionWorkspace({ load, change, session, themeControl }: Pick<Management, 'load' | 'change'> & {
  session: { signOut: () => void; busy: boolean }; themeControl: ReactNode
}) {
  const [page, setPage] = useState('overview')
  const screen = pages.find(item => item.key === page)
  return <AdministrationShell title="Institution Admin" context="Institution workspace" pages={pages} page={page} navigate={setPage}
    themeControl={themeControl} session={session} openNavigationLabel="Open institution navigation">
    {page === 'overview' ? <section className="sr-hero">
      <div className="sr-hero-content"><span>WORKSPACE OVERVIEW</span><h1>Institution overview</h1><p>Manage students, staff and activation records.</p>
      <button className="sr-button sr-hero-button" type="button" onClick={() => setPage('students')}>Open student directory<Icon name="arrow" size={18} /></button></div>
      <div className="sr-hero-art" aria-hidden="true"><div /><div /><div /></div>
    </section> : <div className="sr-page-heading"><div><h1>{screen?.title}</h1><p>{screen?.summary}</p></div></div>}
    {page === 'students' || page === 'staff' || page === 'management'
      ? <div className="sr-panel sr-section"><InstitutionManager key={page} load={load} change={change} directory={page === 'management' ? undefined : page} /></div>
      : page !== 'overview' && <section className="sr-panel sr-section"><Empty title="No connected view yet" text="Open All management tools to use the institution tools currently available." /></section>}
  </AdministrationShell>
}
