export type ComplaintField = { id: string; label: string; type: 'text' | 'textarea'; required: boolean }

export function readComplaintFields(): ComplaintField[] {
  const initial: ComplaintField[] = [{ id: 'reference', label: 'Location or course reference', type: 'text', required: false }]
  try {
    const saved = sessionStorage.getItem('smartresolve-demo-complaint-fields')
    return saved ? JSON.parse(saved) : initial
  } catch {
    return initial
  }
}
