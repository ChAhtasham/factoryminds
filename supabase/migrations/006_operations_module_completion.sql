ALTER TABLE maintenance_logs
ADD COLUMN IF NOT EXISTS notes text;

ALTER TABLE vehicles
ADD COLUMN IF NOT EXISTS asset_id uuid REFERENCES assets(id) ON DELETE SET NULL;

ALTER TABLE transport_logs
ADD COLUMN IF NOT EXISTS fuel_cost numeric DEFAULT 0;

UPDATE assets
SET category = 'equipment'
WHERE category IS NULL;

UPDATE assets
SET category = 'other'
WHERE category NOT IN ('generator', 'vehicle', 'machine', 'equipment', 'other');

UPDATE assets
SET status = 'operational'
WHERE status IS NULL;

UPDATE assets
SET status = 'operational'
WHERE status NOT IN ('operational', 'due_for_service', 'under_repair', 'decommissioned');

UPDATE maintenance_logs
SET type = 'routine'
WHERE type IS NULL;

UPDATE maintenance_logs
SET type = 'repair'
WHERE type NOT IN ('routine', 'repair', 'emergency');

UPDATE vehicles
SET type = 'other'
WHERE type IS NULL;

UPDATE vehicles
SET type = 'other'
WHERE type NOT IN ('truck', 'van', 'bus', 'other');

UPDATE vehicles
SET status = 'available'
WHERE status IS NULL;

UPDATE vehicles
SET status = 'available'
WHERE status NOT IN ('available', 'in_transit', 'maintenance', 'decommissioned');

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'assets_category_check'
    ) THEN
        ALTER TABLE assets
        ADD CONSTRAINT assets_category_check
        CHECK (category IN ('generator', 'vehicle', 'machine', 'equipment', 'other'));
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'assets_status_check'
    ) THEN
        ALTER TABLE assets
        ADD CONSTRAINT assets_status_check
        CHECK (status IN ('operational', 'due_for_service', 'under_repair', 'decommissioned'));
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'maintenance_logs_type_check'
    ) THEN
        ALTER TABLE maintenance_logs
        ADD CONSTRAINT maintenance_logs_type_check
        CHECK (type IN ('routine', 'repair', 'emergency'));
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'vehicles_type_check'
    ) THEN
        ALTER TABLE vehicles
        ADD CONSTRAINT vehicles_type_check
        CHECK (type IN ('truck', 'van', 'bus', 'other'));
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'vehicles_status_check'
    ) THEN
        ALTER TABLE vehicles
        ADD CONSTRAINT vehicles_status_check
        CHECK (status IN ('available', 'in_transit', 'maintenance', 'decommissioned'));
    END IF;
END $$;

ALTER TABLE assets
ALTER COLUMN category SET DEFAULT 'equipment',
ALTER COLUMN status SET DEFAULT 'operational';

ALTER TABLE maintenance_logs
ALTER COLUMN type SET DEFAULT 'routine';

ALTER TABLE vehicles
ALTER COLUMN type SET DEFAULT 'other',
ALTER COLUMN status SET DEFAULT 'available';

CREATE INDEX IF NOT EXISTS idx_assets_tenant_category
ON assets (tenant_id, category);

CREATE INDEX IF NOT EXISTS idx_assets_next_service_due
ON assets (tenant_id, next_service_due);

CREATE INDEX IF NOT EXISTS idx_fuel_logs_asset_logged_at
ON fuel_logs (tenant_id, asset_id, logged_at DESC);

CREATE INDEX IF NOT EXISTS idx_generator_logs_asset_date
ON generator_logs (tenant_id, asset_id, date DESC);

CREATE INDEX IF NOT EXISTS idx_vehicles_driver
ON vehicles (tenant_id, driver_id);

CREATE INDEX IF NOT EXISTS idx_transport_logs_vehicle_departure
ON transport_logs (tenant_id, vehicle_id, departure_at DESC);

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('operations-documents', 'operations-documents', true, 10485760)
ON CONFLICT (id) DO NOTHING;
