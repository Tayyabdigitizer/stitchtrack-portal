# StitchTrack — Setup Guide

Embroidery Digitizing & Vector Tracing Order Management App.

## Environment Variables

These are optional app settings. The Supabase variables are pre-configured and
should not be changed. Add the email variables (to your host's environment
settings) to enable notifications:

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Pre-configured | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Pre-configured | Public anon key. |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Pre-configured (server-side only) | Secure server access to database and storage. Never exposed to the browser. |
| `RESEND_API_KEY` | Optional | API key from resend.com. Without it, all email features silently skip sending — the app still works and saves everything. |
| `ADMIN_NOTIFICATION_EMAIL` | Optional (needed with Resend) | Inbox that receives admin alerts (new orders, payment proofs, revisions, completions). |
| `SENDER_EMAIL` | Optional (needed with Resend) | Verified "from" address, e.g. `StitchTrack <notifications@yourdomain.com>`. Must be a domain verified in your Resend account. |
| `NEXT_PUBLIC_APP_URL` | Optional | Public URL of this app (e.g. `https://yourdomain.com`) used in tracking links inside emails. Defaults to localhost in development. |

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
