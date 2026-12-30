import { screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

type Scope = Pick<typeof screen, 'getByRole'>;

/** One option of a tap-button field (`FormChoice`): `choice('Billing cycle', 'Weekly')` */
export const choice = (label: string | RegExp, option: string, scope: Scope = screen) =>
  within(scope.getByRole('radiogroup', { name: label })).getByRole('radio', { name: option });

export const pickChoice = (
  user: UserEvent,
  label: string | RegExp,
  option: string,
  scope: Scope = screen
) => user.click(choice(label, option, scope));
