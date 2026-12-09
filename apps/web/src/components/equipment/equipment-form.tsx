'use client';

import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import type { FieldDefinition } from '@ctf/shared';
import { api } from '@/lib/api';
import { applyServerErrors } from '@/lib/forms';
import type { EquipmentCategory, EquipmentDetail } from '@/lib/types';
import { CategoryIcon } from '@/components/icons';
import { PhotoUploader, type Uploaded } from '@/components/photo-uploader';
import { Alert, Button, Field, Input, Select, Spinner, Textarea } from '@/components/ui';
import { cn } from '@/lib/format';

interface FormValues {
  categoryId: string;
  typeId: string;
  name: string;
  brand: string;
  model: string;
  serialNumber: string;
  purchaseDate: string;
  installationDate: string;
  warrantyExpiry: string;
  location: string;
  remarks: string;
  customFields: Record<string, string>;
}

const d = (v: string | null | undefined) => (v ? v.slice(0, 10) : '');

export function EquipmentForm({ existing, customerId, onSaved }: { existing?: EquipmentDetail; customerId?: string; onSaved: (e: EquipmentDetail) => void }) {
  const { data: cats, isLoading } = useQuery({ queryKey: ['equipment-categories'], queryFn: () => api.get<EquipmentCategory[]>('/public/equipment-categories'), staleTime: 300_000 });
  const [photos, setPhotos] = useState<Uploaded[]>([]);
  const [error, setErr] = useState<string | null>(null);
  const { register, handleSubmit, watch, setValue, setError, formState: { errors, isSubmitting } } = useForm<FormValues>({
    defaultValues: existing
      ? {
          categoryId: existing.categoryId, typeId: existing.typeId ?? '', name: existing.name ?? '', brand: existing.brand, model: existing.model,
          serialNumber: existing.serialNumber, purchaseDate: d(existing.purchaseDate), installationDate: d(existing.installationDate),
          warrantyExpiry: d(existing.warrantyExpiry), location: existing.location, remarks: existing.remarks,
          customFields: Object.fromEntries(Object.entries(existing.customFields ?? {}).map(([k, v]) => [k, String(v)])),
        }
      : { categoryId: '', typeId: '', customFields: {} },
  });
  const categoryId = watch('categoryId');
  const category = useMemo(() => cats?.find((c) => c.id === categoryId), [cats, categoryId]);
  useEffect(() => {
    if (!existing) setValue('typeId', '');
  }, [categoryId, existing, setValue]);

  const onSubmit = handleSubmit(async (v) => {
    setErr(null);
    const nz = (s: string) => (s ? s : null);
    const body = {
      ...v, typeId: nz(v.typeId), purchaseDate: nz(v.purchaseDate), installationDate: nz(v.installationDate), warrantyExpiry: nz(v.warrantyExpiry),
      customFields: Object.fromEntries((category?.fieldDefinitions ?? []).map((f) => [f.key, v.customFields?.[f.key] ?? ''])),
    };
    try {
      const saved = existing
        ? await api.put<EquipmentDetail>(`/equipment/${existing.id}`, body)
        : await api.post<EquipmentDetail>('/equipment', { ...body, photoIds: photos.map((p) => p.id), ...(customerId ? { customerId } : {}) });
      onSaved(saved);
    } catch (e) {
      setErr(applyServerErrors(e, setError));
    }
  });

  if (isLoading) return <Spinner />;
  const cfErr = (k: string) => (errors as Record<string, { message?: string }>)[`customFields.${k}`]?.message ?? errors.customFields?.[k]?.message;

  return (
    <form onSubmit={onSubmit} className="space-y-6" noValidate>
      {error && <Alert tone="error">{error}</Alert>}
      <fieldset disabled={!!existing}>
        <legend className="mb-2 text-sm font-medium text-slate-700">Equipment category <span className="text-red-600">*</span></legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {cats?.map((c) => (
            <label key={c.id} className={cn('flex cursor-pointer flex-col items-center gap-2 rounded-lg border p-3 text-center text-sm font-medium', categoryId === c.id ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-300 text-slate-700 hover:border-brand-300', existing && 'cursor-default opacity-80')}>
              <input type="radio" value={c.id} className="sr-only" {...register('categoryId', { required: 'Select a category' })} />
              <CategoryIcon name={c.icon} className="size-6" /> {c.name}
            </label>
          ))}
        </div>
        {errors.categoryId && <p className="mt-1 text-xs font-medium text-red-600">{errors.categoryId.message}</p>}
      </fieldset>

      {category && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Equipment type" error={errors.typeId?.message}>
              {(id) => (
                <Select id={id} {...register('typeId')}>
                  <option value="">Select…</option>
                  {category.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Nickname" hint="e.g. Bedroom AC, My scooter" error={errors.name?.message}>{(id) => <Input id={id} {...register('name')} />}</Field>
            <Field label="Brand" error={errors.brand?.message}>{(id) => <Input id={id} {...register('brand')} />}</Field>
            <Field label="Model" error={errors.model?.message}>{(id) => <Input id={id} {...register('model')} />}</Field>
            <Field label="Serial number" error={errors.serialNumber?.message}>{(id) => <Input id={id} {...register('serialNumber')} />}</Field>
            <Field label="Equipment location" hint="Where it is kept or installed" error={errors.location?.message}>{(id) => <Input id={id} {...register('location')} />}</Field>
          </div>

          {category.fieldDefinitions.length > 0 && (
            <div>
              <h3 className="mb-3 text-sm font-semibold text-slate-900">{category.name} details</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                {category.fieldDefinitions.map((f: FieldDefinition) => (
                  <Field key={f.key} label={f.unit ? `${f.label} (${f.unit})` : f.label} required={f.required} error={cfErr(f.key)}>
                    {(id) =>
                      f.type === 'select' ? (
                        <Select id={id} {...register(`customFields.${f.key}` as const)}>
                          <option value="">Select…</option>
                          {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                        </Select>
                      ) : f.type === 'boolean' ? (
                        <Select id={id} {...register(`customFields.${f.key}` as const)}><option value="">—</option><option value="true">Yes</option><option value="false">No</option></Select>
                      ) : (
                        <Input id={id} type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'} inputMode={f.type === 'number' ? 'decimal' : undefined} {...register(`customFields.${f.key}` as const)} />
                      )
                    }
                  </Field>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Purchase date" error={errors.purchaseDate?.message}>{(id) => <Input id={id} type="date" {...register('purchaseDate')} />}</Field>
            <Field label="Installation date" error={errors.installationDate?.message}>{(id) => <Input id={id} type="date" {...register('installationDate')} />}</Field>
            <Field label="Manufacturer warranty expiry" error={errors.warrantyExpiry?.message}>{(id) => <Input id={id} type="date" {...register('warrantyExpiry')} />}</Field>
          </div>
          <Field label="Remarks" error={errors.remarks?.message}>{(id) => <Textarea id={id} rows={3} {...register('remarks')} />}</Field>
          {!existing && (
            <div>
              <div className="mb-2 text-sm font-medium text-slate-700">Photographs</div>
              <PhotoUploader value={photos} onChange={setPhotos} accept="image/*" context="EQUIPMENT" />
            </div>
          )}
          <div className="flex justify-end">
            <Button type="submit" size="lg" loading={isSubmitting}>{existing ? 'Save changes' : 'Register equipment'}</Button>
          </div>
        </>
      )}
    </form>
  );
}
