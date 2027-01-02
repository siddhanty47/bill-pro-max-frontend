/**
 * @file Which pages a role may open. The menu, search results, links and `RoleOutlet` all ask
 * `mayOpen`, so a page is never offered to someone who can't use it.
 */
import type { Access } from './permissions';

type Rule = (a: Access) => boolean;
const always: Rule = () => true;
/** Agreements and quotations are mostly rates */
const withRates: Rule = a => a.can('read', 'party') && a.seesMoney;

/** Longest matching start wins; a path not listed is open (unknown paths go Home by themselves) */
const RULES: [string, Rule][] = [
  ['/my-attendance', always],
  ['/profile', always],
  ['/learn', always],
  ['/inventory', a => a.can('read', 'inventory')],
  ['/parties', a => a.can('read', 'party')],
  ['/agreements', withRates],
  ['/quotations', withRates],
  ['/quotations/new', a => a.can('create', 'party')],
  ['/challans', a => a.can('read', 'challan')],
  ['/bills', a => a.can('read', 'bill')],
  ['/bill-notes', a => a.can('read', 'bill')],
  ['/year-close', a => a.can('read', 'bill')],
  ['/transactions', a => a.can('read', 'payment')],
  ['/purchases', a => a.can('read', 'payment')],
  ['/reports', a => a.can('read', 'report')],
  ['/team', a => a.manages],
  ['/attendance', a => a.can('read', 'employee')],
  ['/business', a => a.can('read', 'business')],
  ['/import/parties', a => a.can('create', 'party')],
  ['/import/items', a => a.can('create', 'inventory')],
  ['/site-stock', a => a.can('update', 'party')],
];

/** Whether this person may open an app address (query and hash are ignored). */
export function mayOpen(access: Access, to: string): boolean {
  const path = to.split(/[?#]/)[0];
  const rule = RULES.filter(([p]) => path === p || path.startsWith(`${p}/`)).sort(
    (a, b) => b[0].length - a[0].length
  )[0];
  return rule ? rule[1](access) : true;
}
