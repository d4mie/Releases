create table if not exists activity_events (
  id bigint generated always as identity primary key,
  kind text not null,
  actor_name text not null default '',
  actor_email text not null default '',
  detail text not null default '',
  alert_key text unique,
  created_at timestamptz not null default now()
);

create index if not exists activity_events_created_idx on activity_events (created_at desc, id desc);
