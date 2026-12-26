ALTER TABLE task_field_values DROP CONSTRAINT task_field_values_pkey, ADD PRIMARY KEY (id);
CREATE INDEX idx_task_field_values_task_id_field_id ON task_field_values (task_id, field_id);
