-- Avoid dispatching to Vercel unless the worker can process or recover a delivery.
do $migration$
declare
  target_job_id bigint;
begin
  select jobid into strict target_job_id
  from cron.job
  where jobname = 'zalen-whatsapp-deliveries-process';

  perform cron.alter_job(job_id := target_job_id, command := $command$
    select private.invoke_zalen_internal_job('/api/jobs/whatsapp/deliveries/process')
    where exists (
      select 1
      from public.whatsapp_message_deliveries
      where status = 'queued'
        and (next_attempt_at is null or next_attempt_at <= now())
    ) or exists (
      select 1
      from public.whatsapp_message_deliveries
      where status = 'processing'
        and locked_at < now() - interval '15 minutes'
    );
  $command$);
end
$migration$;
