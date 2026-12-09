# Call Team CRM — starter application

A private staff calling workspace using Next.js + Supabase. This repository is a deployable starter, not a hosted/live service. You must connect your own Supabase project and complete the production checklist below.

## Included
- Supabase email/password sign-in; invite-only accounts are intended.
- Admin/staff roles and database Row Level Security (RLS).
- Staff dashboard queries only records assigned to the signed-in user.
- XLSX import using the `Assigned` username column (admin only through RLS).
- Admin XLSX export.
- Call outcomes: red, yellow, green, black, CNR.
- Student level/course fields and manual remarks.
- Append-only call history and daily call counts.
- Assignment history table/trigger for admin reassignment changes.

## Setup
1. Create a Supabase project.
2. In SQL Editor, run `supabase/schema.sql`.
3. Copy `.env.example` to `.env.local` and add the Supabase project URL, anon key, and **server-only** `SUPABASE_SERVICE_ROLE_KEY`. Get the service-role key from Supabase Project Settings → API. Never prefix it with `NEXT_PUBLIC_`, commit it, or expose it in browser code.
4. `npm install`, then `npm run dev`.
5. Create the first user in Supabase Authentication. Add a profile row:
   ```sql
   insert into public.profiles(id, username, full_name, role)
   values ('AUTH_USER_UUID','adminusername','Admin Name','admin');
   ```
   Make sure this is the intended administrator. Do not expose the service-role key in browser code.
6. Configure Supabase Auth email templates, SMTP, redirect URLs and invitation settings.
7. Deploy to a trusted host (e.g. Vercel) and set environment variables there.

## File-wise datasets migration

Run `supabase/file_datasets.sql` in the Supabase SQL Editor after `supabase/schema.sql`. It adds a separate `datasets` record for each workbook, stores that workbook's own column definitions in `datasets.columns`, and stores every imported row's original column/value pairs in `dataset_records.row_data` (JSONB). This avoids forcing different workbooks into one shared student-column layout. Dataset assignment, call-log, and assignment-history tables have RLS policies so staff can read and update only records assigned to their account; administrators can manage datasets and assignments. The migration also grants the SQL privileges required by the existing and new RLS-protected tables; RLS remains the row-level security boundary.

**Integration note:** the current dashboard still uses the legacy `students` and `call_logs` tables. The migration establishes the file-wise database foundation, but the workbook import, per-dataset column editor, record screens, and per-dataset XLSX export still need to be wired to these new tables before file-wise workflows are live.

## Excel workbook upload

The CRM upload now preserves the first worksheet's original headers and stores every non-empty data row in a separate dataset. It no longer requires a particular `Full Name` column, so workbooks with different structures can be imported. A column named `Assigned`, `Assigned To`, `assigned_to`, `Username`, or `Staff Username` is matched to staff usernames; other rows remain unassigned. Run `supabase/file_datasets.sql` before uploading. The CRM shows uploaded datasets and the records visible to the signed-in user.

## Create staff from the CRM

Administrators can create staff accounts from Admin Tools. The server sends a Supabase Auth invitation email and creates the matching staff profile. Configure Supabase Auth email/SMTP and the correct Site URL / Redirect URLs. The API checks the signed-in user's active admin profile and uses the service-role key only on the server.


## Staff invitations and first password

The Admin Tools form creates an invitation; it does not set or email a password. The invited staff member opens the Supabase invitation email, follows the link to `/auth/callback`, and chooses a password on `/update-password`. They then sign in at `/login` using their invited email address and the password they created.

Before using staff invitations on an existing Supabase project:
1. Run `supabase/fix_profile_permissions.sql` in the Supabase SQL Editor. It grants profile SELECT to authenticated sessions and profile privileges to the server-only `service_role`; existing RLS policies remain enabled.
2. Confirm `SUPABASE_SERVICE_ROLE_KEY` is set in the server environment (for example, Vercel Environment Variables). Never expose it with a `NEXT_PUBLIC_` prefix or commit it.
3. In Supabase Authentication → URL Configuration, add your deployed site's callback URL (for example, `https://your-crm-domain.com/auth/callback`) to the allowed Redirect URLs. Set the Site URL to your deployed CRM origin.
4. Configure SMTP/email delivery and the Supabase invite email template. Test the invitation using an address you control.

If the invite email is not received, check Supabase Auth logs, SMTP configuration, spam folders, and the allowed redirect URL list. Invitation links expire according to your Supabase Auth settings.

## Excel import columns
The importer recognizes `Full Name`/`full_name`, `Phone Number`/`Phone`/`phone`, `Email`, `Roll Number`, `Address`, `College Name`, and `Assigned` (username). Unmatched usernames are imported as unassigned. Confirm and normalize your real workbook headers before bulk importing production data.

## Important remaining production work
- Configure and test Supabase Auth invitation email delivery and redirect URLs for staff accounts created in the CRM.
- Complete admin manual assignment/reassignment UI. The database supports assigned_to and records assignment changes in assignment_history; only admin RLS permits reassignment.
- Add a transaction/RPC for saving a student update and call log atomically. Current starter submits the two writes sequentially, so a network interruption between them can leave a student update without its log.
- Add pagination, server-side search, duplicate detection, import preview/mapping, and rollback for large Excel uploads.
- Add a dedicated admin team-wide reporting view and filters.
- Add audit logging for exports, imports, invitations, and account deactivation.
- Add rate limits, MFA, session expiry policy, backups, monitoring, and privacy/retention controls.
- Harden CSV/XLSX export against spreadsheet formula injection.
- Add a visible user watermark to records and screenshots if needed.

## Security limitations
- RLS is the actual access-control boundary. UI hiding is not security.
- Staff export controls are not rendered, and staff RLS prevents selecting unassigned/other users' student records.
- Browser-based copy, right-click, print, and screenshot prevention cannot be guaranteed. A second device can photograph the display. Do not promise absolute screenshot prevention. For highly sensitive data, use managed devices, endpoint controls, watermarking, and contractual staff policies.
- This starter does not yet implement a complete admin invitation/reassignment UI or production-grade audit/transaction handling. Do not use with live student data until the production checklist is completed and independently tested.

## Status values
`red` = not interested; `yellow` = may be interested; `green` = interested; `black` = completely not interested; `cnr` = call not received.
