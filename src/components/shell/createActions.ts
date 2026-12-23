/**
 * @file Everything a user can create, shared by the phone "+" sheet. Each `to` opens the page
 * with its create form (`?new=`, read by `useNewParam`). Agreements, notes and sites need a
 * parent record, so they are created from that record instead.
 */
import type { IconName } from '../ui';

export type CreateAction = {
  id:
    | 'item'
    | 'party'
    | 'quotation'
    | 'delivery'
    | 'return'
    | 'transfer'
    | 'bill'
    | 'payment'
    | 'expense'
    | 'purchase'
    | 'employee'
    | 'invite';
  label: string;
  icon: IconName;
  to: string;
  /** Shown only when the user passes this check (mirrors the page's own button). */
  requires?: 'manageEmployees' | 'editMoney';
};

export const createActions: CreateAction[] = [
  { id: 'item', label: 'Item', icon: 'inventory', to: '/inventory?new=item' },
  { id: 'party', label: 'Party', icon: 'parties', to: '/parties?new=party' },
  { id: 'quotation', label: 'Quotation', icon: 'agreements', to: '/quotations/new' },
  { id: 'delivery', label: 'Delivery', icon: 'arrow-right', to: '/challans?new=delivery' },
  { id: 'return', label: 'Return', icon: 'arrow-left', to: '/challans?new=return' },
  { id: 'transfer', label: 'Transfer', icon: 'challans', to: '/challans?new=transfer' },
  { id: 'bill', label: 'Bill', icon: 'bills', to: '/bills?new=bill' },
  { id: 'payment', label: 'Payment', icon: 'payments', to: '/transactions?new=payment' },
  {
    id: 'expense',
    label: 'Expense',
    icon: 'rupee',
    to: '/transactions?new=expense',
    requires: 'editMoney',
  },
  { id: 'purchase', label: 'Purchase', icon: 'purchases', to: '/purchases?new=purchase' },
  {
    id: 'employee',
    label: 'Employee',
    icon: 'team',
    to: '/team?new=employee',
    requires: 'manageEmployees',
  },
  { id: 'invite', label: 'Invite', icon: 'plus', to: '/team?new=invite' },
];
