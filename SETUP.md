# StitchTrack — Setup Guide

Embroidery Digitizing & Vector Tracing Order Management App.

## Environment Variables

Set these in Vercel → Project → Settings → Environment Variables. The server
uses the current Supabase secret key first and retains the legacy service-role
key as a compatibility fallback.

| Variable | Required | Purpose |
|---|---|---|
| `SUPABASE_URL` | Yes | Exact Supabase Project URL for server actions. |
| `SUPABASE_SECRET_KEY` | Recommended | Current `sb_secret_...` key; server-side only. |
| `SUPABASE_SERVICE_ROLE_KEY` | Legacy fallback | Legacy JWT service-role key; server-side only. Do not put either secret in a `NEXT_PUBLIC_` variable or commit it to GitHub. |
| `NEXT_PUBLIC_SUPABASE_URL` | URL fallback | Public project URL fallback if `SUPABASE_URL` is not set. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Not required by current server actions | A browser-safe publishable/anon key is only needed if browser-side Supabase calls are added later. Never put a secret key here. |
| `RESEND_API_KEY` | Optional | API key from resend.com. Without it, email notifications are skipped; orders still save. |
| `ADMIN_NOTIFICATION_EMAIL` | Optional (with Resend) | Inbox that receives admin alerts (new orders, payment proofs, revisions, completions). |
| `SENDER_EMAIL` | Optional (with Resend) | Verified "from" address, e.g. `StitchTrack <notifications@yourdomain.com>`. Must be a domain verified in your Resend account. |
| `NEXT_PUBLIC_APP_URL` | Optional | Public URL of this app used in tracking links inside emails. |

### Enabling email notifications

1. Create an account at resend.com and verify your sending domain.
2. Create an API key and set `RESEND_API_KEY` in your hosting environment.
3. Set `ADMIN_NOTIFICATION_EMAIL` and `SENDER_EMAIL`.
4. Set `NEXT_PUBLIC_APP_URL` to the live site URL.
5. Redeploy. Emails are sent for: new order (customer + admin), quote saved
   (customer), payment proof uploaded (admin), payment received (customer),
   order in process (customer), order delivered (customer), revision requested
   (admin), order completed (customer + admin).

## Admin Login

1. Go to `/admin/login`.
2. Sign in with an admin email/password. Access is granted only to accounts
   whose email exists in the `admin_profiles` table in Supabase.
3. The first admin (`shakeel15766@gmail.com`) is already registered. To add
   more: create the user in Supabase Auth (dashboard → Authentication → Users)
   and insert their email into `admin_profiles`.

After 24 hours of inactivity the session expires and you'll be redirected to
the login page.

## Automated Order Completion

A scheduled database job (`pg_cron`, job name `auto-complete-orders`) runs
every 15 minutes. Any order left in "Delivered" for more than 24 hours is
automatically marked "Completed" with a system note in its timeline, and the
completion email is dispatched on the next admin dashboard visit. Customers
who request a revision in time are unaffected — the window restarts on each
new delivery.

## Testing the Flow End-to-End

1. **Submit** — from the homepage, start an Embroidery or Vector order. The
   confirmation screen shows the Order ID (e.g. `ORD-1001`).
2. **Track** — open "Track My Order" and enter the Order ID + the email you
   used. The order appears with status "Submitted".
3. **Quote** — sign in at `/admin`, click the order in the priority queue, and
   save a USD price. Status becomes "Quoted", payment becomes "Pending".
4. **Pay** — back on the tracking page, upload a payment screenshot (PNG/JPG/
   JPEG/PDF). Payment status becomes "Proof Uploaded".
5. **Verify & start** — in the admin panel, view the proof, mark payment
   received, and click "Start Order" (works even with payment pending).
6. **Deliver** — attach one or more finished files and click "Deliver Order".
   The customer's 24-hour countdown starts.
7. **Complete** — the customer approves (or does nothing and the job completes
   it after 24h). The order moves to the Completed Archive at `/admin/completed`.
