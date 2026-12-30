/**
 * Page context for the assistant: what the user is looking at when they send a message (the
 * path, the open record and tab, a list's filters/search and its ticked rows). Pages register
 * their part with `useAssistantPageContext`; the panel reads the whole with
 * `useCurrentPageContext` (inside `AssistantPageContextProvider`) and sends it with each message (backend `assistantPageContextSchema`,
 * whose limits `clip` applies here so a long label never fails the request).
 */
import { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useCardActive } from '../recordCard';
import type { AssistantPageContext, AssistantPageRecordType } from '../../types';

/** What a page registers: everything but the path, which comes from the router. */
export type PageContextPart = Omit<AssistantPageContext, 'path'>;

export type Setter = (owner: symbol, part: PageContextPart | null) => void;

export const SetterContext = createContext<Setter | null>(null);
export const PartContext = createContext<PageContextPart | null | undefined>(undefined);

/** Register this page's context (null for none); cleared when the page unmounts. */
export function useAssistantPageContext(part: PageContextPart | null): void {
  const set = useContext(SetterContext);
  const owner = useRef(Symbol('page')).current;
  // A record waiting behind the open one is not what the user is looking at
  const active = useCardActive();
  const key = JSON.stringify(active ? part : null);
  useEffect(() => {
    set?.(owner, key === 'null' ? null : (JSON.parse(key) as PageContextPart));
  }, [set, owner, key]);
  useEffect(() => () => set?.(owner, null), [set, owner]);
}

const cut = (s: string, max: number): string => s.trim().slice(0, max);

/** The part within the backend limits, with empty pieces left out. */
function clip(part: PageContextPart): PageContextPart {
  const out: PageContextPart = {};
  if (part.tab?.trim()) out.tab = cut(part.tab, 40);
  if (part.record) {
    out.record = {
      type: part.record.type,
      id: cut(part.record.id, 64),
      label: cut(part.record.label, 120),
    };
  }
  if (part.list) {
    const filters = Object.entries(part.list.filters ?? {})
      .filter(([, v]) => v?.trim())
      .slice(0, 10)
      .map(([k, v]) => [cut(k, 40), cut(v, 60)]);
    const search = part.list.search?.trim();
    out.list = {
      entity: cut(part.list.entity, 40),
      ...(filters.length ? { filters: Object.fromEntries(filters) } : {}),
      ...(search ? { search: cut(search, 100) } : {}),
    };
  }
  if (part.selected?.items.length) {
    out.selected = {
      entity: cut(part.selected.entity, 40),
      items: part.selected.items
        .slice(0, 50)
        .map(i => ({ id: cut(i.id, 64), label: cut(i.label, 120) })),
    };
  }
  return out;
}

/** The context to send with a message; undefined outside the provider. */
export function useCurrentPageContext(): AssistantPageContext | undefined {
  const { pathname } = useLocation();
  const part = useContext(PartContext);
  return useMemo(
    () =>
      part === undefined
        ? undefined
        : { path: pathname.slice(0, 200), ...(part ? clip(part) : {}) },
    [pathname, part]
  );
}

const RECORD_NOUNS: Record<AssistantPageRecordType, string> = {
  party: 'Party',
  agreement: 'Agreement',
  quotation: 'Quotation',
  challan: 'Challan',
  bill: 'Bill',
  billNote: 'Note',
  payment: 'Payment',
  item: 'Item',
};

const sentence = (s: string): string => {
  const words = s.replace(/[-_]/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Short chip text, e.g. "Bill INV/1 · Payments", "3 bills selected", "Bills · overdue". */
export function pageContextLabel(ctx: AssistantPageContext): string {
  if (ctx.selected) return `${ctx.selected.items.length} ${ctx.selected.entity} selected`;
  if (ctx.record) {
    const base = `${RECORD_NOUNS[ctx.record.type]} ${ctx.record.label}`;
    return ctx.tab ? `${base} · ${sentence(ctx.tab)}` : base;
  }
  if (ctx.list) {
    return [
      sentence(ctx.list.entity),
      ...Object.values(ctx.list.filters ?? {}),
      ...(ctx.list.search ? [`“${ctx.list.search}”`] : []),
    ].join(' · ');
  }
  const first = ctx.path.split('/').filter(Boolean)[0];
  return first ? sentence(first) : 'Dashboard';
}
