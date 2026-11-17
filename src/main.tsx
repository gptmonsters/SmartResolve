import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles.css'

const root = document.getElementById('root')

if (!root) {
  throw new Error('SmartResolve mount point is missing')
}

createRoot(root).render(
  <StrictMode>
    <main className="mx-auto max-w-3xl px-6 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">SmartResolve</h1>
      <p className="mt-4 max-w-xl text-lg">
        Complaint and issue management for educational institutions.
      </p>
    </main>
  </StrictMode>,
)
