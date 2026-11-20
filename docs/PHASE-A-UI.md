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

Demo forms validate and show review feedback. Complaint and attachment samples are synthetic. Preview submissions, invitations, permissions and lifecycle controls provide no server-side effects. Reports download filtered synthetic CSV and PDF files. Institution settings preview role permissions and configure custom complaint fields within the same browser tab. Service Levels shows sample deadlines and escalations. Platform application details preview fictional evidence and allow the sample files to be downloaded.

Existing connected routes remain in the base application. They include institution enrollment and review, First Admin activation, institutional account management and staff invitation. This design branch introduces no backend integrations. The existing workflow exercises connected screens against browser fixtures.

## Accessibility verification

The browser workflow checks 48 routes at five viewport widths, verifies that the Student and Officer mobile shortcut bar stays anchored, and exercises form, filter, dialog and download interactions. The accessibility step checks the keyboard skip link and runs axe-core on nine representative routes in Light and Dark modes. Automated checks cover a subset of WCAG criteria. Manual screen-reader checks, device testing, and a full WCAG 2.2 AA conformance review remain open.

## Integration and review gate

The Phase A preview uses synthetic records. The permission editor does not grant access, and custom fields apply only to the current browser tab. The evidence viewer uses a pre-rendered demo PDF page so it can display without a mobile PDF viewer. Production evidence retrieval, permission enforcement, persistence, SLA events and institutional reports require authorized backend integration.

The draft is ready for UI feedback. After design approval, follow the blueprint integration order beginning with institution-scoped authentication. This branch contains no database, authorization policy or production deployment changes.
