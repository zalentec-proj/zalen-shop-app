begin;
insert into auth.users(id, email) values
  ('41000000-0000-4000-8000-000000000001', 'merchant@bling-catalog.invalid'),
  ('41000000-0000-4000-8000-000000000002', 'viewer@bling-catalog.invalid');
insert into public.stores(id, name, slug, status) values
  ('00000000-0000-0000-0000-000000000001', 'Brasil Drones Fixture', 'brasil-drones', 'active'),
  ('41000000-0000-4000-8000-000000000003', 'Other Store Fixture', 'other-fixture', 'active');
insert into public.store_memberships(store_id, user_id, role) values
  ('00000000-0000-0000-0000-000000000001', '41000000-0000-4000-8000-000000000001', 'store_admin'),
  ('00000000-0000-0000-0000-000000000001', '41000000-0000-4000-8000-000000000002', 'store_viewer'),
  ('41000000-0000-4000-8000-000000000003', '41000000-0000-4000-8000-000000000001', 'store_admin');
insert into public.store_integrations(store_id, provider_key, environment, status) values
  ('00000000-0000-0000-0000-000000000001', 'bling', 'production', 'disconnected'),
  ('00000000-0000-0000-0000-000000000001', 'bling', 'sandbox', 'pending_credentials'),
  ('41000000-0000-4000-8000-000000000003', 'bling', 'production', 'disconnected');
insert into public.products(id, store_id, external_provider, external_id, name, slug, description, status, free_shipping, updated_at) values
  ('41000000-0000-4000-8000-000000000004', '00000000-0000-0000-0000-000000000001', 'bling', 'import-1', 'Peça importada', 'peca-importada', '<p>Descrição original</p>', 'active', true, '2026-12-16T20:00:00.000001Z'),
  ('41000000-0000-4000-8000-000000000005', '00000000-0000-0000-0000-000000000001', 'bling', 'import-2', 'Outra peça', 'outra-peca', null, 'draft', false, '2026-12-16T20:00:00.000001Z'),
  ('41000000-0000-4000-8000-000000000006', '41000000-0000-4000-8000-000000000003', 'bling', 'import-1', 'Produto de outra loja', 'outra-loja', null, 'draft', false, '2026-12-16T20:00:00.000001Z');
insert into public.product_variants(id, store_id, product_id, external_id, sku, price, promotional_price, stock, weight, width, height, depth, attributes_json) values
  ('41000000-0000-4000-8000-000000000007', '00000000-0000-0000-0000-000000000001', '41000000-0000-4000-8000-000000000004', 'variant-1', 'SKU-1', 65, 59, 6, .15, 1200, 700, 1600, '{"model":"Mini 2"}'),
  ('41000000-0000-4000-8000-000000000008', '00000000-0000-0000-0000-000000000001', '41000000-0000-4000-8000-000000000005', 'variant-2', 'SKU-2', 100, null, 1, .15, 12, 7, 16, '{}');
insert into public.categories(id, store_id, name, slug) values
  ('41000000-0000-4000-8000-000000000009', '00000000-0000-0000-0000-000000000001', 'Peças', 'pecas'),
  ('41000000-0000-4000-8000-000000000010', '00000000-0000-0000-0000-000000000001', 'Mini', 'mini');
insert into public.product_categories(product_id, category_id) values
  ('41000000-0000-4000-8000-000000000004', '41000000-0000-4000-8000-000000000009'),
  ('41000000-0000-4000-8000-000000000004', '41000000-0000-4000-8000-000000000010');
insert into public.product_images(id, store_id, product_id, variant_id, url, alt, position) values
  ('41000000-0000-4000-8000-000000000011', '00000000-0000-0000-0000-000000000001', '41000000-0000-4000-8000-000000000004', null, 'https://example.com/original.jpg', 'Original', 0),
  ('41000000-0000-4000-8000-000000000012', '00000000-0000-0000-0000-000000000001', '41000000-0000-4000-8000-000000000004', '41000000-0000-4000-8000-000000000007', 'https://example.com/side.webp', 'Lateral', 1),
  ('41000000-0000-4000-8000-000000000013', '00000000-0000-0000-0000-000000000001', '41000000-0000-4000-8000-000000000005', null, 'https://example.com/other.jpg', 'Outro produto', 0);

set local role service_role;
do $$
declare
  merchant uuid := '41000000-0000-4000-8000-000000000001';
  viewer uuid := '41000000-0000-4000-8000-000000000002';
  brasil uuid := '00000000-0000-0000-0000-000000000001';
  other_store uuid := '41000000-0000-4000-8000-000000000003';
  product uuid := '41000000-0000-4000-8000-000000000004';
  payload jsonb := '{"productId":"41000000-0000-4000-8000-000000000004","variantId":"41000000-0000-4000-8000-000000000007","expectedUpdatedAt":"2026-12-16T20:00:00.000001Z","name":"Peça atualizada","price":74.9,"weight":0.15,"width":12,"height":7,"depth":16}';
  saved jsonb;
begin
  assert (public.save_imported_catalog_product(viewer, brasil, payload)->>'code') = 'forbidden', 'viewer edited an imported product';
  assert (public.save_imported_catalog_product(merchant, other_store, payload || '{"productId":"41000000-0000-4000-8000-000000000006"}')->>'code') = 'unavailable', 'feature leaked to another store';
  assert (public.save_imported_catalog_product(merchant, brasil, payload || '{"productId":"41000000-0000-4000-8000-000000000006"}')->>'code') = 'conflict', 'cross-store record accepted';
  update public.store_integrations set status='connected' where store_id=brasil and provider_key='bling' and environment='sandbox';
  assert (public.save_imported_catalog_product(merchant, brasil, payload)->>'code') = 'bling_not_paused', 'another connected environment did not block save';
  update public.store_integrations set status='pending_credentials' where store_id=brasil and provider_key='bling' and environment='sandbox';

  saved := public.save_imported_catalog_product(merchant, brasil, payload);
  assert saved->>'ok' = 'true' and saved->>'slug' = 'peca-importada', 'price and dimensions must save on the same product';
  assert exists(select 1 from public.products where id=product and external_provider='bling' and external_id='import-1' and name='Peça atualizada' and description='<p>Descrição original</p>' and status='active' and free_shipping), 'untouched product data changed';
  assert exists(select 1 from public.product_variants where product_id=product and external_id='variant-1' and sku='SKU-1' and price=74.9 and promotional_price=59 and stock=6 and width=12 and height=7 and depth=16 and attributes_json->>'model'='Mini 2'), 'price, dimensions or identity not preserved';
  assert (select count(*) from public.product_images where product_id=product) = 2, 'saving price replaced the gallery';
  assert (select count(*) from public.product_categories where product_id=product) = 2, 'editing erased category assignments';
  assert (public.save_imported_catalog_product(merchant, brasil, payload)->>'code') = 'conflict', 'stale edit accepted';

  payload := payload || jsonb_build_object('expectedUpdatedAt', saved->>'updatedAt');
  assert (public.save_imported_catalog_product(merchant, brasil, payload || '{"price":70,"images":[{"id":"41000000-0000-4000-8000-000000000013"}]}')->>'code') = 'conflict', 'used another product photo';
  assert (public.save_imported_catalog_product(merchant, brasil, payload || '{"images":[{"url":"javascript:alert(1)"}]}')->>'code') = 'invalid_input', 'accepted an unsafe photo';
  assert (public.save_imported_catalog_product(merchant, brasil, payload || '{"sku":"SKU-2"}')->>'code') = 'sku_taken', 'allowed duplicate SKU';
  assert (select price from public.product_variants where product_id=product) = 74.9, 'failed gallery edit changed price';

  saved := public.save_imported_catalog_product(merchant, brasil, payload || '{"description":"Descrição nova","promotionalPrice":null,"images":[{"id":"41000000-0000-4000-8000-000000000012"},{"url":"https://example.com/new.jpg"}]}');
  assert saved->>'ok'='true', 'description and gallery edit failed';
  assert exists(select 1 from public.product_images where product_id=product and id='41000000-0000-4000-8000-000000000012' and position=0 and alt='Lateral' and variant_id='41000000-0000-4000-8000-000000000007'), 'retained photo lost its original metadata';
  assert exists(select 1 from public.product_images where product_id=product and url='https://example.com/new.jpg' and position=1), 'new photo not added';
  assert not exists(select 1 from public.product_images where id='41000000-0000-4000-8000-000000000011'), 'removed photo still listed';
  assert (select description from public.products where id=product) = 'Descrição nova', 'description not updated';
  assert (select promotional_price is null from public.product_variants where product_id=product), 'clear promotion failed';
end;
$$;
reset role;
do $$
begin
  assert not has_function_privilege('anon', 'public.save_imported_catalog_product(uuid,uuid,jsonb)', 'EXECUTE'), 'anon has RPC execute';
  assert not has_function_privilege('authenticated', 'public.save_imported_catalog_product(uuid,uuid,jsonb)', 'EXECUTE'), 'authenticated has RPC execute';
end;
$$;
rollback;
