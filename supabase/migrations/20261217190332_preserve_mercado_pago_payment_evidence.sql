-- ON CONFLICT DO UPDATE acquires the row lock before this trigger. A late
-- observer must validate against the current row, even if its earlier read was pending.
create function private.preserve_mercado_pago_payment_evidence()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  prior_environment text := old.metadata_json ->> 'environment';
  keep_approval boolean := old.status = 'approved' or coalesce(old.raw_status = 'approved', false);
  keep_refund boolean := old.status = 'refunded' or coalesce(old.raw_status = 'refunded', false);
  keep_chargeback boolean := coalesce(old.raw_status = 'charged_back', false);
  incoming_state text := coalesce(new.raw_status, new.status);
  approval boolean := incoming_state = 'approved' and new.status in ('approved', 'error');
  refund boolean := incoming_state = 'refunded' and new.status in ('refunded', 'error');
  chargeback boolean := incoming_state = 'charged_back' and new.status in ('cancelled', 'error');
begin
  if old.provider <> 'mercado_pago' then return new; end if;

  if prior_environment in ('production', 'test')
     and prior_environment is distinct from (new.metadata_json ->> 'environment') then
    raise exception using errcode = 'P0001', message = 'payment_environment_mismatch';
  end if;

  if not (keep_approval or keep_refund or keep_chargeback) then return new; end if;
  if new.external_payment_id is distinct from old.external_payment_id
     or new.store_id is distinct from old.store_id
     or new.order_id is distinct from old.order_id
     or new.provider is distinct from old.provider
     or (keep_approval and not (approval or refund or chargeback))
     or (keep_refund and not refund)
     or (keep_chargeback and not chargeback) then
    raise exception using errcode = 'P0001', message = 'payment_prior_approval_requires_review';
  end if;
  return new;
end
$function$;

revoke all on function private.preserve_mercado_pago_payment_evidence() from public, anon, authenticated;

create trigger preserve_mercado_pago_payment_evidence before update on public.payment_transactions
for each row execute function private.preserve_mercado_pago_payment_evidence();

-- Re-read the payment at write time: an approval upsert can have been followed
-- by a chargeback before the earlier observer is ready to confirm the order.
create function public.approve_order_for_mercado_pago_payment(p_store_id uuid, p_order_id uuid, p_payment_id text)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  confirmed_amount numeric;
begin
  select txn.amount into confirmed_amount
  from public.payment_transactions as txn
  where txn.store_id = p_store_id and txn.order_id = p_order_id and txn.provider = 'mercado_pago'
    and txn.external_payment_id = p_payment_id and txn.status = 'approved'
    and txn.raw_status = 'approved' and txn.last_error is null
  for update;
  if not found then return false; end if;

  update public.orders
    set payment_status = 'paid', status = 'confirmed', updated_at = now()
    where id = p_order_id and store_id = p_store_id and total = confirmed_amount
      and payment_status in ('pending', 'failed') and status <> 'cancelled';
  return found;
end
$function$;

revoke all on function public.approve_order_for_mercado_pago_payment(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.approve_order_for_mercado_pago_payment(uuid, uuid, text) to service_role;
