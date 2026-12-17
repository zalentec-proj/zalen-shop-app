'use client';

import Link from 'next/link';
import { ArrowDown, ArrowUp, ImagePlus, Trash2 } from 'lucide-react';
import { useActionState, useRef, useState, type ChangeEvent } from 'react';
import { SafeCatalogImage } from '@/components/ui/SafeCatalogImage';
import {
  importedProductPhotoUrl, maxImportedProductPhotos, maxProductPhotoBytes, productPhotoTypes,
  type ImportedProductDraft, type ImportedProductFields,
} from '@/modules/catalog/imported-product';
import { saveImportedProductAction } from './catalog-actions';

const fieldClass = 'mt-1.5 w-full rounded-lg border border-white/10 bg-[#050A14] px-3 py-2.5 text-sm text-white outline-none focus:border-blue-400';
const photoButton = 'rounded-md border border-white/10 p-1.5 text-slate-300 hover:border-blue-400 hover:text-white disabled:opacity-40';
const fieldsetClass = 'space-y-4 rounded-xl border border-white/10 bg-[#081225] p-4 sm:p-6';
type Result = Awaited<ReturnType<typeof saveImportedProductAction>>;

type Photo = { key: string; url: string; id?: string; file?: File };

export function ImportedProductEditor({ initial, saved }: { initial: ImportedProductDraft; saved: boolean }) {
  const [fields, setFields] = useState(initial.fields);
  const [photos, setPhotos] = useState<Photo[]>(initial.images.map(image => ({ ...image, key: image.id })));
  const [link, setLink] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [photosChanged, setPhotosChanged] = useState(false);
  const [savedNoticeVisible, setSavedNoticeVisible] = useState(saved);
  const nextPhotoKey = useRef(0);
  const [result, submit, pending] = useActionState<Result | null, FormData>(async () => {
    setSavedNoticeVisible(false);
    const changes = Object.fromEntries(Object.entries(fields).filter(([key, value]) => initial.fields[key as keyof ImportedProductFields] !== value));
    const form = new FormData();
    let fileIndex = 0;
    const images = photosChanged ? photos.map(photo => {
      if (photo.id) return { id: photo.id };
      if (!photo.file) return { url: photo.url };
      form.append('photo', photo.file);
      return { file: fileIndex++ };
    }) : undefined;
    form.set('product', JSON.stringify({
      productId: initial.productId, variantId: initial.variantId,
      expectedUpdatedAt: initial.updatedAt, changes, images,
    }));

    try {
      const response = await saveImportedProductAction(form);
      if (response.ok) window.location.replace(`/admin/produtos/${response.productId}/editar?salvo=1`);
      return response;
    } catch {
      return { ok: false, message: 'Não foi possível confirmar o salvamento. Seus dados continuam preenchidos.' };
    }
  }, null);

  function input(key: keyof ImportedProductFields, label: string, options: { required?: boolean; inputMode?: 'decimal' | 'numeric'; maxLength?: number } = {}) {
    return <label className="block text-xs text-slate-300">
      {label}
      <input value={fields[key]} onChange={event => setFields(previous => ({ ...previous, [key]: event.target.value }))} className={fieldClass} {...options} />
    </label>;
  }

  function changeGallery(next: Photo[]) {
    setPhotos(next);
    setPhotosChanged(true);
    setPhotoError('');
  }

  function movePhoto(index: number, offset: -1 | 1) {
    const next = [...photos];
    const destination = index + offset;
    if (destination < 0 || destination >= next.length) return;
    [next[index], next[destination]] = [next[destination], next[index]];
    changeGallery(next);
  }

  function addLink() {
    const parsed = importedProductPhotoUrl.safeParse(link);
    if (!parsed.success) { setPhotoError(parsed.error.issues[0].message); return; }
    if (photos.some(photo => photo.url === parsed.data)) { setPhotoError('Esse link já está na galeria.'); return; }
    if (photos.length >= maxImportedProductPhotos) { setPhotoError('A galeria comporta até 20 fotos.'); return; }
    changeGallery([...photos, { key: `new-${nextPhotoKey.current++}`, url: parsed.data }]);
    setLink('');
  }

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!files.length) return;
    if (photos.length + files.length > maxImportedProductPhotos) { setPhotoError('A galeria comporta até 20 fotos.'); return; }
    if (files.some(file => !file.size || !productPhotoTypes.some(type => type === file.type))) {
      setPhotoError('Selecione fotos nos formatos JPG, PNG, WebP ou AVIF.');
      return;
    }
    const total = photos.reduce((sum, photo) => sum + (photo.file?.size ?? 0), 0) + files.reduce((sum, file) => sum + file.size, 0);
    if (total > maxProductPhotoBytes) { setPhotoError('Cada envio aceita até 4 MB de fotos. Salve em etapas para adicionar mais.'); return; }
    changeGallery([...photos, ...files.map(file => ({ key: `new-${nextPhotoKey.current++}`, url: '', file }))]);
  }

  return <form action={submit} aria-busy={pending} className="mt-5 max-w-4xl space-y-5">
    <fieldset disabled={pending || result?.ok} className={fieldsetClass}>
      <legend className="px-2 text-sm font-semibold text-white">Cadastro</legend>
      {input('name', 'Nome do produto', { required: true, maxLength: 200 })}
      <label htmlFor="imported-product-description" className="block text-xs text-slate-300">Descrição
        <textarea id="imported-product-description" value={fields.description} onChange={event => setFields(previous => ({ ...previous, description: event.target.value }))}
          rows={7} maxLength={10000} className={fieldClass} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        {input('price', 'Preço (R$)', { required: true, inputMode: 'decimal' })}
        {input('promotionalPrice', 'Preço promocional (R$)', { inputMode: 'decimal' })}
        {input('sku', 'SKU / código interno', { maxLength: 80 })}
        {input('stock', 'Estoque disponível', { required: true, inputMode: 'numeric' })}
        <label className="block text-xs text-slate-300">Publicação
          <select value={fields.status} onChange={event => setFields(previous => ({ ...previous, status: event.target.value as ImportedProductFields['status'] }))} className={fieldClass}>
            <option value="active">Publicado</option><option value="inactive">Oculto</option><option value="draft">Rascunho</option>
          </select>
        </label>
      </div>
    </fieldset>

    <fieldset disabled={pending || result?.ok} className={fieldsetClass}>
      <legend className="px-2 text-sm font-semibold text-white">Fotos</legend>
      {photos.length > 0 && <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((photo, index) => <li key={photo.key} className="overflow-hidden rounded-lg border border-white/10 bg-[#050A14]">
          {photo.file ? <div className="flex aspect-square flex-col items-center justify-center gap-2 p-3 text-center text-xs text-slate-300">
            <ImagePlus size={20} aria-hidden="true" /><span className="max-w-full truncate">{photo.file.name}</span><span>Pronta para envio</span>
          </div> : <SafeCatalogImage src={photo.url} alt={`Foto ${index + 1} do produto`} loading="lazy" className="aspect-square w-full object-contain" />}
          <div className="flex flex-wrap items-center justify-between gap-2 p-2">
            <span className="text-xs text-slate-300">{index === 0 ? 'Capa' : `Foto ${index + 1}`}</span>
            <div className="flex gap-1">
              <button type="button" className={photoButton} onClick={() => movePhoto(index, -1)} disabled={index === 0} title="Subir foto" aria-label={`Mover foto ${index + 1} para frente`}><ArrowUp size={15} aria-hidden="true" /></button>
              <button type="button" className={photoButton} onClick={() => movePhoto(index, 1)} disabled={index === photos.length - 1} title="Descer foto" aria-label={`Mover foto ${index + 1} para trás`}><ArrowDown size={15} aria-hidden="true" /></button>
              <button type="button" className={photoButton} onClick={() => changeGallery(photos.filter((_, position) => position !== index))} title="Remover foto" aria-label={`Remover foto ${index + 1}`}><Trash2 size={15} aria-hidden="true" /></button>
            </div>
          </div>
        </li>)}
      </ol>}
      <label className="block text-xs text-slate-300">Enviar fotos
        <input type="file" accept={productPhotoTypes.join(',')} multiple onChange={addFiles} className={`${fieldClass} file:mr-3 file:rounded file:border-0 file:bg-blue-700 file:px-2 file:py-1 file:text-white`} />
      </label>
      <p className="text-xs text-slate-400">A primeira foto é a capa. Envie até 4 MB por vez em JPG, PNG, WebP ou AVIF.</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-48 grow text-xs text-slate-300">Link de uma foto
          <input type="text" inputMode="url" value={link} onChange={event => setLink(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter') { event.preventDefault(); addLink(); }
          }} maxLength={1024} placeholder="https://" className={fieldClass} />
        </label>
        <button type="button" onClick={addLink} className="rounded-lg border border-white/15 px-3 py-2.5 text-sm font-semibold text-white">Adicionar link</button>
      </div>
      {photoError && <p role="alert" className="text-sm text-rose-200">{photoError}</p>}
    </fieldset>

    <fieldset disabled={pending || result?.ok} className={fieldsetClass}>
      <legend className="px-2 text-sm font-semibold text-white">Embalagem para envio</legend>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {input('weight', 'Peso (kg)', { inputMode: 'decimal' })}
        {input('width', 'Largura (cm)', { inputMode: 'decimal' })}
        {input('height', 'Altura (cm)', { inputMode: 'decimal' })}
        {input('depth', 'Comprimento (cm)', { inputMode: 'decimal' })}
      </div>
    </fieldset>

    {result && !result.ok && <p role="alert" className="rounded-lg border border-rose-400/20 bg-rose-400/5 p-4 text-sm text-rose-100">{result.message}</p>}
    {savedNoticeVisible && <p role="status" className="rounded-lg border border-emerald-400/20 bg-emerald-400/5 p-4 text-sm text-emerald-100">Produto salvo.</p>}
    <div className="flex flex-wrap items-center gap-4">
      <button type="submit" disabled={pending || result?.ok} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50">{pending ? 'Salvando…' : 'Salvar produto'}</button>
      <Link href={`/admin/produtos?record=${initial.productId}`} className="text-xs font-semibold text-blue-300 hover:underline">Voltar ao catálogo</Link>
    </div>
  </form>;
}
