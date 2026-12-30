import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import './zodMessages';

const message = (schema: z.ZodType, value: unknown) =>
  schema.safeParse(value).error?.issues[0].message;

describe('plain form messages', () => {
  it.each([
    [z.string(), undefined, 'Fill this in'],
    [z.string().min(1), '', 'Fill this in'],
    [z.string().min(3), 'ab', 'Enter at least 3 letters or numbers'],
    [z.string().max(2), 'abc', 'Use 2 letters or fewer'],
    [z.number(), NaN, 'Enter a number'],
    [z.number().int(), 1.5, 'Enter a whole number'],
    [z.number().min(0), -2, 'Must be 0 or more'],
    [z.number().max(365), 400, 'Must be 365 or less'],
    [z.array(z.string()).min(1), [], 'Add at least 1'],
    [z.string().email(), 'x', 'Enter a valid email'],
    [z.enum(['a', 'b']), 'c', 'Choose one'],
  ])('%#: %s', (schema, value, text) => expect(message(schema, value)).toBe(text));

  it('leaves a message written in the schema alone', () => {
    expect(message(z.string().min(1, 'Name is required'), '')).toBe('Name is required');
  });
});
