alter table login_attempts add column client_key text not null default '';

create index login_attempts_client_created_idx on login_attempts (client_key, created_at);

create table ai_calls (
  id bigint generated always as identity primary key,
  officer_id bigint not null references officers (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index ai_calls_officer_created_idx on ai_calls (officer_id, created_at);
