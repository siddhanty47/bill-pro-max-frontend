/** Name, GST number, address and phone of a new business; only the name is needed. */
import { useState } from 'react';
import { Controller, type UseFormReturn } from 'react-hook-form';
import { useLazyLookupGstinStandaloneQuery } from '../../api/gstinApi';
import { Field, Input, Notice, Textarea } from '../../components/ui';
import { readGstin } from '../../utils/gstin';
import type { BusinessFieldsData } from './businessFieldsData';

export function BusinessFields({ form }: { form: UseFormReturn<BusinessFieldsData> }) {
  const { control, register, getValues, setValue, formState } = form;
  const [gstin, setGstin] = useState('');
  const [lookup] = useLazyLookupGstinStandaloneQuery();
  const parts = readGstin(gstin);

  // The number itself gives state and PAN. The register may also know name and address: they
  // fill empty boxes only, and when it does not answer nothing is said.
  const onGst = (value: string) => {
    setGstin(value);
    const read = readGstin(value);
    if (!read) return;
    lookup(read.gstin, true)
      .unwrap()
      .then(found => {
        const name = found.tradeName || found.legalName;
        if (name && !getValues('name')) setValue('name', name, { shouldValidate: true });
        if (found.address && !getValues('address')) setValue('address', found.address);
      })
      .catch(() => undefined);
  };

  return (
    <>
      <Field label="GST number (optional)" htmlFor="gst" error={formState.errors.gst?.message}>
        <Controller
          control={control}
          name="gst"
          render={({ field }) => (
            <Input
              {...field}
              id="gst"
              mono
              uppercase
              maxLength={20}
              autoComplete="off"
              placeholder="e.g. 27ABCDE1234F1Z5"
              onChange={e => {
                field.onChange(e);
                onGst(e.target.value);
              }}
            />
          )}
        />
      </Field>
      {parts && (
        <Notice tone="success">
          State: {parts.state}. PAN: {parts.pan}.
        </Notice>
      )}
      <Field label="Business name" required error={formState.errors.name?.message}>
        <Input {...register('name')} autoComplete="organization" />
      </Field>
      <Field label="Address (optional)" error={formState.errors.address?.message}>
        <Textarea {...register('address')} rows={2} autoComplete="street-address" />
      </Field>
      <Field label="Phone for customers (optional)" error={formState.errors.phone?.message}>
        <Input {...register('phone')} mono type="tel" autoComplete="tel" />
      </Field>
    </>
  );
}
