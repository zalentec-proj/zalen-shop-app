-- Run in an empty PostgreSQL database after the companion bootstrap and the
-- gate_mercado_pago_reconciliation migration. PGlite can execute the same files
-- in order against an in-memory database.
do $test$
declare
  job cron.job%rowtype;
  pro_store constant uuid := '10000000-0000-4000-8000-000000000001';
  brick_store constant uuid := '10000000-0000-4000-8000-000000000002';
  brick_attempt constant uuid := '20000000-0000-4000-8000-000000000003';
  recover_order constant uuid := '30000000-0000-4000-8000-000000000001';
  unverified_order constant uuid := '30000000-0000-4000-8000-000000000002';
  cancelled_order constant uuid := '30000000-0000-4000-8000-000000000003';
  original_update constant timestamptz := now() - interval '10 minutes';
begin
  select * into strict job from cron.job where jobname = 'zalen-mercado-pago-reconcile';
  assert job.jobid = 1 and job.active and job.schedule = '*/10 * * * *',
    'must preserve the existing schedule and active job ID';
  assert (select command = 'select 1' from cron.job where jobid = 2),
    'must preserve unrelated jobs';

  execute job.command;
  assert (select count(*) = 0 from public.reconciliation_cron_test_dispatches),
    'empty work queue must not invoke the route';

  insert into public.payment_transactions
    (store_id, metadata_json, external_payment_id, status, last_error, created_at)
  values
    (pro_store, '{"environment":"production"}', '100', 'error', 'payment_amount_mismatch', now()),
    (pro_store, '{"environment":"production"}', '101', 'error', 'mercado_pago_lookup_failed:403:forbidden', now()),
    (pro_store, '{"environment":"production"}', '102', 'error', 'mercado_pago_lookup_failed', now()),
    (pro_store, '{"environment":"production"}', '103', 'pending', null, now() - interval '24 hours 1 second'),
    (pro_store, '{"environment":"production"}', null, 'created', null, now()),
    (pro_store, '{"environment":"production"}', ' ', 'created', null, now()),
    (pro_store, '{}', '104', 'pending', null, now());

  execute job.command;
  assert (select count(*) = 0 from public.reconciliation_cron_test_dispatches),
    'manual-review, permanent failures, expired and unscoped rows must not summon cron';

  insert into public.payment_transactions (store_id, metadata_json, external_payment_id, status)
  values (pro_store, '{"environment":"production","checkout_mode":"checkout_pro"}', '105', 'pending');

  execute job.command;
  assert (select count(*) = 1 from public.reconciliation_cron_test_dispatches
          where path = '/api/jobs/mercado-pago/reconcile'),
    'known Checkout Pro payment without an attempt must invoke cron';
  assert (
    select count(*) = 1
    from public.list_mercado_pago_reconciliation_targets()
    where store_id = pro_store and environment = 'production' and payment_id = '105' and attempt_id is null
  ), 'the worker must receive the Checkout Pro payment scoped to store and production';

  insert into public.orders (id, store_id, status, payment_status)
  values (recover_order, pro_store, 'pending', 'failed'),
    (unverified_order, pro_store, 'pending', 'pending'),
    (cancelled_order, pro_store, 'cancelled', 'pending');
  insert into public.payment_transactions (store_id, order_id, metadata_json, external_payment_id,
    status, raw_status, approved_at, processed_at, updated_at)
  values
    (pro_store, recover_order, '{"environment":"production"}', '115', 'approved', 'approved', now(), now(), original_update),
    (pro_store, unverified_order, '{"environment":"production"}', '116', 'approved', 'approved', null, null, original_update),
    (pro_store, cancelled_order, '{"environment":"production"}', '117', 'approved', 'approved', now(), now(), original_update);
  insert into public.payment_attempts (store_id, order_id, environment, external_payment_id, status)
  values (pro_store, recover_order, 'production', '115', 'approved');

  assert (select array_agg(payment_id order by payment_id) = array['105', '115']
          from public.list_mercado_pago_reconciliation_targets()),
    'repair only a previously verified approval on an unpaid order that is not cancelled';
  update public.payment_attempts set status = 'pending' where external_payment_id = '115';
  assert (select count(*) = 1 and bool_and(attempt_id is not null and transaction_order_id = recover_order)
          from public.list_mercado_pago_reconciliation_targets() where payment_id = '115'),
    'merge a verified approval and its in-progress Brick attempt into one lookup';

  perform public.record_mercado_pago_reconciliation_lookup_failure(
    brick_store, recover_order, 'production', '115', 'approved', original_update,
    'mercado_pago_lookup_failed:403:forbidden'
  );
  assert (select last_error is null from public.payment_transactions where external_payment_id = '115'),
    'a lookup failure must not change a different store';

  perform public.record_mercado_pago_reconciliation_lookup_failure(
    pro_store, recover_order, 'production', '115', 'approved', original_update,
    'mercado_pago_lookup_failed:429:limited'
  );
  assert not exists (select 1 from public.list_mercado_pago_reconciliation_targets() where payment_id = '115'),
    'recent transient lookup failures must give other payments time in the queue';
  assert (select status = 'approved' and raw_status = 'approved' and approved_at is not null
          from public.payment_transactions where external_payment_id = '115'),
    'lookup failures must preserve approval evidence';

  perform public.record_mercado_pago_reconciliation_lookup_failure(
    pro_store, recover_order, 'production', '115', 'approved', original_update,
    'mercado_pago_lookup_failed:403:forbidden'
  );
  assert (select last_error = 'mercado_pago_lookup_failed:429:limited'
          from public.payment_transactions where external_payment_id = '115'),
    'an obsolete lookup result must not overwrite the current transaction';

  update public.payment_transactions set updated_at = original_update where external_payment_id = '115';
  assert exists (select 1 from public.list_mercado_pago_reconciliation_targets() where payment_id = '115'),
    'retry verified approval after the lookup cooldown when the failure was transient';
  perform public.record_mercado_pago_reconciliation_lookup_failure(
    pro_store, recover_order, 'production', '115', 'approved', original_update,
    'mercado_pago_lookup_failed:404:not_found'
  );
  assert not exists (select 1 from public.list_mercado_pago_reconciliation_targets() where payment_id = '115'),
    'a verified approved transaction with a permanent lookup failure must leave the queue';

  perform public.record_mercado_pago_reconciliation_lookup_failure(
    target.store_id, target.transaction_order_id, target.environment, target.payment_id,
    target.transaction_status, target.transaction_updated_at, 'mercado_pago_lookup_failed:403:forbidden'
  )
  from public.list_mercado_pago_reconciliation_targets() as target
  where target.payment_id = '105';
  assert (select status = 'pending' and last_error = 'mercado_pago_lookup_failed:403:forbidden'
          from public.payment_transactions where external_payment_id = '105'),
    'pending Pro transactions retain their financial status and record permanent lookup failures';
  execute job.command;
  assert (select count(*) = 1 from public.reconciliation_cron_test_dispatches),
    'the gate must not wake the worker when only nonrecoverable or blocked transactions remain';

  truncate public.payment_attempts;
  truncate public.payment_transactions;
  insert into public.payment_attempts
    (id, store_id, environment, external_payment_id, status, last_error, created_at)
  values
    (brick_attempt, brick_store, 'test', '106', 'pending', null, now()),
    (gen_random_uuid(), brick_store, 'test', '107', 'error', 'mercado_pago_lookup_failed:503:unavailable', now()),
    (gen_random_uuid(), brick_store, 'test', '108', 'pending', null, now() - interval '24 hours 1 second'),
    (gen_random_uuid(), brick_store, 'test', '109', 'error', 'payment_currency_mismatch', now()),
    (gen_random_uuid(), brick_store, 'test', '110', 'pending', null, now());
  update public.payment_attempts set updated_at = original_update where external_payment_id = '107';
  insert into public.payment_transactions
    (store_id, metadata_json, external_payment_id, status, last_error)
  values
    (brick_store, '{"environment":"test"}', '106', 'pending', null),
    (brick_store, '{"environment":"test"}', '109', 'pending', null),
    (brick_store, '{"environment":"test"}', '110', 'error', 'payment_amount_mismatch'),
    (pro_store, '{"environment":"production"}', '111', 'error', 'mercado_pago_lookup_failed:429:rate_limit');
  update public.payment_transactions set updated_at = original_update where external_payment_id = '111';
  update public.payment_transactions as txn set order_id = attempt.order_id
  from public.payment_attempts as attempt
  where txn.store_id = attempt.store_id and txn.external_payment_id = attempt.external_payment_id;

  assert (select array_agg(payment_id order by payment_id) = array['106', '107', '111']
          from public.list_mercado_pago_reconciliation_targets()),
    'deduplicate Brick, retry transient lookups only and keep the original age or financial review';
  assert (select attempt_id = brick_attempt from public.list_mercado_pago_reconciliation_targets()
          where payment_id = '106'), 'keep the Brick attempt for reconciliation bookkeeping';
  assert not has_function_privilege('anon', 'public.list_mercado_pago_reconciliation_targets()', 'EXECUTE'),
    'anonymous callers must not read reconciliation targets';
  assert not has_function_privilege('authenticated', 'public.list_mercado_pago_reconciliation_targets()', 'EXECUTE'),
    'authenticated customers must not read reconciliation targets';
  assert has_function_privilege('service_role', 'public.list_mercado_pago_reconciliation_targets()', 'EXECUTE'),
    'the internal service role must be able to read reconciliation targets';
  assert not has_function_privilege('anon', 'public.record_mercado_pago_reconciliation_lookup_failure(uuid,uuid,text,text,text,timestamptz,text)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.record_mercado_pago_reconciliation_lookup_failure(uuid,uuid,text,text,text,timestamptz,text)', 'EXECUTE'),
    'only the worker may record a lookup failure';

  truncate public.payment_attempts, public.payment_transactions;
  insert into public.payment_attempts (store_id, environment, external_payment_id, status)
  values (brick_store, 'test', '112', 'pending');
  insert into public.payment_transactions (store_id, metadata_json, external_payment_id, status)
  values (pro_store, '{"environment":"production"}', '112', 'pending');
  assert (select count(*) = 2 from public.list_mercado_pago_reconciliation_targets()),
    'a payment ID in a different store or environment must not suppress a target';

  insert into public.payment_transactions (store_id, metadata_json, external_payment_id, status)
  select pro_store, '{"environment":"production"}', (1000 + n)::text, 'pending'
  from generate_series(1, 101) as series(n);
  assert (select count(*) = 100 from public.list_mercado_pago_reconciliation_targets()),
    'the worker must receive at most 100 payments across both sources';
end
$test$;

set role service_role;
do $test$
begin
  assert (select count(*) = 100 from public.list_mercado_pago_reconciliation_targets()),
    'the internal service role can run the same bounded selection as the cron job';
end
$test$;
reset role;
