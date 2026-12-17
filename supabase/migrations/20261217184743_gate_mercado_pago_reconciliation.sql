-- Share the queue between pg_cron and the service-role worker. A fresh
-- updated_at does not extend the 24-hour eligibility window.
create function public.list_mercado_pago_reconciliation_targets()
returns table (
  store_id uuid,
  environment text,
  payment_id text,
  attempt_id uuid,
  transaction_order_id uuid,
  transaction_status text,
  transaction_updated_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $function$
  with eligible_attempts as (
    select attempt.id, attempt.store_id, attempt.order_id, attempt.environment,
      attempt.external_payment_id, attempt.updated_at
    from public.payment_attempts as attempt
    where attempt.provider = 'mercado_pago'
      and attempt.environment in ('production', 'test')
      and attempt.external_payment_id is not null and btrim(attempt.external_payment_id) <> ''
      and attempt.created_at >= now() - interval '24 hours'
      and (
        attempt.status in ('created', 'pending')
        or (
          attempt.status = 'error'
          and attempt.last_error ~ '^mercado_pago_lookup_failed:(408|429|5[0-9]{2}):'
          and attempt.updated_at <= now() - interval '5 minutes'
        )
      )
      -- A stale pending attempt must not reopen a payment already in financial review.
      and not exists (
        select 1
        from public.payment_transactions as txn
        where txn.store_id = attempt.store_id
          and txn.provider = attempt.provider
          and txn.external_payment_id = attempt.external_payment_id
          and txn.metadata_json ->> 'environment' = attempt.environment
          and (
            txn.order_id <> attempt.order_id
            or (
              (txn.status = 'error' or txn.last_error is not null)
              and not coalesce(
                txn.last_error ~ '^mercado_pago_lookup_failed:(408|429|5[0-9]{2}):'
                  and txn.updated_at <= now() - interval '5 minutes',
                false
              )
            )
          )
      )
  ), eligible_transactions as (
    select txn.store_id, txn.order_id, txn.metadata_json ->> 'environment' as environment,
      txn.external_payment_id, txn.status, txn.updated_at
    from public.payment_transactions as txn
    where txn.provider = 'mercado_pago'
      and txn.metadata_json ->> 'environment' in ('production', 'test')
      and txn.external_payment_id is not null and btrim(txn.external_payment_id) <> ''
      and txn.created_at >= now() - interval '24 hours'
      and (
        txn.last_error is null
        or (
          txn.last_error ~ '^mercado_pago_lookup_failed:(408|429|5[0-9]{2}):'
          and txn.updated_at <= now() - interval '5 minutes'
        )
      )
      and (
        (
          -- Recover a crash between persisting verified approval and transitioning the order.
          txn.status = 'approved' and txn.raw_status = 'approved'
          and txn.approved_at is not null and txn.processed_at is not null
          and exists (
            select 1
            from public.orders as order_record
            where order_record.id = txn.order_id and order_record.store_id = txn.store_id
              and order_record.payment_status in ('pending', 'failed')
              and order_record.status <> 'cancelled'
          )
        )
        or (
          (txn.status in ('created', 'pending') or (txn.status = 'error' and txn.last_error is not null))
          -- Payment attempts own their bookkeeping, even after they leave the queue.
          and not exists (
            select 1
            from public.payment_attempts as attempt
            where attempt.store_id = txn.store_id
              and attempt.provider = txn.provider
              and attempt.environment = txn.metadata_json ->> 'environment'
              and attempt.external_payment_id = txn.external_payment_id
          )
        )
      )
  )
  select coalesce(txn.store_id, attempt.store_id), coalesce(txn.environment, attempt.environment),
    coalesce(txn.external_payment_id, attempt.external_payment_id), attempt.id,
    txn.order_id, txn.status, txn.updated_at
  from eligible_transactions as txn
  full join eligible_attempts as attempt
    on attempt.store_id = txn.store_id and attempt.environment = txn.environment
    and attempt.external_payment_id = txn.external_payment_id
  order by coalesce(txn.updated_at, attempt.updated_at), 1, 2, 3
  limit 100;
$function$;

revoke all on function public.list_mercado_pago_reconciliation_targets() from public, anon, authenticated;
grant execute on function public.list_mercado_pago_reconciliation_targets() to service_role;

-- Lookup errors are operational evidence. Only update the selected snapshot,
-- leaving the financial status, provider data and original age intact.
create function public.record_mercado_pago_reconciliation_lookup_failure(
  target_store_id uuid,
  target_order_id uuid,
  target_environment text,
  target_payment_id text,
  target_status text,
  target_updated_at timestamptz,
  lookup_error text
)
returns void
language sql
security invoker
set search_path = ''
as $function$
  update public.payment_transactions as txn
  set last_error = lookup_error, updated_at = now()
  where txn.store_id = target_store_id and txn.order_id = target_order_id
    and txn.provider = 'mercado_pago' and txn.external_payment_id = target_payment_id
    and target_environment in ('production', 'test') and txn.metadata_json ->> 'environment' = target_environment
    and txn.status = target_status and txn.status in ('created', 'pending', 'approved', 'error')
    and txn.updated_at = target_updated_at
    and (txn.last_error is null or txn.last_error ~ '^mercado_pago_lookup_failed:(408|429|5[0-9]{2}):')
    and (lookup_error = 'mercado_pago_not_configured' or lookup_error ~ '^mercado_pago_lookup_failed(:[1-5][0-9]{2}:|$)');
$function$;

revoke all on function public.record_mercado_pago_reconciliation_lookup_failure(uuid, uuid, text, text, text, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.record_mercado_pago_reconciliation_lookup_failure(uuid, uuid, text, text, text, timestamptz, text)
  to service_role;

do $migration$
declare
  target_job_id bigint;
begin
  select jobid into strict target_job_id
  from cron.job
  where jobname = 'zalen-mercado-pago-reconcile';

  perform cron.alter_job(job_id := target_job_id, command := $command$
    select private.invoke_zalen_internal_job('/api/jobs/mercado-pago/reconcile')
    where exists (select 1 from public.list_mercado_pago_reconciliation_targets());
  $command$);
end
$migration$;
