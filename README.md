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
3. Copy `.env.example` to `.env.local` and add the Supabase project URL and anon key.
4. `npm install`, then `npm run dev`.
5. Create the first user in Supabase Authentication. Add a profile row:
   ```sql
   insert into public.profiles(id, username, full_name, role)
   values ('AUTH_USER_UUID','adminusername','Admin Name','admin');
   ```
   Make sure this is the intended administrator. Do not expose the service-role key in browser code.
6. Configure Supabase Auth email templates, SMTP, redirect URLs and invitation settings.
7. Deploy to a trusted host (e.g. Vercel) and set environment variables there.

## Excel import columns
The importer recognizes `Full Name`/`full_name`, `Phone Number`/`Phone`/`phone`, `Email`, `Roll Number`, `Address`, `College Name`, and `Assigned` (username). Unmatched usernames are imported as unassigned. Confirm and normalize your real workbook headers before bulk importing production data.

## Important remaining production work
- Implement the admin staff-invitation API using a server-only Supabase service-role client, verify admin role on the server, and never ship the service key to the browser.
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
