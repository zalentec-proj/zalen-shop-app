-- Fixture for a disposable PostgreSQL database.
create role anon;
create role authenticated;
create role service_role;
create schema cron;
create schema private;

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null
);

create table cron.job (
  jobid bigint primary key,
  jobname text not null,
  schedule text not null,
  command text not null,
  active boolean not null default true
);

create table public.payment_attempts (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  order_id uuid not null default gen_random_uuid(),
  provider text not null default 'mercado_pago',
  environment text not null,
  external_payment_id text,
  status text not null,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.payment_transactions (
  store_id uuid not null,
  order_id uuid not null default gen_random_uuid(),
  provider text not null default 'mercado_pago',
  metadata_json jsonb not null default '{}'::jsonb,
  external_reference text not null default '',
  external_payment_id text,
  amount numeric(12,2) not null default 0,
  status text not null,
  raw_status text,
  approved_at timestamptz,
  processed_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (store_id, order_id, provider)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null,
  order_number text not null default 'FIXTURE',
  total numeric(12,2) not null default 0,
  status text not null default 'pending',
  payment_status text not null default 'pending',
  updated_at timestamptz not null default now()
);

grant select on public.orders, public.payment_attempts, public.payment_transactions to service_role;
grant update on public.payment_transactions to service_role;
grant update on public.orders to service_role;

create table public.reconciliation_cron_test_dispatches (path text not null);

create function private.invoke_zalen_internal_job(p_path text)
returns bigint language sql as $$
  insert into public.reconciliation_cron_test_dispatches (path) values (p_path);
  select 1::bigint;
$$;

insert into cron.job (jobid, jobname, schedule, command)
values
  (1, 'zalen-mercado-pago-reconcile', '*/10 * * * *',
   $$select private.invoke_zalen_internal_job('/api/jobs/mercado-pago/reconcile')
     where exists (select 1 from public.payment_attempts where status in ('created', 'pending')
       and external_payment_id is not null and updated_at >= now() - interval '24 hours')$$),
  (2, 'zalen-other-job', '0 * * * *', 'select 1');

create function cron.alter_job(job_id bigint, command text)
returns void language sql as $$
  update cron.job set command = $2 where jobid = $1;
$$;
