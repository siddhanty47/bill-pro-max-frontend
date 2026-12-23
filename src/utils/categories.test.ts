import { describe, expect, it } from 'vitest';
import { categoriesOf, DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from './categories';

describe('categoriesOf', () => {
  it('falls back to the defaults', () => {
    expect(categoriesOf(undefined, 'expense')).toEqual(DEFAULT_EXPENSE_CATEGORIES);
    expect(categoriesOf({ incomeCategories: [] }, 'other_income')).toEqual(
      DEFAULT_INCOME_CATEGORIES
    );
    expect(DEFAULT_EXPENSE_CATEGORIES[0]).toBe('Fuel');
    expect(DEFAULT_INCOME_CATEGORIES).toEqual(['Scrap sale', 'Stock sale', 'Interest', 'Other']);
  });

  it('uses the business list when set', () => {
    expect(categoriesOf({ expenseCategories: ['Diesel'] }, 'expense')).toEqual(['Diesel']);
  });
});
