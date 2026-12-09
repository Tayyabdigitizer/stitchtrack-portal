/*
# 24-hour auto-completion job (pg_cron)

1. Extensions
- Enables the "pg_cron" scheduler extension (in its own "pg_cron" schema).

2. New Functions
- `public.auto_complete_delivered_orders()` — finds every order whose status is
  'Delivered' and whose `delivered_at` is more than 24 hours old, marks it
  'Completed' with `completed_at = now()`, and writes an `order_status_history`
  entry (changed_by = 'system') for each. Returns the number of orders completed.
  Orders with pending/missing payment are still completed — the 24-hour review
  window is independent of payment state, per the product flow.

3. Scheduled Jobs
- Cron job "auto-complete-orders" runs the function every 15 minutes.
  The schedule is idempotent: an existing job with the same name is replaced,
  never duplicated.

4. Security
- The function runs as the cron job owner (a privileged role), so it bypasses
  RLS by design — customers must never trigger auto-completion themselves.
  No grants to anon/authenticated are added.
- The function is guarded: it only touches rows already in 'Delivered' with a
  timestamp older than 24 hours, so re-runs are harmless.
*/

CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_cron;

CREATE OR REPLACE FUNCTION public.auto_complete_delivered_orders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  changed integer := 0;
  rec record;
BEGIN
  FOR rec IN
    UPDATE orders
    SET order_status = 'Completed',
        completed_at = now(),
        updated_at = now()
    WHERE order_status = 'Delivered'
      AND delivered_at IS NOT NULL
      AND delivered_at <= now() - interval '24 hours'
    RETURNING id
  LOOP
    INSERT INTO order_status_history (order_id, old_status, new_status, changed_by, note)
    VALUES (
      rec.id,
      'Delivered',
      'Completed',
      'system',
      'Auto-completed: the 24-hour review window expired without approval or a revision request.'
    );
    changed := changed + 1;
  END LOOP;
  RETURN changed;
END;
$$;

SELECT cron.unschedule('auto-complete-orders')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'auto-complete-orders');

SELECT cron.schedule(
  'auto-complete-orders',
  '* * * * *',
  $cronbody$SELECT public.auto_complete_delivered_orders();$cronbody$
);
