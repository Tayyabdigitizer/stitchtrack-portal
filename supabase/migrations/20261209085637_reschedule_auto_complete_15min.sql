/*
# Adjust auto-completion schedule to every 15 minutes

1. Modified Jobs
- Cron job "auto-complete-orders" rescheduled from every minute to run every
  15 minutes (the "star-slash-15" cron expression), matching the product spec.
  The job body is unchanged: it calls `public.auto_complete_delivered_orders()`,
  which marks 'Delivered' orders older than 24 hours as 'Completed' and logs a
  "system" entry in `order_status_history`.

2. Security
- No changes. The job runs with the cron owner role (bypasses RLS by design).
*/

SELECT cron.unschedule('auto-complete-orders')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'auto-complete-orders');

SELECT cron.schedule(
  'auto-complete-orders',
  '*/15 * * * *',
  $cronbody$SELECT public.auto_complete_delivered_orders();$cronbody$
);
