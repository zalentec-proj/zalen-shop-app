-- Scope this rollout to the Brasil Drones store. Only the trusted server
-- service can call the function. The catalog keeps its ERP provenance.
create function public.save_imported_catalog_product(p_actor_id uuid, p_store_id uuid, p_payload jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_product public.products%rowtype;
  v_variant public.product_variants%rowtype;
  v_updated_at timestamptz;
  v_price numeric;
  v_promotion numeric;
  v_key text;
  v_image jsonb;
  v_position bigint;
  v_image_id uuid;
  v_kept_images uuid[] := array[]::uuid[];
begin
  if p_store_id is distinct from '00000000-0000-0000-0000-000000000001'::uuid then
    return jsonb_build_object('ok', false, 'code', 'unavailable');
  end if;
  if p_actor_id is null or not (
    exists(select from public.platform_users where user_id=p_actor_id and role in ('platform_owner','platform_admin'))
    or exists(select from public.store_memberships where store_id=p_store_id and user_id=p_actor_id and role in ('store_owner','store_admin','store_operator'))
    or exists(select from public.memberships where store_id=p_store_id and user_id=p_actor_id and role in ('owner','admin','operator'))
  ) then
    return jsonb_build_object('ok', false, 'code', 'forbidden');
  end if;

  perform 1 from public.stores where id=p_store_id and status='active' for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'unavailable'); end if;

  -- Serialize against reconnecting the existing integration rows.
  perform 1 from public.store_integrations where store_id=p_store_id and provider_key='bling'
    order by id for update;
  if not exists(select from public.store_integrations where store_id=p_store_id and provider_key='bling' and environment='production' and status='disconnected')
    or exists(select from public.store_integrations where store_id=p_store_id and provider_key='bling' and status not in ('disconnected','disabled','planned','pending_credentials','error')) then
    return jsonb_build_object('ok', false, 'code', 'bling_not_paused');
  end if;

  if jsonb_typeof(p_payload) is distinct from 'object'
    or p_payload->>'productId' is null or p_payload->>'variantId' is null
    or p_payload->>'expectedUpdatedAt' is null then
    return jsonb_build_object('ok', false, 'code', 'invalid_input');
  end if;

  select * into v_product from public.products
    where store_id=p_store_id and id=(p_payload->>'productId')::uuid and external_provider='bling'
    for update;
  if not found or v_product.updated_at is distinct from (p_payload->>'expectedUpdatedAt')::timestamptz then
    return jsonb_build_object('ok', false, 'code', 'conflict');
  end if;
  select * into v_variant from public.product_variants
    where store_id=p_store_id and product_id=v_product.id and id=(p_payload->>'variantId')::uuid
    for update;
  if not found or exists(select from public.product_variants where store_id=p_store_id and product_id=v_product.id and id<>v_variant.id) then
    return jsonb_build_object('ok', false, 'code', 'conflict');
  end if;

  if (p_payload ? 'name' and coalesce(length(p_payload->>'name'),0) not between 2 and 200)
    or (p_payload ? 'description' and coalesce(length(p_payload->>'description'),10001)>10000)
    or (p_payload ? 'sku' and coalesce(length(p_payload->>'sku'),81)>80)
    or (p_payload ? 'status' and coalesce(p_payload->>'status','') not in ('draft','active','inactive'))
    or (p_payload ? 'stock' and (coalesce(p_payload->>'stock','') !~ '^\d{1,6}$')) then
    return jsonb_build_object('ok', false, 'code', 'invalid_input');
  end if;
  if p_payload ? 'sku' and p_payload->>'sku'<>'' and exists(
    select from public.product_variants where store_id=p_store_id and id<>v_variant.id and upper(sku)=upper(p_payload->>'sku')
  ) then return jsonb_build_object('ok', false, 'code', 'sku_taken'); end if;

  foreach v_key in array array['price','promotionalPrice','weight','width','height','depth'] loop
    if p_payload ? v_key then
      if p_payload->>v_key is null then
        if v_key='price' then return jsonb_build_object('ok', false, 'code', 'invalid_input'); end if;
      elsif v_key in ('price','promotionalPrice') then
        if (p_payload->>v_key) !~ '^\d{1,7}(\.\d{1,2})?$' then
          return jsonb_build_object('ok', false, 'code', 'invalid_input');
        end if;
      elsif (p_payload->>v_key) !~ '^\d{1,4}(\.\d{1,3})?$' or (p_payload->>v_key)::numeric>9999 then
        return jsonb_build_object('ok', false, 'code', 'invalid_input');
      end if;
    end if;
  end loop;
  v_price := coalesce((p_payload->>'price')::numeric, v_variant.price);
  v_promotion := case when p_payload ? 'promotionalPrice' then (p_payload->>'promotionalPrice')::numeric else v_variant.promotional_price end;
  if (p_payload ? 'price' or p_payload ? 'promotionalPrice') and v_promotion>v_price then
    return jsonb_build_object('ok', false, 'code', 'promotion_above_price');
  end if;

  if p_payload ? 'images' then
    if jsonb_typeof(p_payload->'images') is distinct from 'array' then
      return jsonb_build_object('ok', false, 'code', 'invalid_input');
    end if;
    if jsonb_array_length(p_payload->'images')>20 then
      return jsonb_build_object('ok', false, 'code', 'invalid_input');
    end if;
    for v_image in select value from jsonb_array_elements(p_payload->'images') loop
      if jsonb_typeof(v_image) is distinct from 'object' or (v_image ? 'id')=(v_image ? 'url') then
        return jsonb_build_object('ok', false, 'code', 'invalid_input');
      end if;
      if v_image ? 'id' then
        if not exists(select from public.product_images where store_id=p_store_id and product_id=v_product.id and id=(v_image->>'id')::uuid) then
          return jsonb_build_object('ok', false, 'code', 'conflict');
        end if;
      elsif coalesce(length(v_image->>'url'),0) not between 1 and 1024
        or (v_image->>'url') !~* '^https://[^/@[:space:]]+/[^[:space:]?#]+\.(png|jpe?g|webp|avif)(\?[^[:space:]#]*)?$' then
        return jsonb_build_object('ok', false, 'code', 'invalid_input');
      end if;
    end loop;
    if exists(select from jsonb_array_elements(p_payload->'images') image group by image having count(*)>1) then
      return jsonb_build_object('ok', false, 'code', 'invalid_input');
    end if;
  end if;

  if (p_payload - array['productId','variantId','expectedUpdatedAt']) = '{}'::jsonb then
    return jsonb_build_object('ok', true, 'productId', v_product.id, 'slug', v_product.slug, 'updatedAt', v_product.updated_at);
  end if;

  update public.products set name=coalesce(p_payload->>'name', name),
    description=case when p_payload ? 'description' then nullif(p_payload->>'description','') else description end,
    status=coalesce(p_payload->>'status', status), updated_at=clock_timestamp()
    where store_id=p_store_id and id=v_product.id returning updated_at into v_updated_at;
  update public.product_variants set price=v_price, promotional_price=v_promotion,
    sku=case when p_payload ? 'sku' then nullif(p_payload->>'sku','') else sku end,
    stock=coalesce((p_payload->>'stock')::integer, stock),
    weight=case when p_payload ? 'weight' then (p_payload->>'weight')::numeric else weight end,
    width=case when p_payload ? 'width' then (p_payload->>'width')::numeric else width end,
    height=case when p_payload ? 'height' then (p_payload->>'height')::numeric else height end,
    depth=case when p_payload ? 'depth' then (p_payload->>'depth')::numeric else depth end
    where store_id=p_store_id and product_id=v_product.id and id=v_variant.id;

  if p_payload ? 'images' then
    for v_image, v_position in select value, ordinality-1 from jsonb_array_elements(p_payload->'images') with ordinality loop
      if v_image ? 'id' then
        update public.product_images set position=v_position where store_id=p_store_id and product_id=v_product.id and id=(v_image->>'id')::uuid
          returning id into v_image_id;
      else
        insert into public.product_images(store_id, product_id, url, alt, position)
          values(p_store_id, v_product.id, v_image->>'url', coalesce(p_payload->>'name',v_product.name), v_position)
          returning id into v_image_id;
      end if;
      v_kept_images := array_append(v_kept_images, v_image_id);
    end loop;
    delete from public.product_images where store_id=p_store_id and product_id=v_product.id and id<>all(v_kept_images);
  end if;
  return jsonb_build_object('ok', true, 'productId', v_product.id, 'slug', v_product.slug, 'updatedAt', v_updated_at);
exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then
  return jsonb_build_object('ok', false, 'code', 'invalid_input');
end;
$$;

revoke all on function public.save_imported_catalog_product(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.save_imported_catalog_product(uuid,uuid,jsonb) to service_role;
