/*
# Add completion_email_sent flag for auto-complete email delivery

1. Modified Tables
- `orders`: adds column `completion_email_sent` (boolean, NOT NULL, default false).
  It tracks whether the "Order Completed" notification emails have been sent for
  an order. Auto-completion happens inside the database (pg_cron), which cannot
  call the application's email service directly — so the flag marks orders that
  still need their completion email, and the next server-side visit (admin
  dashboard or customer tracking) dispatches it and flips the flag to true.
  Customer-approved completions also set the flag, so no path double-sends.

2. Modified Functions
- `public.auto_complete_delivered_orders()`: now also sets
  `completion_email_sent = false` on the rows it completes, flagging them for
  the email sweep.

3. Security
- Column-grant update: service_role retains full access. No anon/authenticated
  grants are added (all writes flow through server-side code).
*/

ALTER TABLE orders ADD COLUMN IF NOT EXISTS completion_email_sent boolean NOT NULL DEFAULT false;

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
        updated_at = now(),
        completion_email_sent = false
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
