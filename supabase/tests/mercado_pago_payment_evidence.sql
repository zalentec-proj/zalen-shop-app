-- Exercise the deployed trigger on a disposable copy of the transaction table.
begin;
create temporary table evidence_test (like public.payment_transactions including defaults including indexes);
do $setup$
declare installed_function regproc;
begin
  select tgfoid::regproc into installed_function from pg_catalog.pg_trigger
    where tgrelid = 'public.payment_transactions'::regclass and tgname = 'preserve_mercado_pago_payment_evidence'
      and tgenabled <> 'D';
  if found then
    execute format('create trigger preserve_mercado_pago_payment_evidence before update on evidence_test
      for each row execute function %s()', installed_function);
  end if;
end
$setup$;

create function pg_temp.expect_guard(command text, expected text) returns void language plpgsql as $test$
begin
  begin
    execute command;
  exception when raise_exception then
    if sqlerrm <> expected then raise; end if;
    return;
  end;
  raise exception 'expected guard %', expected;
end
$test$;

insert into evidence_test
  (store_id, order_id, provider, external_reference, external_payment_id, status, raw_status, metadata_json)
values ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001',
  'mercado_pago', 'test-order', '100', 'pending', 'pending', '{"environment":"production"}');
update evidence_test set status='error', raw_status='approved', last_error='payment_amount_mismatch';

-- The stale observer read 'pending' before the approval and now writes with ON CONFLICT.
select pg_temp.expect_guard($sql$
  insert into evidence_test (store_id, order_id, provider, external_reference, external_payment_id, status, raw_status, metadata_json)
  select store_id, order_id, provider, external_reference, external_payment_id, 'pending', 'pending', metadata_json from evidence_test
  on conflict (store_id, order_id, provider) do update set status=excluded.status, raw_status=excluded.raw_status
$sql$, 'payment_prior_approval_requires_review');
select pg_temp.expect_guard($sql$update evidence_test set external_payment_id='101'$sql$, 'payment_prior_approval_requires_review');
select pg_temp.expect_guard($sql$update evidence_test set metadata_json='{"environment":"test"}'$sql$, 'payment_environment_mismatch');
select pg_temp.expect_guard($sql$update evidence_test set status='created', raw_status=null$sql$, 'payment_prior_approval_requires_review');

update evidence_test set status='approved', raw_status='approved', last_error=null;
update evidence_test set status='approved', raw_status='approved'; -- idempotent repeat
select pg_temp.expect_guard($sql$update evidence_test set status='rejected', raw_status='rejected'$sql$, 'payment_prior_approval_requires_review');

savepoint before_reversal;
update evidence_test set status='refunded', raw_status='refunded';
select pg_temp.expect_guard($sql$update evidence_test set external_payment_id='101'$sql$, 'payment_prior_approval_requires_review');
select pg_temp.expect_guard($sql$update evidence_test set status='approved', raw_status='approved'$sql$, 'payment_prior_approval_requires_review');
rollback to before_reversal;
update evidence_test set status='cancelled', raw_status='charged_back';
update evidence_test set status='cancelled', raw_status='charged_back';
select pg_temp.expect_guard($sql$update evidence_test set status='pending', raw_status='pending'$sql$, 'payment_prior_approval_requires_review');
select pg_temp.expect_guard($sql$update evidence_test set status='approved', raw_status='approved'$sql$, 'payment_prior_approval_requires_review');
rollback;

begin;
do $rpc_test$
declare
  fixture_store uuid := gen_random_uuid();
  fixture_order uuid := gen_random_uuid();
begin
  insert into public.stores(id, slug, name) values (fixture_store, 'rpc-test-' || fixture_store, 'RPC test');
  insert into public.orders(id, store_id, order_number, total)
    values (fixture_order, fixture_store, 'TEST-LOCK', 324.90);
  insert into public.payment_transactions(store_id, order_id, provider, external_reference, external_payment_id,
      metadata_json, status, raw_status, amount, last_error)
    values (fixture_store, fixture_order, 'mercado_pago', fixture_order::text, '100',
      '{"environment":"production"}', 'error', 'approved', 324.90, 'payment_amount_mismatch');
  assert not public.approve_order_for_mercado_pago_payment(fixture_store, fixture_order, '100'),
    'a payment under review cannot approve the order';
  update public.payment_transactions set status='approved', last_error=null where order_id=fixture_order;
  assert not public.approve_order_for_mercado_pago_payment(fixture_store, fixture_order, '101'),
    'a different payment cannot approve the order';
  assert not public.approve_order_for_mercado_pago_payment(gen_random_uuid(), fixture_order, '100'),
    'a different store cannot approve the order';

  -- An approval observer paused after its upsert. The same payment has since been reversed.
  update public.payment_transactions set status='cancelled', raw_status='charged_back' where order_id=fixture_order;
  update public.orders set payment_status='failed' where id=fixture_order;
  assert not public.approve_order_for_mercado_pago_payment(fixture_store, fixture_order, '100'),
    'a stale approved observer must not restore a reversed order';
  assert (select payment_status='failed' from public.orders where id=fixture_order);
  assert not has_function_privilege('anon', 'public.approve_order_for_mercado_pago_payment(uuid,uuid,text)', 'EXECUTE');
  assert not has_function_privilege('authenticated', 'public.approve_order_for_mercado_pago_payment(uuid,uuid,text)', 'EXECUTE');
  assert has_function_privilege('service_role', 'public.approve_order_for_mercado_pago_payment(uuid,uuid,text)', 'EXECUTE');

  insert into public.orders(store_id, order_number, total) values (fixture_store, 'TEST-VALID', 1.05) returning id into fixture_order;
  insert into public.payment_transactions(store_id, order_id, provider, external_reference, external_payment_id,
    metadata_json, status, raw_status, amount) values (fixture_store, fixture_order, 'mercado_pago', fixture_order::text, '102',
    '{"environment":"production"}', 'approved', 'approved', 1.05);
  assert public.approve_order_for_mercado_pago_payment(fixture_store, fixture_order, '102');
  assert not public.approve_order_for_mercado_pago_payment(fixture_store, fixture_order, '102');
  assert (select payment_status='paid' and status='confirmed' from public.orders where id=fixture_order);
end
$rpc_test$;
rollback;
