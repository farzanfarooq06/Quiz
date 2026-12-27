# Quiz Masters

Responsive quiz platform built with Next.js 14 App Router, TypeScript, Supabase Auth and PostgreSQL.

## Requirements

- Node.js 20 or 22
- A Supabase project
- GitHub and Vercel accounts

## Supabase setup

1. Open your existing Supabase project.
2. Back up the database before applying SQL changes.
3. If this is a brand-new database, run `supabase/schema.sql` in the SQL Editor.
4. If your existing Quiz Masters schema is already installed, run only `supabase/migrations/20261227_security_and_timing.sql`. Do not rerun the original schema over an existing database because its initial table/policy creation statements are not all migration-safe.
5. In **Authentication → Users**, confirm your existing admin users are present.
6. Confirm each admin has a matching `public.profiles` row with `role = 'admin'`. Do not create a new admin if you want to preserve your existing accounts.
7. In **Authentication → URL Configuration**, add your deployed Vercel URL to the allowed redirect URLs.

The migration adds a signup trigger that creates student profiles automatically. It does not change existing profiles or demote existing admins. It also adds server-timestamped quiz sessions and server-side time-limit enforcement. Review the SQL in a staging project first if your existing database has custom changes.

## Environment variables

Create `.env.local` for local development using `.env.example` as a template:

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
```

These are the only required application variables. The anon/publishable key is intended for browser use and must be protected by correct Row Level Security. Never put a service-role key in a `NEXT_PUBLIC_` variable or in this project.

## Local checks

```bash
npm install
npm run typecheck
npm run build
npm run dev
```

## Android deployment (GitHub + Vercel)

You do not need Termux or Node.js on your phone.

1. Extract the corrected ZIP using your Android file manager.
2. Make sure `.env.local` is not included in the files you upload.
3. Open GitHub in Chrome, create a private repository named `quiz-masters`, and use **Add file → Upload files** to upload the extracted project contents. Upload folders/files from the extracted project; do not upload `node_modules`, `.next`, or `.env.local`.
4. Open Vercel in Chrome and choose **Add New → Project**.
5. Import the GitHub repository.
6. In Vercel **Settings → Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
7. Apply the variables to Production (and Preview if needed), then deploy.
8. Add the Vercel production URL to Supabase Auth URL Configuration and redeploy if necessary.

## Current security and functionality notes

- Admin mutations are performed with the user's Supabase session and protected by admin-only database RLS policies. No service-role key is used by the app.
- Students receive question data through the authenticated `student_questions` view, which omits `correct_option` and only exposes questions after a quiz opens.
- Correct-answer scoring is performed inside a PostgreSQL function, not in browser code.
- Attempt start time is stored by PostgreSQL. Submission time is calculated on the server, and late submissions are rejected.
- Existing admin accounts are preserved by the signup trigger.
- The project currently has a single shared sign-in gateway. Admin accounts must be provisioned in Supabase Auth and assigned `role = 'admin'` in `public.profiles`.
- The admin interface includes quiz creation, question management, quiz status controls and a results leaderboard. Editing quiz metadata after creation and a student-facing global leaderboard are not currently implemented.
- The optional `/api/assist` endpoint is not used by the quiz flow and is not required for deployment.

## Important

This ZIP intentionally does not include `.env.local`. Keep credentials in your local environment or Vercel settings, never in GitHub. The Supabase anon/publishable key is not a substitute for RLS; review policies before running a live competition.
