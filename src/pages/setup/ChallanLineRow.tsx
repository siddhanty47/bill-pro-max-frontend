/** @file One challan: its line, the one question that is open, and inside its page and items. */
import { useRef, useState } from 'react';
import { getErrorMessage } from '../../api/baseApi';
import { useAddImportMutation } from '../../api/importApi';
import { useGetSetupPageQuery } from '../../api/setupTalkApi';
import { Picture } from '../../components/pictures';
import { Button, DateInput, Icon, Input, Select, useToast } from '../../components/ui';
import type { ImportKind, SetupChallans } from '../../types';
import { formatDate } from '../../utils/format';
import { todayKey } from '../../utils/istDay';
import { piecesOf, type ChallanRow, type Question } from './challans';
import { newId } from './lists';
import { useBusinessTalk } from './talkContext';
import type { ChallanEdit } from './talkState';
import { countOf } from './words';
import styles from './Stock.module.css';
import talk from './Talk.module.css';

type RowProps = {
  row: ChallanRow;
  records: SetupChallans['records'];
  open: boolean;
  onOpen: () => void;
  edit: (part: ChallanEdit) => void;
};

export function ChallanLineRow({ row, records, open, onOpen, edit }: RowProps) {
  const [question, ...more] = row.questions;
  const pieces = piecesOf(row);
  const count = (place: string, quantity: number) =>
    edit({ counts: { ...row.edit.counts, [place]: quantity } });

  return (
    <li>
      <button type="button" className={styles.line} aria-expanded={open} onClick={onOpen}>
        <span className={styles.truck} data-type={row.type}>
          <Picture name="challan" />
        </span>
        <span>
          <b>{row.partyName}</b>
          <small>
            {row.type === 'delivery' ? 'Delivery' : 'Return'} {row.number}
            {row.date && `, ${formatDate(row.date, { year: 'always' })}`}
          </small>
        </span>
        <span className={styles.number}>
          {row.type === 'return' && '−'}
          {pieces.toLocaleString('en-IN')}
          <small>{pieces === 1 ? 'piece' : 'pieces'}</small>
        </span>
        <Icon name="chevron-down" size={14} className={styles.arrow} />
      </button>
      {question && (
        <Ask
          key={keyOf(question)}
          question={question}
          row={row}
          records={records}
          edit={edit}
          onCount={count}
        />
      )}
      {question && more.length > 0 && (
        <p className={`${talk.small} ${styles.more}`}>
          Then {countOf(more.length, 'question')} more.
        </p>
      )}
      {open && (
        <div className={styles.open}>
          <PaperPage row={row} />
          <div className={talk.stack}>
            <ul className={styles.rows} aria-label="Items">
              {[...row.lines, ...row.broken].map(l => (
                <li key={l.place}>
                  <span>
                    {l.name}
                    {l.written !== l.name && <small>Written: {l.written}</small>}
                    {l.place.startsWith('d') && <small data-wrong="">Broken</small>}
                  </span>
                  <span className={styles.amount}>
                    <Input
                      aria-label={`Pieces of ${l.name}`}
                      inputMode="numeric"
                      mono
                      value={l.quantity || ''}
                      placeholder="0"
                      onChange={e => count(l.place, Number(e.target.value.replace(/\D/g, '')) || 0)}
                    />
                  </span>
                </li>
              ))}
            </ul>
            {row.raw.warnings.map(w => (
              <p key={w} className={talk.small}>
                {w}
              </p>
            ))}
            <Button variant="ghost" onClick={() => edit({ out: true })}>
              Leave this challan out
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

function PaperPage({ row }: { row: ChallanRow }) {
  const { businessId } = useBusinessTalk();
  const { fileId, fileName } = row.raw;
  const { data: page } = useGetSetupPageQuery({ businessId, fileId });
  if (!page) return <span className={talk.small}>{fileName}</span>;
  return (
    <a href={page} target="_blank" rel="noreferrer" className={styles.page}>
      {/\.pdf$/i.test(fileName) ? `Open ${fileName}` : <img src={page} alt={`Page ${fileName}`} />}
    </a>
  );
}

/** The next question starts empty */
const keyOf = (q: Question) =>
  q.kind === 'count' ? q.place : q.kind === 'date' ? 'date' : `${q.kind}-${q.written}`;

type AskProps = Omit<RowProps, 'open' | 'onOpen'> & {
  question: Question;
  onCount: (place: string, quantity: number) => void;
};

function Ask({ question, row, records, edit, onCount }: AskProps) {
  const { businessId, set } = useBusinessTalk();
  const toast = useToast();
  const [typed, setTyped] = useState('');
  const [add, { isLoading }] = useAddImportMutation();
  const request = useRef(newId());

  if (question.kind === 'date') {
    return (
      <div className={styles.fix}>
        <span>I could not read the date.</span>
        <div className={styles.pick}>
          <DateInput
            value=""
            max={todayKey()}
            onChange={date => edit({ date })}
            sheetTitle="Date of the challan"
          />
        </div>
      </div>
    );
  }

  if (question.kind === 'count') {
    const { place, name, read, couldBe } = question;
    const sure = Number(typed);
    return (
      <div className={styles.fix}>
        <span>
          {name} is hard to read.
          {couldBe !== undefined && read > 0
            ? ` Is it ${read} or ${couldBe}?`
            : read > 0
              ? ` Is it ${read}?`
              : ' How many?'}
        </span>
        {[read, couldBe].map(
          n =>
            n !== undefined &&
            n > 0 && (
              <Button key={n} size="sm" onClick={() => onCount(place, n)}>
                {n.toLocaleString('en-IN')}
              </Button>
            )
        )}
        <form
          className={styles.amount}
          onSubmit={e => {
            e.preventDefault();
            if (Number.isInteger(sure) && sure > 0) onCount(place, sure);
          }}
        >
          <Input
            aria-label={`Pieces of ${name} on challan ${row.number}`}
            inputMode="numeric"
            placeholder="Other"
            value={typed}
            onChange={e => setTyped(e.target.value)}
            onBlur={() => Number.isInteger(sure) && sure > 0 && onCount(place, sure)}
          />
        </form>
      </div>
    );
  }

  const kind: ImportKind = question.kind === 'party' ? 'parties' : 'items';
  const { written, ask } = question;
  const thing = question.kind === 'party' ? 'party' : 'item';
  // A name without words on the paper counts only for this challan
  const choose = (id: string) =>
    written
      ? set(s => ({
          ...s,
          picks: { ...s.picks, [kind]: { ...s.picks[kind], [written]: id } },
        }))
      : edit({ partyId: id });

  const addNew = async () => {
    try {
      // The list of records comes again with the new one, which has the name that is written
      await add({
        businessId,
        kind,
        input: {
          requestId: request.current,
          fileName: 'Challans',
          ratePer: 'day',
          rows: [
            {
              name: written,
              ...(kind === 'parties' && {
                gst: row.raw.partyGstin ?? undefined,
                site: row.site || undefined,
              }),
            },
          ],
        },
      }).unwrap();
      set(s => {
        const before = s.saved[kind];
        if (!before) return s;
        return { ...s, saved: { ...s.saved, [kind]: { ...before, count: before.count + 1 } } };
      });
    } catch (err) {
      toast.show(getErrorMessage(err), 'danger');
    }
  };

  const likely = ask.slice(0, 2);
  return (
    <div className={styles.fix}>
      <span>
        {!written ? (
          'Which party is this for? There is no name I can read.'
        ) : likely.length ? (
          <>
            Written is <b>{written}</b>. Is it {likely.map(a => a.name).join(' or ')}?
          </>
        ) : (
          <>
            <b>{written}</b> is not in your {question.kind === 'party' ? 'parties' : 'inventory'}.
          </>
        )}
      </span>
      {likely.map(a => (
        <Button key={a.id} size="sm" onClick={() => choose(a.id)}>
          {a.name}
        </Button>
      ))}
      {written && (
        <Button size="sm" loading={isLoading} onClick={() => void addNew()}>
          Add as new {thing}
        </Button>
      )}
      <div className={styles.pick}>
        <Select
          aria-label={`Choose the ${thing} for ${written || `challan ${row.number}`}`}
          value=""
          onChange={e => e.target.value && choose(e.target.value)}
        >
          <option value="">Choose another</option>
          {records[kind].map(r => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}
