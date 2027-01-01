import { useId, useState, type FormEvent } from 'react';
import { getErrorMessage } from '../../api/baseApi';
import { useCreateAgreementMutation } from '../../api/partyApi';
import { DateInput, Field, FormDialog, Input, SearchInput } from '../../components/ui';
import type { Business, Inventory, Party, Site } from '../../types';
import { defaultLossRates } from '../../utils/lossRates';
import { matchesSearch } from '../../utils/search';
import { piecesText } from './siteStockText';
import styles from './SiteStock.module.css';

const SEARCH_FROM = 8;
type Line = { pieces: string; rate?: string };

/** The pieces at one site. Only items with pieces go in; a later challan adds others by itself. */
export function SiteStockForm({
  businessId,
  party,
  site,
  items,
  settings,
  from,
  onClose,
  onSaved,
}: {
  businessId: string;
  party: Party;
  site: Site;
  items: Inventory[];
  settings?: Business['settings'];
  from: string;
  onClose: () => void;
  onSaved: (pieces: number, from: string) => void;
}) {
  const formId = useId();
  const [create, { isLoading }] = useCreateAgreementMutation();
  const [date, setDate] = useState(from);
  const [lines, setLines] = useState<Record<string, Line>>({});
  const [search, setSearch] = useState('');
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string>();

  const rateOf = (item: Inventory) =>
    lines[item._id]?.rate ?? item.defaultRatePerDay?.toString() ?? '';
  const filled = items.filter(i => lines[i._id]?.pieces.trim());
  const pieceError = (item: Inventory) => {
    const text = lines[item._id]?.pieces.trim();
    return text && !/^\d{1,8}$/.test(text) ? 'Enter a whole number' : undefined;
  };
  const rateError = (item: Inventory) => {
    const rate = rateOf(item).trim();
    return !rate || !(Number(rate) >= 0) ? 'Enter the rate for a day' : undefined;
  };
  const used = filled.filter(i => pieceError(i) || Number(lines[i._id].pieces) > 0);
  const total = used.reduce((n, i) => n + (pieceError(i) ? 0 : Number(lines[i._id].pieces)), 0);
  const shown = items.filter(i => matchesSearch(search, [i.name, i.code, i.category]));

  const change = (id: string, part: Partial<Line>) =>
    setLines(all => ({ ...all, [id]: { ...(all[id] ?? { pieces: '' }), ...part } }));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setChecked(true);
    setError(undefined);
    if (!date) return setError('Choose the day to count rent from.');
    if (!used.length) return setError('Enter the pieces of at least one item.');
    if (used.some(i => pieceError(i) || rateError(i))) {
      // A wrong line may be out of sight behind the search
      setSearch('');
      return setError('Check the lines marked in red.');
    }
    try {
      await create({
        businessId,
        partyId: party._id,
        data: {
          siteCode: site.code,
          startDate: date,
          terms: {
            billingCycle: settings?.billingCycle ?? 'monthly',
            paymentDueDays: settings?.defaultPaymentDueDays ?? 15,
          },
          rates: used.map(i => ({
            itemId: i._id,
            ratePerDay: Number(rateOf(i)),
            openingBalance: Number(lines[i._id].pieces),
            ...defaultLossRates(i),
          })),
        },
      }).unwrap();
      onSaved(total, date);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <FormDialog
      isOpen
      onClose={onClose}
      title={party.name}
      formId={formId}
      submitLabel={total > 0 ? `Save ${piecesText(total)}` : 'Save'}
      isSaving={isLoading}
      isDirty={filled.length > 0}
      error={error}
    >
      <form id={formId} noValidate onSubmit={e => void save(e)} className={styles.form}>
        <p className={styles.muted}>{site.address || site.code}</p>
        <Field label="Count rent from" hint="The day after your last bill for this site" required>
          <DateInput value={date} onChange={setDate} />
        </Field>
        {items.length > SEARCH_FROM && (
          <SearchInput
            label="Search items"
            placeholder="Search items"
            value={search}
            onChange={e => setSearch(e.target.value)}
            onClear={() => setSearch('')}
            // Enter here must not save the form
            onKeyDown={e => e.key === 'Enter' && e.preventDefault()}
          />
        )}
        <ul className={styles.items} aria-label="Items">
          {shown.map(item => {
            const isUsed = used.includes(item);
            const over = isUsed && !pieceError(item) && Number(lines[item._id].pieces) > item.totalQuantity; // prettier-ignore
            return (
              <li key={item._id} className={styles.item}>
                <span className={styles.text}>
                  <span className={styles.title}>{item.name}</span>
                  <span className={over ? styles.warn : styles.muted}>
                    You own {item.totalQuantity.toLocaleString('en-IN')}
                    {over && '. Correct the count in Inventory later'}
                  </span>
                </span>
                <span className={styles.boxes}>
                  {isUsed && (
                    <Field label="Rate/day" error={checked ? rateError(item) : undefined}>
                      <Input
                        money
                        aria-label={`Rate per day, ${item.name}`}
                        value={rateOf(item)}
                        onChange={e => change(item._id, { rate: e.target.value })}
                      />
                    </Field>
                  )}
                  <Field label="Pieces" error={checked ? pieceError(item) : undefined}>
                    <Input
                      mono
                      inputMode="numeric"
                      aria-label={`Pieces, ${item.name}`}
                      value={lines[item._id]?.pieces ?? ''}
                      onChange={e => change(item._id, { pieces: e.target.value })}
                    />
                  </Field>
                </span>
              </li>
            );
          })}
          {shown.length === 0 && <li className={styles.muted}>No item found</li>}
        </ul>
        <p className={styles.muted}>
          This makes an agreement for the site: billed {settings?.billingCycle ?? 'monthly'}, due in{' '}
          {settings?.defaultPaymentDueDays ?? 15} days. You can change it there.
        </p>
      </form>
    </FormDialog>
  );
}
