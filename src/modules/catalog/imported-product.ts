import { z } from 'zod';
import { isTemporaryBlingImageUrl } from './catalog-image-url';
import { manualProductSchema } from './manual-product';

export const maxImportedProductPhotos = 20;
export const maxProductPhotoBytes = 4_000_000;
export const productPhotoTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] as const;

export const importedProductPhotoUrl = z.string().trim().max(1024).refine(value => {
  try {
    const url = new URL(value);
    const expiresOrNeedsAuth = [...url.searchParams.keys()].some(key =>
      /^(access_token|token|expires|signature|x-amz-.*|x-goog-signature)$/i.test(key),
    );
    return /^https:\/\/[^/@\s]+\/[^\s?#]+\.(png|jpe?g|webp|avif)(\?[^\s#]*)?$/i.test(value) &&
      !url.username && !url.password && !expiresOrNeedsAuth && !isTemporaryBlingImageUrl(value);
  } catch {
    return false;
  }
}, 'Use um link HTTPS permanente de imagem JPG, PNG, WebP ou AVIF.');

export const importedProductChangeSchema = manualProductSchema.pick({
  name: true, description: true, sku: true, price: true, stock: true,
  status: true, weight: true, width: true, height: true, depth: true,
}).extend({
  promotionalPrice: z.union([z.literal('').transform(() => null), manualProductSchema.shape.price]),
}).partial();

const galleryEntry = z.union([
  z.strictObject({ id: z.uuid() }),
  z.strictObject({ url: importedProductPhotoUrl }),
  z.strictObject({ file: z.number().int().min(0).max(maxImportedProductPhotos - 1) }),
]);

export const importedProductEditSchema = z.strictObject({
  productId: z.uuid(),
  variantId: z.uuid(),
  expectedUpdatedAt: z.iso.datetime({ offset: true }),
  changes: importedProductChangeSchema,
  images: z.array(galleryEntry).max(maxImportedProductPhotos).optional(),
}).refine(({ images }) => !images || new Set(images.map(image => JSON.stringify(image))).size === images.length,
  'Cada foto deve aparecer uma única vez na galeria.');

export type ImportedProductFields = Required<z.input<typeof importedProductChangeSchema>>;

export type ImportedProductDraft = {
  productId: string;
  variantId: string;
  slug: string;
  updatedAt: string;
  fields: ImportedProductFields;
  images: { id: string; url: string }[];
};
