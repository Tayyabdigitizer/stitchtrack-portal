/*
# Embroidery & Vector Order Management — Core Schema

1. New Tables
- `admin_profiles` — staff accounts (id uuid, email, full_name, created_at).
- `orders` — customer orders (order_number auto-generated ORD-1001..., service_type
  'embroidery'|'vector', embroidery size, requested formats, source file add-ons,
  fabric notes, additional instructions, quoted_price, order_status, payment_status,
  delivered_at, completed_at, timestamps).
- `order_files` — files attached to an order (file_category 'original_design'|
  'delivery_file'|'revision_reference', file_name, file_path in private storage,
  mime_type, file_size, revision_round, uploaded_by 'customer'|'admin').
- `payment_proofs` — payment screenshots uploaded by customers (file_name, file_path,
  mime_type, notes, verified, verified_at).
- `order_revisions` — revision requests (round_number, reason, reference_file_path).
- `order_status_history` — audit trail of every status change (old_status, new_status,
  changed_by 'customer'|'admin'|'system', note).
- Sequence `orders_order_number_seq` starts at 1001 so order numbers are ORD-1001, ORD-1002, ...

2. Modified Tables
- None (initial creation).

3. Security
- RLS enabled on every table. NO anon/authenticated policies are created on purpose:
  customers never talk to these tables directly. All reads/writes happen through
  Next.js server-side code using SUPABASE_SERVICE_ROLE_KEY, which bypasses RLS but
  still requires the service_role grants added here.
- service_role granted full privileges on all tables and the order-number sequence.

4. Storage
- Private buckets `customer-uploads`, `payment-proofs`, `delivery-files` created
  (public = false, 25 MB per-file limit) if they do not already exist.

5. Notes
- All statements are idempotent (IF NOT EXISTS / DO blocks) so the migration can be
  safely re-applied or replayed on a fresh database.
- CHECK constraints enforce the allowed status and enum values.
*/

CREATE SEQUENCE IF NOT EXISTS orders_order_number_seq START 1001;

CREATE TABLE IF NOT EXISTS admin_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  full_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE DEFAULT ('ORD-' || nextval('orders_order_number_seq')),
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  service_type text NOT NULL CHECK (service_type IN ('embroidery', 'vector')),
  embroidery_width numeric,
  embroidery_height numeric,
  size_unit text CHECK (size_unit IN ('inches', 'cm')),
  requested_formats text[] NOT NULL DEFAULT '{}',
  source_file_request text[] NOT NULL DEFAULT '{}',
  fabric_notes text,
  additional_instructions text,
  quoted_price numeric(10,2),
  order_status text NOT NULL DEFAULT 'Submitted' CHECK (order_status IN ('Submitted','Quoted','Revision Requested','In Process','Delivered','Completed')),
  payment_status text NOT NULL DEFAULT 'Unquoted' CHECK (payment_status IN ('Unquoted','Pending','Proof Uploaded','Received')),
  delivered_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_customer_email ON orders (customer_email);
CREATE INDEX IF NOT EXISTS idx_orders_order_number ON orders (order_number);

CREATE TABLE IF NOT EXISTS order_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  file_category text NOT NULL CHECK (file_category IN ('original_design','delivery_file','revision_reference')),
  file_name text NOT NULL,
  file_path text NOT NULL,
  mime_type text,
  file_size bigint,
  revision_round int NOT NULL DEFAULT 0,
  uploaded_by text NOT NULL DEFAULT 'customer' CHECK (uploaded_by IN ('customer','admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_files_order ON order_files (order_id);

CREATE TABLE IF NOT EXISTS payment_proofs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_path text NOT NULL,
  mime_type text,
  notes text,
  verified boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_proofs_order ON payment_proofs (order_id);

CREATE TABLE IF NOT EXISTS order_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  round_number int NOT NULL,
  reason text NOT NULL,
  reference_file_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_revisions_order ON order_revisions (order_id);

CREATE TABLE IF NOT EXISTS order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  old_status text,
  new_status text NOT NULL,
  changed_by text NOT NULL DEFAULT 'system' CHECK (changed_by IN ('customer','admin','system')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON order_status_history (order_id);

ALTER TABLE admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_proofs ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_status_history ENABLE ROW LEVEL SECURITY;

GRANT ALL ON admin_profiles, orders, order_files, payment_proofs, order_revisions, order_status_history TO service_role;
GRANT USAGE ON SEQUENCE orders_order_number_seq TO service_role;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'customer-uploads') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit)
    VALUES ('customer-uploads', 'customer-uploads', false, 26214400);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'payment-proofs') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit)
    VALUES ('payment-proofs', 'payment-proofs', false, 26214400);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'delivery-files') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit)
    VALUES ('delivery-files', 'delivery-files', false, 26214400);
  END IF;
END $$;
