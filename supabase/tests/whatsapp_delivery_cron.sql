do $test$
declare
  job cron.job%rowtype;
begin
  select * into strict job from cron.job
  where jobname = 'zalen-whatsapp-deliveries-process';
  assert job.jobid = 1 and job.active and job.schedule = '*/5 * * * *',
    'must keep the active five-minute job';
  assert (select command = 'select 1' from cron.job where jobid = 2),
    'must preserve the other job';

  execute job.command;
  assert (select count(*) = 0 from public.whatsapp_cron_test_dispatches),
    'empty queue must make no HTTP dispatch';

  insert into public.whatsapp_message_deliveries (status, next_attempt_at, locked_at)
  values
    ('queued', now() + interval '1 second', null),
    ('processing', null, now() - interval '15 minutes'),
    ('processing', null, null),
    ('accepted', null, null),
    ('delivered', null, null),
    ('failed', null, null),
    ('skipped', null, null);

  execute job.command;
  assert (select count(*) = 0 from public.whatsapp_cron_test_dispatches),
    'future retries, current locks and terminal deliveries must not dispatch';

  insert into public.whatsapp_message_deliveries (status, next_attempt_at)
  values ('queued', now()), ('queued', null);
  execute job.command;
  assert (select count(*) = 1 from public.whatsapp_cron_test_dispatches
          where path = '/api/jobs/whatsapp/deliveries/process'),
    'one tick must make one dispatch for multiple due deliveries';

  delete from public.whatsapp_message_deliveries;
  insert into public.whatsapp_message_deliveries (status, locked_at)
  values ('processing', now() - interval '15 minutes 1 second');
  execute job.command;
  assert (select count(*) = 2 from public.whatsapp_cron_test_dispatches),
    'an expired processing lock must still wake the worker';
end
$test$;
