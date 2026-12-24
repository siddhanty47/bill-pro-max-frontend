/**
 * Types a date into a kit `DateInput` (or `FormDateInput`) found by its label,
 * as a person would: clear, then type `DD/MM/YYYY`. `iso` is a day key.
 */
import { screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { formatDay } from '../components/ui/date/calendar';

export async function pickDate(user: UserEvent, label: string | RegExp, iso: string) {
  const box = screen.getByLabelText(label);
  await user.clear(box);
  // A complete DD/MM/YYYY counts as soon as it is typed; no Enter (that would submit a form).
  await user.type(box, formatDay(iso));
}
