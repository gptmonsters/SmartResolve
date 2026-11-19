export type Role = 'student' | 'officer' | 'admin' | 'platform'
export type Theme = 'light' | 'dark' | 'system'
export type Glyph = 'grid' | 'file' | 'plus' | 'bell' | 'user' | 'shield' | 'people' | 'building' | 'chart' | 'settings' | 'clock' | 'help' | 'folder'
export type Status = 'Pending' | 'In review' | 'Assigned' | 'In progress' | 'Resolved' | 'Closed'
export type RecordItem = {
  id: string
  title: string
  category: string
  status: string
  date: string
  detail: string
  priority?: 'Urgent' | 'Normal'
  confidential?: boolean
  assigned?: boolean
}
export type Screen = { key: string; title: string; summary: string; icon: Glyph }

export const roles: Record<Role, { label: string; user: string; screens: Screen[] }> = {
  student: { label: 'Student', user: 'Amina Bello', screens: [
    { key: 'overview', title: 'Overview', summary: 'Follow the progress of your reported issues.', icon: 'grid' },
    { key: 'submit', title: 'Submit a complaint', summary: 'Report a concern to your institution.', icon: 'plus' },
    { key: 'complaints', title: 'My complaints', summary: 'Search and track the complaints you submitted.', icon: 'file' },
    { key: 'notifications', title: 'Notifications', summary: 'Updates on your complaints and account.', icon: 'bell' },
    { key: 'feedback', title: 'Feedback history', summary: 'See the feedback you shared about closed cases.', icon: 'chart' },
    { key: 'profile', title: 'Profile', summary: 'Your institutional account and contact details.', icon: 'user' },
    { key: 'security', title: 'Account security', summary: 'Manage your password, authenticator and sessions.', icon: 'shield' },
    { key: 'help', title: 'Help and support', summary: 'Find help with reporting, privacy, and tracking.', icon: 'help' },
  ] },
  officer: { label: 'Complaints Officer', user: 'Idris Musa', screens: [
    { key: 'overview', title: 'Overview', summary: 'Prioritize and manage your assigned workload.', icon: 'grid' },
    { key: 'assigned', title: 'Assigned complaints', summary: 'Review cases assigned to you and their response targets.', icon: 'file' },
    { key: 'history', title: 'Work history', summary: 'Track the cases you have resolved.', icon: 'clock' },
    { key: 'notifications', title: 'Notifications', summary: 'Assignment, escalation and resolution updates.', icon: 'bell' },
    { key: 'profile', title: 'Profile', summary: 'Your institutional role and contact details.', icon: 'user' },
    { key: 'security', title: 'Account security', summary: 'Manage your sign-in methods.', icon: 'shield' },
  ] },
  admin: { label: 'Institution Admin', user: 'Hauwa Ibrahim', screens: [
    { key: 'overview', title: 'Overview', summary: 'Monitor complaint activity across your institution.', icon: 'grid' },
    { key: 'complaints', title: 'Complaint management', summary: 'Triage, assign and review institution complaints.', icon: 'file' },
    { key: 'students', title: 'Students', summary: 'Manage your student directory and activation status.', icon: 'people' },
    { key: 'staff', title: 'Staff & permissions', summary: 'Invite staff and manage institution permissions.', icon: 'shield' },
    { key: 'structure', title: 'Institution structure', summary: 'Manage academic and operational units.', icon: 'building' },
    { key: 'categories', title: 'Complaint categories', summary: 'Organize the categories students can select.', icon: 'folder' },
    { key: 'sla', title: 'Service levels', summary: 'Monitor targets, escalations and overdue work.', icon: 'clock' },
    { key: 'reports', title: 'Reports & analytics', summary: 'Track resolution, volume and satisfaction over time.', icon: 'chart' },
    { key: 'settings', title: 'Institution settings', summary: 'Configure your institution and complaint workflows.', icon: 'settings' },
    { key: 'audit', title: 'Audit logs', summary: 'Review institutional administration events.', icon: 'shield' },
    { key: 'notifications', title: 'Notifications', summary: 'Review institutional notices and assignments.', icon: 'bell' },
  ] },
  platform: { label: 'Platform Super Admin', user: 'Zainab Sani', screens: [
    { key: 'overview', title: 'Overview', summary: 'Monitor onboarding, institution status and platform health.', icon: 'grid' },
    { key: 'applications', title: 'Institution applications', summary: 'Review submitted evidence and issue decisions.', icon: 'file' },
    { key: 'institutions', title: 'Institution directory', summary: 'Manage verification, suspension and reactivation.', icon: 'building' },
    { key: 'appeals', title: 'Appeals', summary: 'Review appeals submitted by institution administrators.', icon: 'folder' },
    { key: 'security', title: 'Platform security', summary: 'Review security events and administrative access.', icon: 'shield' },
    { key: 'operations', title: 'Platform operations', summary: 'Manage incidents, announcements and feature flags.', icon: 'settings' },
    { key: 'reports', title: 'Platform analytics', summary: 'Review aggregate institutions and onboarding trends.', icon: 'chart' },
  ] },
}

export const stages: Status[] = ['Pending', 'In review', 'Assigned', 'In progress', 'Resolved', 'Closed']
export const categories = ['Academic issues','Examinations & results','Facilities & maintenance','Hostel & accommodation','Fees & payments','Staff conduct','Safety & security','General complaints']

const issues = [
  ['Water shortage in Hostel B', 3, 'In progress', 'Urgent', true],
  ['Missing continuous assessment result', 1, 'In review', 'Normal', false],
  ['Library study lights need repair', 2, 'Resolved', 'Normal', true],
  ['Incorrect programme fee on portal', 4, 'Pending', 'Normal', false],
  ['Projector unavailable in Lecture Hall 3', 2, 'Closed', 'Normal', true],
  ['Timetable conflict for core modules', 0, 'Assigned', 'Normal', true],
  ['Access to student services portal', 7, 'Closed', 'Normal', false],
  ['Broken gate lighting at north entrance', 6, 'In progress', 'Urgent', true],
  ['Hostel laundry access', 3, 'Pending', 'Normal', false],
] as const

export const complaints: RecordItem[] = issues.map(([title, category, status, priority, assigned], index) => ({
  id: 'SR-NBU-2026-' + String(128 - index).padStart(6, '0'),
  title, category: categories[category], status, priority, assigned,
  date: '2026-11-' + String(19 - index).padStart(2, '0'),
  confidential: index === 1,
  detail: 'The student reported this issue through the institution portal and requested a review. The case record contains the relevant updates and evidence.',
}))

function item(id: string, title: string, category: string, status: string, detail: string): RecordItem {
  return { id, title, category, status, detail, date: '2026-11-18' }
}

export const records: Record<string, RecordItem[]> = {
  students: [item('NBU-24031','Amina Bello','Computer Science','Active','Year 2 · Verified student account'), item('NBU-24048','Maryam Yusuf','Engineering','Awaiting activation','Year 1 · Invitation pending'), item('NBU-24057','David James','Business Studies','Suspended','Year 3 · Access suspended')],
  staff: [item('STA-004','Idris Musa','Complaints Officer','Active','Facilities and maintenance queue'),item('STA-011','Hauwa Ibrahim','Institution Admin','Active','Institution access and resolution review'),item('STA-018','Fatima Garba','Complaints Officer','Invited','Invitation awaiting acceptance')],
  structure: [item('UNIT-01','Faculty of Computing','Faculty','Active','Parent: Northbridge University'),item('UNIT-02','Computer Science','Department','Active','Parent: Faculty of Computing'),item('UNIT-03','Year 2','Level','Active','Parent: Computer Science')],
  categories: categories.map((title,index)=>item('CAT-'+String(index+1).padStart(2,'0'),title,index>4 && index<7 ? 'Restricted routing' : 'Standard routing','Active','Visible in the relevant institution reporting form.')),
  sla: [item('SLA-01','Standard response','Normal priority','Active','Example target: first response within two working days.'),item('SLA-02','Urgent response','Urgent priority','Active','Example target: first response within two hours.'),item('SLA-03','Escalation history','Monitoring','Needs review','A case passed its example response target.')],
  feedback: [item('FB-01','Projector unavailable in Lecture Hall 3','Facilities & maintenance','4 / 5','The update was clear and the projector was repaired.')],
  notifications: [item('NT-01','Case progress updated','Complaint activity','Unread','The case timeline has a new update.'),item('NT-02','Weekly service summary','Institution notice','Read','Review the latest status for your workspace.')],
  audit: [item('EV-015','Case assigned','Case workflow','Recorded','Assignment to the facilities queue was recorded.'),item('EV-014','Staff invitation issued','Account management','Recorded','An authorized administrator initiated an invitation.')],
  applications: [item('APP-021','Westfield Polytechnic','Polytechnic','Pending','Official contact and proof of authority submitted for verification.'),item('APP-019','Northbridge University','University','Approved','Institution account was verified and approved.'),item('APP-016','Maplewood Secondary School','Secondary school','Needs evidence','A more recent letter of authority is required.')],
  institutions: [item('NBU','Northbridge University','University','Active','Verification approved · First Admin activated'),item('WST','Westfield Polytechnic','Polytechnic','Pending','Awaiting verification'),item('ELC','Evergreen Learning College','College','Suspended','Institution access is suspended pending review.')],
  appeals: [item('APL-001','Evergreen Learning College','Suspension appeal','Pending','The institution requests review of its remediation evidence.')],
  security: [item('SEC-015','Administrative sign-in','MFA','Recorded','A platform administrator completed multi-factor authentication.'),item('SEC-016','Repeated sign-in failures','Authentication','Needs review','Threshold alert for a demonstration account.')],
  operations: [item('OPS-005','Scheduled maintenance','Announcement','Pending','Maintenance window to be confirmed.'),item('OPS-006','New reporting workspace','Feature flag','Inactive','Available to selected development institutions only.'),item('OPS-007','Email delivery service','Service status','Operational','Demonstration delivery service health.')],
}

export function recordsFor(role: Role, key: string) {
  if (key === 'complaints') return role === 'student' ? complaints.slice(0, 6) : complaints
  if (key === 'assigned') return complaints.filter(issue => issue.assigned && issue.status !== 'Closed')
  if (key === 'history') return complaints.filter(issue => issue.assigned && ['Resolved','Closed'].includes(issue.status))
  return records[key] ?? []
}
