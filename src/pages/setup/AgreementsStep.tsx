/**
 * @file The agreements made from the challans: one for each site. An item without a rent is at ₹0,
 * which is said clearly and set once for all. The button saves them with their challans.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { getErrorMessage } from '../../api/baseApi';
import {
  useDraftSetupAgreementsMutation,
  useGetSetupChallansQuery,
  useGetSetupStockQuery,
  useSaveSetupStockMutation,
} from '../../api/setupTalkApi';
import { Picture } from '../../components/pictures';
import { Button, Card, DateInput, Icon, Input, Notice } from '../../components/ui';
import type {
  SetupAgreement,
  SetupAgreementDraft,
  SetupEdit,
  SetupStockChallan,
} from '../../types';
import { formatMoney, formatDate, FULL_DATE } from '../../utils/format';
import { latestStart, rentOf, startOf, toStock, withoutRent } from './agreements';
import { challanRows, toSave } from './challans';
import { newId } from './lists';
import { PageLoading } from './PageLoading';
import { SavingStock } from './SavingStock';
import { Screen } from './Screen';
import { useBusinessTalk } from './talkContext';
import { countOf, have } from './words';
import styles from './Stock.module.css';
import talk from './Talk.module.css';

export function AgreementsStep() {
  const { businessId, state } = useBusinessTalk();
  const { data: found, error: readError } = useGetSetupChallansQuery(businessId);
  const { data: saved, isLoading } = useGetSetupStockQuery(businessId, {
    refetchOnMountOrArgChange: true,
  });
  const [draft, { data: drafted, error: draftError }] = useDraftSetupAgreementsMutation();
  const asked = useRef(false);
  const challans = found ? toSave(challanRows(found, state)) : undefined;
  const ready = !!challans && !isLoading && !saved;

  useEffect(() => {
    if (!ready || asked.current) return;
    asked.current = true;
    void draft({ businessId, challans });
  });

  // Started before, here or on another device: it is not made a second time
  if (saved) return <SavingStock />;
  const error = readError ?? draftError;
  if (challans && drafted) return <Drafted challans={challans} drafted={drafted} />;
  return (
    <Screen
      title="Making your agreements"
      footer={
        error && (
          <Button size="lg" onClick={() => challans && void draft({ businessId, challans })}>
            Try again
          </Button>
        )
      }
    >
      <Card className={talk.card}>
        {error ? (
          <Notice tone="danger">{getErrorMessage(error)}</Notice>
        ) : (
          <PageLoading text="Putting challans, sites and rents together" />
        )}
      </Card>
    </Screen>
  );
}

type DraftedProps = { challans: SetupStockChallan[]; drafted: SetupAgreementDraft };

function Drafted({ challans, drafted }: DraftedProps) {
  const { businessId, state, set } = useBusinessTalk();
  const [save, { isLoading, error }] = useSaveSetupStockMutation();
  const [open, setOpen] = useState<string>();
  const request = useRef(newId());
  const { agreements, startDate, notes } = drafted;
  const start = state.start ?? startDate;
  const zero = withoutRent(agreements, state);
  const items = [...new Map(agreements.flatMap(a => a.lines).map(l => [l.itemId, l])).values()];
  const first = challans.reduce((d, c) => (c.date < d ? c.date : d), '9999-12-31');
  const fromPaper = agreements.filter(a => a.fromPaper).length;
  const hit = agreements.filter(a => a.lines.some(l => !rentOf(a, l, state))).length;

  const editOne = (key: string, part: { start?: string; rents?: Record<string, string> }) =>
    set(s => ({
      ...s,
      agreements: { ...s.agreements, [key]: { ...s.agreements[key], ...part } },
    }));
  const setRents = (rents: Record<string, string>) =>
    set(s => ({ ...s, rents: { ...s.rents, ...rents } }));

  const apply = (edits: SetupEdit[]) => {
    const before = { rents: state.rents, agreements: state.agreements };
    for (const e of edits) {
      if (e.do !== 'set') continue;
      const ids = e.rows.flatMap(i => items[i]?.itemId ?? []);
      set(s => ({
        ...s,
        rents: { ...s.rents, ...Object.fromEntries(ids.map(id => [id, e.value])) },
        // "Every agreement": also the ones that were given a rent of their own
        agreements: Object.fromEntries(
          Object.entries(s.agreements).map(([k, a]) => [
            k,
            {
              ...a,
              rents: Object.fromEntries(
                Object.entries(a.rents ?? {}).filter(([id]) => !ids.includes(id))
              ),
            },
          ])
        ),
      }));
    }
    return () => set(s => ({ ...s, ...before }));
  };

  const submit = async () => {
    try {
      await save({
        businessId,
        input: toStock(request.current, challans, drafted, state),
      }).unwrap();
    } catch {
      // Shown above the button; what is changed now is a new request
      request.current = newId();
    }
  };

  return (
    <Screen
      title={`I made ${countOf(agreements.length, 'agreement')} for you`}
      text="One for each site with material out. The rent is from your signed papers or your inventory. Open one to see or change it."
      asking={{
        step: 'agreements',
        example: 'Clamps are 20 paise a day',
        rows: items.map(l => [l.name, state.rents[l.itemId] ?? String(l.ratePerDay)]),
        apply,
      }}
      footer={
        <>
          {error && <Notice tone="danger">{getErrorMessage(error)}</Notice>}
          <Button size="lg" variant="primary" loading={isLoading} onClick={() => void submit()}>
            {zero.length ? `Save, leave ${countOf(zero.length, 'item')} at ₹0` : 'Save agreements'}
          </Button>
        </>
      }
    >
      <Card className={talk.card}>
        <div className={talk.stack}>
          {zero.length > 0 ? (
            <ZeroRents
              key={zero.map(l => l.itemId).join()}
              items={zero}
              hit={hit}
              all={hit === agreements.length && zero.length === items.length}
              onSet={setRents}
            />
          ) : (
            <Notice tone="success">
              Every item has a rent.
              {fromPaper > 0 && ` ${countOf(fromPaper, 'agreement')} from a signed paper.`}
            </Notice>
          )}
          <div className={styles.start}>
            <label className={talk.label} htmlFor="setup-start">
              They start on
            </label>
            <DateInput
              id="setup-start"
              value={start}
              max={first}
              onChange={value => value && set(s => ({ ...s, start: value }))}
              sheetTitle="Start of the agreements"
            />
            <span className={talk.small}>
              1 April of the financial year of your oldest challan, if you do not change it
            </span>
          </div>
          {notes.map(n => (
            <Notice key={n} tone="info">
              {n}
            </Notice>
          ))}
          <ul className={styles.list} aria-label="Agreements">
            {agreements.map(a => (
              <AgreementRow
                key={a.key}
                agreement={a}
                start={startOf(a, startDate, state)}
                latest={latestStart(a, challans)}
                rents={a.lines.map(l => rentOf(a, l, state))}
                typed={state.agreements[a.key]?.rents ?? {}}
                open={open === a.key}
                onOpen={() => setOpen(o => (o === a.key ? undefined : a.key))}
                edit={part => editOne(a.key, part)}
              />
            ))}
          </ul>
        </div>
      </Card>
    </Screen>
  );
}

type ZeroRentsProps = {
  items: SetupAgreement['lines'];
  hit: number;
  all: boolean;
  onSet: (rents: Record<string, string>) => void;
};

function ZeroRents({ items, hit, all, onSet }: ZeroRentsProps) {
  const [typed, setTyped] = useState<Record<string, string>>({});
  const given = Object.entries(typed).filter(([, v]) => Number(v) > 0);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (given.length) onSet(Object.fromEntries(given));
  };
  return (
    <form className={styles.warn} onSubmit={submit}>
      <p>
        <b>
          {all
            ? 'Your files have no rent at all.'
            : `${countOf(items.length, 'item')} ${have(items.length)} no rent in your files.`}
        </b>{' '}
        {all
          ? 'Every agreement is at ₹0 now, so bills will be ₹0 too.'
          : `I put ₹0 in ${countOf(hit, 'agreement')}, so those bills will come out too low.`}{' '}
        Set the rent a day once and it goes into all of them.
      </p>
      <ul className={styles.rents}>
        {items.map(l => (
          <li key={l.itemId}>
            <span>{l.name}</span>
            <span className={styles.amount}>
              <Input
                money
                aria-label={`Rent a day for ${l.name}`}
                placeholder="0"
                value={typed[l.itemId] ?? ''}
                onChange={e => setTyped(t => ({ ...t, [l.itemId]: e.target.value }))}
              />
            </span>
          </li>
        ))}
      </ul>
      <div>
        <Button type="submit" disabled={!given.length}>
          Set rent
        </Button>
      </div>
    </form>
  );
}

type AgreementRowProps = {
  agreement: SetupAgreement;
  start: string;
  latest: string;
  rents: number[];
  typed: Record<string, string>;
  open: boolean;
  onOpen: () => void;
  edit: (part: { start?: string; rents?: Record<string, string> }) => void;
};

function AgreementRow(props: AgreementRowProps) {
  const { agreement, start, latest, rents, typed, open, onOpen, edit } = props;
  const zero = rents.filter(r => !r).length;
  const from = { paper: 'From the signed paper', inventory: 'From your inventory', none: '' };
  return (
    <li>
      <button type="button" className={styles.line} aria-expanded={open} onClick={onOpen}>
        <Picture name="agreement" className={styles.paper} />
        <span>
          <b>{agreement.partyName}</b>
          <small>
            <span className={styles.tag}>
              {agreement.fromPaper ? 'From your file' : 'Auto-made'}
            </span>
            {agreement.site.address}, from {formatDate(start, FULL_DATE)}
          </small>
        </span>
        <span className={styles.number}>
          {countOf(rents.length, 'item')}
          {zero > 0 && <small data-wrong="">{zero} at ₹0</small>}
        </span>
        <Icon name="chevron-down" size={14} className={styles.arrow} />
      </button>
      {open && (
        <div className={`${styles.open} ${styles.single}`}>
          <div className={styles.start}>
            <span className={talk.label}>Starts on</span>
            <DateInput
              value={start}
              max={latest}
              onChange={value => value && edit({ start: value })}
              sheetTitle={`Start for ${agreement.partyName}`}
            />
          </div>
          <ul className={styles.rows} aria-label={`Rents of ${agreement.partyName}`}>
            {agreement.lines.map((l, i) => (
              <li key={l.itemId}>
                <span>
                  {l.name}
                  <small data-wrong={rents[i] ? undefined : ''}>
                    {!rents[i]
                      ? 'No rent found'
                      : rents[i] === l.ratePerDay
                        ? from[l.source]
                        : `Changed from ${formatMoney(l.ratePerDay)}`}
                  </small>
                </span>
                <span className={styles.amount}>
                  <Input
                    money
                    aria-label={`Rent a day for ${l.name}, ${agreement.partyName}`}
                    value={typed[l.itemId] ?? (rents[i] ? String(rents[i]) : '')}
                    placeholder="0"
                    onChange={e => edit({ rents: { ...typed, [l.itemId]: e.target.value } })}
                  />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}
