-- Fixture for a disposable PostgreSQL database.
create schema cron;
create schema private;

create table cron.job (
  jobid bigint primary key,
  jobname text not null,
  schedule text not null,
  command text not null,
  active boolean not null default true
);

insert into cron.job (jobid, jobname, schedule, command)
values
  (1, 'zalen-whatsapp-deliveries-process', '*/5 * * * *',
   $$select private.invoke_zalen_internal_job('/api/jobs/whatsapp/deliveries/process')$$),
  (2, 'zalen-other-job', '0 * * * *', 'select 1');

create function cron.alter_job(job_id bigint, command text)
returns void language sql as $$
  update cron.job set command = $2 where jobid = $1;
$$;

create table public.whatsapp_message_deliveries (
  status text not null,
  next_attempt_at timestamptz,
  locked_at timestamptz
);

create table public.whatsapp_cron_test_dispatches (path text not null);

create function private.invoke_zalen_internal_job(p_path text)
returns bigint language sql as $$
  insert into public.whatsapp_cron_test_dispatches (path) values (p_path);
  select 1::bigint;
$$;
