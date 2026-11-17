# SmartResolve
Student Report software

SmartResolve is a Web application for managing complaints and issues across educational institutions.

## Local development

Use Node.js 24. After the npm lockfile is available, run `npm ci` followed by `npm run dev`. Run `npm run lint`, `npm run typecheck`, and `npm run build` before submitting changes.

The baseline page runs without Supabase. For later integration, copy `.env.example` to `.env.local` and use the development Supabase project. Vite exposes `VITE_` variables to the browser. Keep service-role keys, database credentials, and other secrets in server-side configuration.
