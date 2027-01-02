/** The agreements as drafted + what the owner changed → rents, start days and what is saved. */
import type { SaveSetupStockInput, SetupAgreement, SetupStockChallan } from '../../types';
import type { TalkState } from './talkState';

type Line = SetupAgreement['lines'][number];
type Answers = Pick<TalkState, 'rents' | 'agreements' | 'start'>;

/** What is typed as an amount, when it is one */
export const amount = (text: string | undefined): number | undefined => {
  const n = Number(text?.replace(/[₹,\s]/g, ''));
  return text?.trim() && n >= 0 ? n : undefined;
};

/** Of this agreement, else the rent set for the item everywhere; a signed paper keeps its own */
export const rentOf = (agreement: SetupAgreement, line: Line, answers: Answers): number =>
  amount(answers.agreements[agreement.key]?.rents?.[line.itemId]) ??
  (line.source === 'paper' ? undefined : amount(answers.rents[line.itemId])) ??
  line.ratePerDay;

/** The latest day it can start: the one of its first challan */
export const latestStart = (agreement: SetupAgreement, challans: SetupStockChallan[]): string =>
  challans
    .filter(c => agreement.challans.includes(c.key))
    .reduce((first, c) => (c.date < first ? c.date : first), '9999-12-31');

export const startOf = (agreement: SetupAgreement, start: string, answers: Answers): string =>
  answers.agreements[agreement.key]?.start ?? answers.start ?? start;

/** Items that are at ₹0 in an agreement, one time each */
export function withoutRent(list: SetupAgreement[], answers: Answers): Line[] {
  const found = new Map<string, Line>();
  for (const a of list) {
    for (const line of a.lines) if (!rentOf(a, line, answers)) found.set(line.itemId, line);
  }
  return [...found.values()];
}

export function toStock(
  requestId: string,
  challans: SetupStockChallan[],
  drafted: { startDate: string; agreements: SetupAgreement[] },
  answers: Answers
): SaveSetupStockInput {
  const used = new Set(drafted.agreements.flatMap(a => a.lines.map(l => l.itemId)));
  return {
    requestId,
    challans,
    agreements: drafted.agreements.map(a => ({
      key: a.key,
      partyId: a.partyId,
      site: a.site,
      challans: a.challans,
      startDate: startOf(a, drafted.startDate, answers),
      lines: a.lines.map(l => ({ itemId: l.itemId, ratePerDay: rentOf(a, l, answers) })),
    })),
    rents: Object.entries(answers.rents).flatMap(([itemId, text]) => {
      const ratePerDay = amount(text);
      return ratePerDay !== undefined && used.has(itemId) ? [{ itemId, ratePerDay }] : [];
    }),
  };
}
