ALTER TABLE custom_fields ADD COLUMN color VARCHAR(64);
ALTER TABLE task_field_values ADD COLUMN id UUID NOT NULL DEFAULT gen_random_uuid();
