/**
 * Expense and other-income categories (mirrors backend src/billing/categories.ts): the business's
 * own list when set, else the defaults.
 */
import type { BusinessSettings } from '../types';

export const DEFAULT_EXPENSE_CATEGORIES: readonly string[] = [
  'Fuel',
  'Cartage / transport',
  'Rent',
  'Repairs & maintenance',
  'Labour',
  'Office',
  'Bank charges',
  'Other',
];

export const DEFAULT_INCOME_CATEGORIES: readonly string[] = [
  'Scrap sale',
  'Stock sale',
  'Interest',
  'Other',
];

/** The categories the business offers for a kind */
export function categoriesOf(
  settings: Pick<BusinessSettings, 'expenseCategories' | 'incomeCategories'> | undefined,
  kind: 'expense' | 'other_income'
): string[] {
  const own = kind === 'expense' ? settings?.expenseCategories : settings?.incomeCategories;
  if (own && own.length) return [...own];
  return [...(kind === 'expense' ? DEFAULT_EXPENSE_CATEGORIES : DEFAULT_INCOME_CATEGORIES)];
}
