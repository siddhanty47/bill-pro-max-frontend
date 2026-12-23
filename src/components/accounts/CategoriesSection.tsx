/**
 * Business settings: expense and income categories for entries with no party. Unset lists show
 * the defaults (utils/categories). Only the owner adds and removes; managers and accountants
 * see the lists. Each change PATCHes only its own setting.
 */
import { useState } from 'react';
import { DetailSection } from '../DetailPageShell';
import { Button, Input, Notice } from '../ui';
import { useUpdateBusinessMutation } from '../../api/businessApi';
import { getErrorMessage } from '../../api/baseApi';
import { useCurrentBusiness } from '../../hooks/useCurrentBusiness';
import { useBusinessRole } from '../../hooks/useBusinessRole';
import { categoriesOf } from '../../utils/categories';
import styles from './CategoriesSection.module.css';

const SEE = ['owner', 'manager', 'accountant'];
const MAX_LENGTH = 40;
const MAX_COUNT = 50;

type ListKey = 'expenseCategories' | 'incomeCategories';

function CategoryList({
  title,
  noun,
  list,
  editable,
  onSave,
}: {
  title: string;
  noun: string;
  list: string[];
  editable: boolean;
  onSave: (next: string[]) => Promise<void>;
}) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const save = async (next: string[]) => {
    setError(null);
    try {
      await onSave(next);
      return true;
    } catch (err) {
      setError(getErrorMessage(err));
      return false;
    }
  };

  const add = async () => {
    const name = draft.trim();
    if (!name) return;
    if (list.some(c => c.toLowerCase() === name.toLowerCase())) {
      setError('Each category once');
      return;
    }
    if (list.length >= MAX_COUNT) {
      setError(`At most ${MAX_COUNT} categories`);
      return;
    }
    if (await save([...list, name])) setDraft('');
  };

  return (
    <DetailSection title={title}>
      <div role="group" aria-label={title} className={styles.group}>
        {editable ? (
          <div className={styles.list}>
            {list.map(c => (
              <Button
                key={c}
                size="sm"
                variant="ghost"
                icon="close"
                aria-label={`Remove ${c}`}
                onClick={() => void save(list.filter(x => x !== c))}
                disabled={list.length === 1}
              >
                {c}
              </Button>
            ))}
          </div>
        ) : (
          <ul className={styles.list}>
            {list.map(c => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        )}
        {editable && (
          <form
            className={styles.add}
            onSubmit={e => {
              e.preventDefault();
              void add();
            }}
          >
            <Input
              aria-label={`New ${noun} category`}
              value={draft}
              maxLength={MAX_LENGTH}
              autoComplete="off"
              onChange={e => {
                setDraft(e.target.value);
                setError(null);
              }}
            />
            <Button type="submit" size="sm" icon="plus">
              Add category
            </Button>
          </form>
        )}
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
    </DetailSection>
  );
}

export function CategoriesSection() {
  const { currentBusinessId, currentBusiness } = useCurrentBusiness();
  const role = useBusinessRole();
  const [update] = useUpdateBusinessMutation();
  if (!currentBusinessId || !currentBusiness || !role || !SEE.includes(role)) return null;

  const editable = role === 'owner';
  const saveList = (key: ListKey) => async (next: string[]) => {
    await update({ businessId: currentBusinessId, data: { settings: { [key]: next } } }).unwrap();
  };

  return (
    <>
      <CategoryList
        title="Expense categories"
        noun="expense"
        list={categoriesOf(currentBusiness.settings, 'expense')}
        editable={editable}
        onSave={saveList('expenseCategories')}
      />
      <CategoryList
        title="Income categories"
        noun="income"
        list={categoriesOf(currentBusiness.settings, 'other_income')}
        editable={editable}
        onSave={saveList('incomeCategories')}
      />
    </>
  );
}
