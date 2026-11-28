create table if not exists extension_history (
  id bigserial primary key,
  policy_id integer not null,
  target text not null,
  extended_at_ledger integer not null,
  extension_tx_hash text,
  remaining_before integer,
  remaining_after integer,
  report_tx_hash text,
  report_ledger integer,
  source text not null check (source in ('keeper', 'event')),
  created_at timestamptz not null default now()
);

create unique index if not exists extension_history_extension_tx
  on extension_history (extension_tx_hash) where extension_tx_hash is not null;
create unique index if not exists extension_history_report_tx
  on extension_history (report_tx_hash) where report_tx_hash is not null;
create index if not exists extension_history_policy
  on extension_history (policy_id, extended_at_ledger desc);

create table if not exists indexer_state (
  key text primary key,
  value text not null
);
