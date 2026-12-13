-- One table holds every stored document: guides, corrections, counts, settings, moderators.
-- Documents are addressed by collection and id, the same way Cloud Firestore addresses them.
create table if not exists documents (
  collection text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);

-- Lets where(field, "==", value) find rows by what the document holds.
create index if not exists documents_data_index on documents using gin (data jsonb_path_ops);
