CREATE TABLE custom_fields (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  collection_id UUID REFERENCES collections(id) ON DELETE CASCADE,
  name VARCHAR(60) NOT NULL,
  icon VARCHAR(30) NOT NULL,
  link_template TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT custom_fields_one_scope CHECK (num_nonnulls(user_id, collection_id) = 1)
);

CREATE UNIQUE INDEX idx_custom_fields_user_id_name ON custom_fields (user_id, LOWER(name)) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX idx_custom_fields_collection_id_name ON custom_fields (collection_id, LOWER(name)) WHERE collection_id IS NOT NULL;

CREATE TABLE task_field_values (
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  field_id UUID NOT NULL REFERENCES custom_fields(id) ON DELETE CASCADE,
  value VARCHAR(500) NOT NULL,
  url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (task_id, field_id)
);

CREATE INDEX idx_task_field_values_field_id ON task_field_values (field_id);
