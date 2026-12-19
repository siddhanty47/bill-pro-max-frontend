import { z } from 'zod';

/** Defaults and formats of the GST codes; must match the backend's `billing/gstCodes.ts`. */

/** SAC: leasing or rental of construction machinery and equipment */
export const DEFAULT_SAC = '997313';
/** HSN: equipment for scaffolding, shuttering or propping */
export const DEFAULT_HSN = '730840';

const HSN_MESSAGE = 'HSN is 4, 6 or 8 digits';

export const sacCodeSchema = z
  .string()
  .trim()
  .regex(/^99\d{4}$/, 'SAC is 6 digits starting with 99');

export const hsnCodeSchema = z
  .string()
  .trim()
  .regex(/^(\d{4}|\d{6}|\d{8})$/, HSN_MESSAGE);

/** An item's own HSN; blank means it uses the business default. */
export const itemHsnSchema = z
  .string()
  .trim()
  .regex(/^(|\d{4}|\d{6}|\d{8})$/, HSN_MESSAGE);
