import { describe, expect, it } from 'vitest';
import type { SetupAgreement, SetupChallan, SetupChallans } from '../../types';
import { amount, latestStart, rentOf, toStock, withoutRent } from './agreements';
import { challanRows, piecesOf, toSave } from './challans';
import {
  agree,
  applyEdits,
  dismiss,
  fromFiles,
  grouped,
  withCell,
  withMore,
  withoutReadyList,
  withReadyList,
} from './lists';
import { forgetTalk, keepTalk, readTalk, startState, type ListRow } from './talkState';

const row = (id: string, values: ListRow['row'], asks: ListRow['asks'] = []): ListRow => ({
  id,
  row: values,
  asks,
});
const names = (rows: ListRow[]) => rows.map(r => r.row.name);

describe('Rows of a list', () => {
  it('takes a suggested value, and a typed one answers the question too', () => {
    const rows = [
      row('a', { name: 'Prop', quantity: '78' }, [
        { field: 'quantity', text: '78 or 18?', use: '18' },
      ]),
    ];
    expect(agree(rows, 'a')[0]).toMatchObject({ row: { quantity: '18' }, asks: [] });
    expect(withCell(rows[0], 'quantity', '₹1,200')).toMatchObject({
      row: { quantity: '1200' },
      asks: [],
    });
    expect(dismiss(rows, 'a')[0]).toMatchObject({ row: { quantity: '78' }, asks: [] });
    expect(agree(rows, 'gone')).toBe(rows);
  });

  it('joins a party with the one it looks like, and keeps its other site', () => {
    const same = [{ field: 'name' as const, text: 'Same?', same: 'Gupta Builders' }];
    const gupta = row('g', { name: 'Gupta Builders', site: 'Aliganj', balance: '500' });
    const other = { name: 'Gupta Bldrs', phone: '98', balance: '700' };
    const two = agree([gupta, row('x', { ...other, site: 'Hazratganj' }, same)], 'x');
    expect(two).toMatchObject([
      { id: 'g', row: { name: 'Gupta Builders', phone: '98', balance: '500', site: 'Aliganj' } },
      { id: 'x', row: { name: 'Gupta Builders', site: 'Hazratganj' }, asks: [] },
    ]);
    const bare = row('g', { name: 'Gupta Builders' });
    expect(agree([bare, row('x', { ...other, site: 'Hazratganj' }, same)], 'x')).toMatchObject([
      { row: { site: 'Hazratganj', balance: '700' } },
    ]);
    // The other one is gone by now: only the question goes
    expect(agree([row('x', other, same)], 'x')).toMatchObject([{ row: other, asks: [] }]);
  });

  it('adds only what is new from a ready list and from more files', () => {
    const items = ['Prop 2x2', 'Prop 3x3'].map(name => ({
      name,
      code: name,
      category: '',
      unit: 'pcs',
    }));
    const group = { id: 'props', name: 'Props', description: '', itemCount: 2, items };
    const rows = withReadyList([row('a', { name: 'PROP 2X2' })], group);
    expect(names(rows)).toEqual(['PROP 2X2', 'Prop 3x3']);
    expect(names(withoutReadyList(rows, 'props'))).toEqual(['PROP 2X2']);

    const list = { rows: [{ name: 'Prop 2x2' }, { name: 'Jack' }].map(r => ({ row: r, from: [], asks: [] })), joined: 0, warnings: [] }; // prettier-ignore
    expect(names(withMore(rows, list))).toEqual(['PROP 2X2', 'Prop 3x3', 'Jack']);
    expect(names(fromFiles(list))).toEqual(['Prop 2x2', 'Jack']);
  });

  it('makes the changes that were told, on the rows that were shown', () => {
    const rows = [
      row('a', { name: 'Prop' }),
      row('b', { name: 'Clamp' }),
      row('c', { name: 'Jack' }),
    ];
    const out = applyEdits(rows, [
      { do: 'remove', rows: [0] },
      { do: 'set', rows: [1, 2], field: 'rate', value: '0.20' },
      { do: 'add', values: { name: 'Pipe' } },
    ]);
    expect(out.map(r => [r.row.name, r.row.rate, r.lit])).toEqual([
      ['Pipe', undefined, true],
      ['Clamp', '0.20', true],
      ['Jack', '0.20', true],
    ]);
  });

  it('groups numbers and leaves words alone', () => {
    expect([grouped('494050'), grouped('paid'), grouped(''), grouped(undefined)]).toEqual([
      '4,94,050',
      'paid',
      '',
      '',
    ]);
  });
});

const challan = (part: Partial<SetupChallan>): SetupChallan => ({
  key: 'f1-0',
  fileId: 'f1',
  fileName: 'challan.jpg',
  type: 'delivery',
  number: '415',
  date: '2026-11-02',
  partyName: 'Gupta',
  partyGstin: null,
  siteAddress: 'Aliganj',
  items: [{ name: 'Prop 3x3', quantity: 18 }],
  damaged: [],
  transporterName: null,
  vehicleNumber: null,
  cartage: null,
  warnings: [],
  ...part,
});
const found = (challans: SetupChallan[]): SetupChallans => ({
  challans,
  items: [
    { written: 'Prop 3x3', id: 'i1', ask: [] },
    { written: 'Prop three', id: 'i1', ask: [] },
    { written: 'Cup', ask: [{ id: 'i2', name: 'Cuplock' }] },
  ],
  parties: [
    { written: 'Gupta', id: 'p1', ask: [] },
    { written: 'Kashyap', ask: [] },
  ],
  records: {
    items: [
      { id: 'i1', name: 'Prop 3x3 m' },
      { id: 'i2', name: 'Cuplock' },
    ],
    parties: [
      { id: 'p1', name: 'Gupta Builders' },
      { id: 'p2', name: 'Kashyap Erectors' },
    ],
  },
});
const answers = () => {
  const { challans, picks } = startState();
  return { challans, picks };
};

describe('Challans', () => {
  it('a clear one is ready, with the same item on two lines as one', () => {
    const rows = challanRows(
      found([
        challan({
          items: [
            { name: 'Prop 3x3', quantity: 18 },
            { name: 'Prop three', quantity: 2 },
          ],
          vehicleNumber: 'UP32 1234',
          cartage: 500,
        }),
      ]),
      answers()
    );
    expect(rows[0]).toMatchObject({ partyName: 'Gupta Builders', questions: [] });
    expect(piecesOf(rows[0])).toBe(20);
    expect(toSave(rows)).toEqual([
      {
        key: 'f1-0',
        type: 'delivery',
        date: '2026-11-02',
        partyId: 'p1',
        number: '415',
        siteAddress: 'Aliganj',
        items: [{ itemId: 'i1', quantity: 20 }],
        damaged: [],
        vehicleNumber: 'UP32 1234',
        cartage: 500,
      },
    ]);
  });

  it('asks for what is not clear and is not saved before', () => {
    const unclear = challan({
      partyName: 'Kashyap',
      date: null,
      items: [
        { name: 'Cup', quantity: 18, unsure: true, couldBe: 78 },
        { name: 'Cup', quantity: 0 },
      ],
    });
    const state = answers();
    const rows = challanRows(found([unclear]), state);
    expect(rows[0].questions.map(q => q.kind)).toEqual(['party', 'date', 'item', 'count', 'count']);
    expect(toSave(rows)).toEqual([]);

    state.picks = { items: { Cup: 'i2' }, parties: { Kashyap: 'p2' } };
    state.challans = { 'f1-0': { date: '2026-11-05', counts: { i0: 78, i1: 4 } } };
    const answered = challanRows(found([unclear]), state);
    expect(answered[0].questions).toEqual([]);
    expect(toSave(answered)[0]).toMatchObject({
      partyId: 'p2',
      date: '2026-11-05',
      items: [{ itemId: 'i2', quantity: 82 }],
    });

    // A record that is gone is asked for again
    state.picks.parties.Kashyap = 'gone';
    expect(challanRows(found([unclear]), state)[0].questions[0]).toMatchObject({ kind: 'party' });
    state.challans['f1-0'] = { out: true };
    expect(challanRows(found([unclear]), state)).toEqual([]);
  });

  it('a return that says only what is broken brought those pieces back', () => {
    const back = challan({
      type: 'return',
      partyName: null,
      items: [],
      damaged: [{ name: 'Prop 3x3', quantity: 2 }],
    });
    const state = answers();
    expect(challanRows(found([back]), state)[0]).toMatchObject({
      partyName: 'No name on it',
      questions: [{ kind: 'party', written: '' }],
    });
    state.challans['f1-0'] = { partyId: 'p1' };
    expect(toSave(challanRows(found([back]), state))[0]).toMatchObject({
      items: [{ itemId: 'i1', quantity: 2 }],
      damaged: [{ itemId: 'i1', quantity: 2 }],
    });
  });
});

describe('Agreements', () => {
  const line = (itemId: string, ratePerDay: number, source: 'paper' | 'inventory' | 'none') => ({
    itemId,
    name: itemId,
    ratePerDay,
    source,
  });
  const one = (part: Partial<SetupAgreement>): SetupAgreement => ({
    key: 'a',
    partyId: 'p1',
    partyName: 'Gupta',
    site: { address: 'Aliganj' },
    fromPaper: false,
    lines: [line('i1', 0, 'none')],
    challans: ['c1'],
    ...part,
  });
  const paper = one({
    key: 'b',
    fromPaper: true,
    lines: [line('i1', 2, 'paper')],
    challans: ['c2'],
  });
  const challans = toSave(
    challanRows(
      found([challan({ key: 'c1' }), challan({ key: 'c2', date: '2026-10-01' })]),
      answers()
    )
  );

  it('a rent set for the item goes everywhere but into a signed paper', () => {
    const state = { ...startState(), rents: { i1: '1.50', other: '9' } };
    expect(withoutRent([one({}), paper], startState())).toHaveLength(1);
    expect(withoutRent([one({}), paper], state)).toEqual([]);
    expect([rentOf(one({}), one({}).lines[0], state), rentOf(paper, paper.lines[0], state)]).toEqual([1.5, 2]); // prettier-ignore

    state.agreements = { b: { start: '2026-09-01', rents: { i1: '3' } } };
    const sent = toStock('r1', challans, { startDate: '2026-04-01', agreements: [one({}), paper] }, state); // prettier-ignore
    expect(sent.rents).toEqual([{ itemId: 'i1', ratePerDay: 1.5 }]);
    expect(sent.agreements.map(a => [a.startDate, a.lines[0].ratePerDay])).toEqual([
      ['2026-04-01', 1.5],
      ['2026-09-01', 3],
    ]);
    expect(latestStart(paper, challans)).toBe('2026-10-01');
  });

  it('reads amounts as typed', () => {
    expect([amount('₹1,200'), amount('abc'), amount(''), amount('0')]).toEqual([
      1200,
      undefined,
      undefined,
      0,
    ]);
  });
});

describe('Where the talk is', () => {
  it('is kept for each business until it is finished', () => {
    expect(readTalk('b1').step).toBe('files');
    keepTalk('b1', { ...startState('parties') });
    expect(readTalk('b1').step).toBe('parties');
    expect(readTalk('b2').step).toBe('files');
    forgetTalk('b1');
    expect(readTalk('b1').step).toBe('files');
  });
});
