# SmartResolve Web UI review

Open the draft Vercel preview with `?ui-review=1`. The workspace selector opens four sample roles. URLs with no review query continue to use the existing public app and its account routes.

## Architecture

- `src/redesign/model.ts` describes navigation and synthetic records.
- `App.tsx` hosts public routes, review routing, navigation, search and theme preferences.
- `Dashboard.tsx` hosts the four workspaces, case details, lists, reports and settings.
- `components.tsx` and `forms.tsx` provide shared controls and form workflows.
- `design.css` scopes semantic colors and responsive layouts to the review app.
- `scripts/check-ui-redesign.mjs` generates major-screen screenshots and checks visible routes at 360, 390, 768, 1024 and 1440 px.

## Review inventory

| Area | Review screens |
| --- | --- |
| Public | Landing, support, institution registration and application status |
| Accounts | Student and staff/admin sign-in, student activation, First Admin activation, staff invitation, verification, recovery, reset, MFA, expiration, access restriction, suspension and appeal |
| Student | Dashboard, complaint wizard, complaint list and details, notifications, feedback, profile, security and help |
| Officer | Dashboard, assigned complaints and details, history, notifications, profile and security |
| Institution admin | Dashboard, complaint queue and details, students and CSV review, staff, institution structure, categories, SLA, analytics, settings, audit and notifications |
| Platform | Dashboard, applications, institutions, appeals, security, operations and aggregate reporting |

Demo forms validate and show review feedback. Complaint and attachment samples are synthetic. Preview submissions, invitations, exports, permissions and lifecycle controls provide no server-side effects.

Existing connected routes remain in the base application. They include institution enrollment and review, First Admin activation, institutional account management and staff invitation. This design branch introduces no backend integrations. The existing workflow exercises connected screens against browser fixtures.

## Open criteria

The modules include review screens and sample actions. Dedicated advanced workflows still need coverage, including granular role permissions, configurable custom fields, full SLA histories, authenticated evidence viewing, and detailed analytics exports. Keyboard and viewport checks do not establish WCAG 2.2 AA conformance. Expand interaction and accessibility coverage before marking Phase A complete.

After design approval, follow the blueprint integration order beginning with institution-scoped authentication. No changes to database schema, security policies or Vercel production are part of this branch.
