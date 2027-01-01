/** The form behind `BusinessFields` ↔ the create-business request. */
import { z } from 'zod';
import type { CreateBusinessInput } from '../../types';
import { readGstin } from '../../utils/gstin';

export const businessFieldsSchema = z.object({
  gst: z
    .string()
    .trim()
    .refine(v => !v || readGstin(v) !== null, 'Check the GST number: 15 letters and digits'),
  name: z.string().trim().min(1, 'Type the name of your business').max(100),
  address: z.string().trim().max(500),
  phone: z.string().trim().max(20),
});
export type BusinessFieldsData = z.infer<typeof businessFieldsSchema>;
export const emptyBusiness: BusinessFieldsData = { gst: '', name: '', address: '', phone: '' };

export function toBusinessInput(d: BusinessFieldsData): CreateBusinessInput {
  const gst = readGstin(d.gst);
  return {
    name: d.name,
    gst: gst?.gstin,
    stateCode: gst?.stateCode,
    address: d.address || undefined,
    phone: d.phone || undefined,
  };
}
