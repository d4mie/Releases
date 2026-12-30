alter table cases add column if not exists short_summary text not null default '';
alter table cases add column if not exists summary_source text not null default '';

create table if not exists case_pdfs (
  id bigint generated always as identity primary key,
  case_id bigint not null references cases (id) on delete cascade,
  filename text not null,
  byte_size integer not null,
  bytes bytea not null,
  created_at timestamptz not null default now()
);

create index if not exists case_pdfs_case_id_idx on case_pdfs (case_id);

create table if not exists pdf_batches (
  id text primary key,
  officer_id bigint not null references officers (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists pdf_batch_files (
  id bigint generated always as identity primary key,
  batch_id text not null references pdf_batches (id) on delete cascade,
  filename text not null,
  bytes bytea not null,
  summary_source text not null default 'none'
);

create index if not exists pdf_batches_created_idx on pdf_batches (created_at);
