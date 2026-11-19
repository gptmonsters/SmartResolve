import { useState } from 'react'
import { Dialog, Empty, Icon } from './components'

type Evidence = { title: string; path: string; type: 'Image' | 'PDF'; preview?: string }

const sampleEvidence: Record<string, Evidence[]> = {
  'APP-021': [
    { title: 'Authorization letter', path: '/demo-evidence/authorization-letter.svg', type: 'Image' },
    { title: 'Institutional verification record', path: '/demo-evidence/verification-record.pdf', type: 'PDF', preview: '/demo-evidence/verification-record-preview.svg' },
  ],
}

export function EvidenceViewer({ applicationId }: { applicationId: string }) {
  const [active, setActive] = useState<Evidence | null>(null)
  const files = sampleEvidence[applicationId] ?? []
  return <section className="sr-panel sr-section">
    <h2>Verification evidence</h2>
    {files.length ? <ul className="sr-evidence-list">
      {files.map(file => <li key={file.path}>
        <Icon name="file" size={21} />
        <div><strong>{file.title}</strong><small>Sample {file.type}</small></div>
        <button type="button" className="sr-button sr-secondary" aria-label={'Preview ' + file.title} onClick={() => setActive(file)}>Preview</button>
      </li>)}
    </ul> : <Empty title="No evidence attached" text="This sample application has no documents to preview." />}
    {active && <Dialog title={active.title} onClose={() => setActive(null)}>
      <p>Fictional document for demonstration.</p>
      <img className="sr-evidence-preview" src={active.preview ?? active.path}
        alt={active.title + ' for Westfield Polytechnic, reference APP-021'} />
      <a className="sr-button sr-secondary" href={active.path} download><Icon name="download" size={16} />Download sample {active.type}</a>
    </Dialog>}
  </section>
}
