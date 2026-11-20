import { useState } from 'react'
import type { ReactNode } from 'react'
import { Overview } from './Dashboard'
import { roles } from './model'
import type { RecordItem } from './model'
import { Empty } from './components'
import { AdministrationShell } from './AdministrationShell'

const pages = roles.platform.screens

export function ReviewerWorkspace({ data, children, themeControl, session }: { data: { applications: RecordItem[]; institutions: RecordItem[] }; children: ReactNode; themeControl: ReactNode; session: { signOut: () => void; busy: boolean } }) {
  const [page, setPage] = useState('overview')
  return <AdministrationShell title="Reviewer" context="Platform administration" pages={pages} page={page} navigate={setPage}
    themeControl={themeControl} session={session} openNavigationLabel="Open reviewer navigation">
        {page === 'overview' && <Overview role="platform" live={data} onNavigate={setPage} onOpen={() => setPage('applications')} />}
        {['appeals', 'security', 'operations', 'reports'].includes(page) && <section className="sr-panel sr-section">
          <h2>{pages.find(item => item.key === page)?.title}</h2>
          <Empty title="No connected view yet" text={page === 'appeals' ? 'Open Institution directory to see submitted appeals.' : 'This part of the Reviewer workspace has no connected records yet.'} />
        </section>}
        <div className="sr-panel sr-section">{children}</div>
  </AdministrationShell>
}
