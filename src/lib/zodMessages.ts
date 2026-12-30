/**
 * Plain messages for form rules that don't bring their own. Without this a wrong or empty
 * value reads "Invalid input". A message written in a schema always wins.
 */
import { z } from 'zod';

type Issue = {
  code?: string;
  expected?: string;
  origin?: string;
  minimum?: unknown;
  maximum?: unknown;
  format?: string;
  input?: unknown;
};

export function plainMessage(issue: Issue): string | undefined {
  const { code, origin, minimum, maximum } = issue;
  const empty = issue.input === undefined || issue.input === null || issue.input === '';
  if (code === 'invalid_type') {
    if (issue.expected === 'int') return 'Enter a whole number';
    if (issue.expected === 'number') return 'Enter a number';
    return empty ? 'Fill this in' : undefined;
  }
  if (code === 'too_small') {
    if (origin === 'number' || origin === 'int') return `Must be ${minimum} or more`;
    if (origin === 'string') {
      return minimum === 1 ? 'Fill this in' : `Enter at least ${minimum} letters or numbers`;
    }
    if (origin === 'array') return `Add at least ${minimum}`;
  }
  if (code === 'too_big') {
    if (origin === 'number' || origin === 'int') return `Must be ${maximum} or less`;
    if (origin === 'string') return `Use ${maximum} letters or fewer`;
  }
  if (code === 'invalid_format' && issue.format === 'email') return 'Enter a valid email';
  if (code === 'invalid_value') return 'Choose one';
  return undefined;
}

z.config({ customError: plainMessage });
