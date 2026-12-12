create table officers (
  id bigint generated always as identity primary key,
  email text not null unique,
  name text not null,
  title text not null default 'Complaints Officer',
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table sessions (
  id bigint generated always as identity primary key,
  officer_id bigint not null references officers (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index sessions_officer_id_idx on sessions (officer_id);
create index sessions_expires_at_idx on sessions (expires_at);

create table login_attempts (
  id bigint generated always as identity primary key,
  email text not null,
  succeeded boolean not null,
  created_at timestamptz not null default now()
);

create index login_attempts_email_created_idx on login_attempts (email, created_at);

create table settings (
  key text primary key,
  value text not null
);

create table holidays (
  holiday_date date primary key,
  name text not null,
  provisional boolean not null default false
);

create table templates (
  id text primary key,
  name text not null,
  description text not null,
  audience text not null check (audience in ('complainant', 'respondent', 'either', 'internal')),
  subject text not null,
  body text not null,
  customized boolean not null default false,
  updated_at timestamptz not null default now()
);

create table case_counters (
  year integer primary key,
  last_value integer not null
);

create table cases (
  id bigint generated always as identity primary key,
  ref text not null unique,
  complainant_name text not null,
  complainant_email text not null default '',
  complainant_phone text not null default '',
  complainant_address text not null default '',
  respondent_name text not null,
  respondent_email text not null default '',
  respondent_address text not null default '',
  summary text not null,
  sector text not null,
  stage text not null check (stage in (
    'received',
    'out_of_mandate',
    'acknowledged',
    'with_respondent',
    'reminder_sent',
    'pending_confirmation',
    'awaiting_complainant',
    'awaiting_respondent_final',
    'mediation',
    'with_legal',
    'closed_resolved',
    'closed_mediated'
  )),
  received_on date not null,
  deadline_on date,
  deadline_kind text check (deadline_kind is null or deadline_kind in ('respondent_reply', 'reminder_reply')),
  deadline_mode text check (deadline_mode is null or deadline_mode in ('calendar', 'working')),
  is_sample boolean not null default false,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index cases_stage_idx on cases (stage);
create index cases_sector_idx on cases (sector);
create index cases_received_on_idx on cases (received_on);
create index cases_deadline_on_idx on cases (deadline_on);
create index cases_open_deadline_idx on cases (deadline_on)
  where deadline_on is not null and stage in ('with_respondent', 'reminder_sent');

create table case_events (
  id bigint generated always as identity primary key,
  case_id bigint not null references cases (id) on delete cascade,
  action text not null,
  from_stage text,
  to_stage text not null,
  note text not null default '',
  channel text check (channel is null or channel in ('portal', 'email', 'letter', 'internal')),
  occurred_on date not null,
  actor_email text not null,
  created_at timestamptz not null default now()
);

create index case_events_case_id_idx on case_events (case_id, occurred_on, id);
