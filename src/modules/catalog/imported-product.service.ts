import 'server-only';

import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { createOptionalAdminClient } from '@/lib/supabase/server';
import { checkStoreRole, storeOperationalRoles } from '@/modules/auth/auth.service';
import { enforceRateLimit, getRateLimitErrorMessage } from '@/modules/security/rate-limit.service';
import { activeStore } from '@/modules/stores/current-store';
import { importedProductEditSchema, maxProductPhotoBytes, productPhotoTypes, type ImportedProductDraft } from './imported-product';
import { normalizeProductDescription } from './product-description';

const errors: Record<string, string> = {
  forbidden: 'Você não tem permissão para editar o catálogo desta loja.',
  unavailable: 'Este produto não está disponível para edição neste painel.',
  bling_not_paused: 'Pause a integração com o Bling antes de editar este produto.',
  conflict: 'O cadastro mudou desde que foi aberto. Abra o produto novamente antes de salvar.',
  sku_taken: 'Este SKU já pertence a outro produto da loja.',
  promotion_above_price: 'O preço promocional precisa ser menor ou igual ao preço normal.',
  invalid_input: 'Revise os campos e as fotos do produto.',
};

const photoBucket = 'product-images';
const pausedBlingStates = new Set(['disconnected', 'disabled', 'planned', 'pending_credentials', 'error']);
const acceptedPhotoTypes = new Set<string>(productPhotoTypes);
const acceptedPhotoFormats = new Set(['jpeg', 'png', 'webp', 'heif']);
const saveResponse = z.object({ ok: z.literal(true), productId: z.uuid(), slug: z.string(), updatedAt: z.iso.datetime({ offset: true }) });

function failure(message: string) {
  return { ok: false as const, message };
}

async function getImportedProductAccess(storeId: string, productId: string) {
  if (storeId !== activeStore.id || !z.uuid().safeParse(productId).success) return failure(errors.unavailable);
  const access = await checkStoreRole(storeId, storeOperationalRoles);
  if (!access.allowed || !access.user) return failure(errors.forbidden);
  const admin = createOptionalAdminClient();
  return admin ? { ok: true as const, admin, actorId: access.user.id } : failure('O catálogo está indisponível. Tente novamente em instantes.');
}

export async function isBlingPausedForCatalog(storeId: string) {
  if (storeId !== activeStore.id) return false;
  const admin = createOptionalAdminClient();
  if (!admin) return false;
  const { data, error } = await admin.from('store_integrations')
    .select('environment, status').eq('store_id', storeId).eq('provider_key', 'bling');
  return !error && Boolean(
    data?.some(row => row.environment === 'production' && row.status === 'disconnected') &&
    data.every(row => pausedBlingStates.has(row.status)),
  );
}

export async function loadImportedProduct(storeId: string, productId: string) {
  const access = await getImportedProductAccess(storeId, productId);
  if (!access.ok) return access;
  const { admin } = access;
  if (!await isBlingPausedForCatalog(storeId)) return failure(errors.bling_not_paused);

  const [product, variants, images] = await Promise.all([
    admin.from('products').select('id, name, slug, description, status, updated_at')
      .eq('store_id', storeId).eq('id', productId).eq('external_provider', 'bling').maybeSingle(),
    admin.from('product_variants').select('id, sku, price, promotional_price, stock, weight, width, height, depth')
      .eq('store_id', storeId).eq('product_id', productId).limit(2),
    admin.from('product_images').select('id, url').eq('store_id', storeId).eq('product_id', productId).order('position').order('id'),
  ]);
  if (product.error || variants.error || images.error) return failure('Não foi possível carregar o cadastro do produto.');
  if (!product.data?.updated_at || variants.data?.length !== 1) return failure(errors.unavailable);

  const row = product.data;
  const variant = variants.data[0];
  const draft: ImportedProductDraft = {
    productId: row.id, variantId: variant.id, updatedAt: row.updated_at, slug: row.slug,
    fields: {
      name: row.name, description: normalizeProductDescription(row.description ?? undefined) ?? '',
      sku: variant.sku ?? '', status: row.status, price: String(variant.price),
      promotionalPrice: String(variant.promotional_price ?? ''), stock: String(variant.stock ?? 0),
      weight: String(variant.weight ?? ''), width: String(variant.width ?? ''),
      height: String(variant.height ?? ''), depth: String(variant.depth ?? ''),
    },
    images: images.data ?? [],
  };
  return { ok: true as const, draft };
}

async function prepareProductPhoto(file: File) {
  if (file.size < 1 || file.size > maxProductPhotoBytes || !acceptedPhotoTypes.has(file.type)) {
    throw new Error('invalid_product_photo');
  }
  const image = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 36_000_000 });
  const metadata = await image.metadata();
  if (!metadata.format || !acceptedPhotoFormats.has(metadata.format) || (metadata.pages ?? 1) > 1) {
    throw new Error('invalid_product_photo');
  }
  return image.rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 83 }).toBuffer();
}

export async function saveImportedProduct(storeId: string, body: unknown, files: File[] = []) {
  const parsed = importedProductEditSchema.safeParse(body);
  if (!parsed.success) return failure(parsed.error.issues[0]?.message ?? errors.invalid_input);
  const { productId, variantId, expectedUpdatedAt, changes, images } = parsed.data;
  const access = await getImportedProductAccess(storeId, productId);
  if (!access.ok) return access;
  const { admin, actorId } = access;

  if (changes.description !== undefined) changes.description = normalizeProductDescription(changes.description) ?? '';
  const gallery = images?.map(image => ({ ...image }));
  const fileEntries = gallery?.filter(image => 'file' in image) ?? [];
  if (fileEntries.length !== files.length || fileEntries.some(image => !('file' in image) || image.file >= files.length) ||
    files.reduce((sum, file) => sum + file.size, 0) > maxProductPhotoBytes) {
    return failure(errors.invalid_input);
  }

  const uploaded: string[] = [];
  const galleryRows: ({ id: string } | { url: string })[] = [];
  if (gallery) {
    // Check permissions, source, and stale forms before using Storage.
    if (files.length) {
      const draft = await loadImportedProduct(storeId, productId);
      if (!draft.ok) return draft;
      if (draft.draft.variantId !== variantId || draft.draft.updatedAt !== expectedUpdatedAt) return failure(errors.conflict);
      if (gallery.some(image => 'id' in image && !draft.draft.images.some(existing => existing.id === image.id))) return failure(errors.conflict);
      try {
        await enforceRateLimit({ scope: 'catalog_photo_upload', storeId, subject: actorId });
      } catch (error) {
        return failure(getRateLimitErrorMessage(error));
      }
    }

    for (const entry of gallery) {
      if (!('file' in entry)) {
        galleryRows.push(entry);
        continue;
      }
      let photo: Buffer;
      try {
        photo = await prepareProductPhoto(files[entry.file]);
      } catch {
        await discardUploads();
        return failure('Use uma foto JPG, PNG, WebP ou AVIF de até 4 MB e 36 megapixels.');
      }
      const path = `stores/${storeId}/catalog/${productId}/${randomUUID()}.webp`;
      const bucket = admin.storage.from(photoBucket);
      const { error } = await bucket.upload(path, photo, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
      if (error) {
        await discardUploads();
        return failure('Não foi possível enviar a foto. Tente novamente.');
      }
      uploaded.push(path);
      galleryRows.push({ url: bucket.getPublicUrl(path).data.publicUrl });
    }
  }

  const { data, error } = await admin.rpc('save_imported_catalog_product', {
    p_actor_id: actorId, p_store_id: storeId,
    p_payload: { productId, variantId, expectedUpdatedAt, ...changes, ...(gallery ? { images: galleryRows } : {}) },
  });
  if (error) {
    // Keep uploads on an unknown write outcome so a delayed commit cannot
    // reference an image that was already discarded.
    return failure('Não foi possível confirmar o salvamento. Abra o produto novamente para conferir.');
  }
  const saved = saveResponse.safeParse(data);
  if (!saved.success) {
    if (data?.ok === false) await discardUploads();
    return failure(errors[data?.code] ?? 'Não foi possível salvar o produto.');
  }
  return { ...saved.data, message: 'Produto salvo.' };

  async function discardUploads() {
    if (uploaded.length) await admin.storage.from(photoBucket).remove(uploaded).catch(() => undefined);
  }
}
