/**
 * @file Everything a user can create, shared by the phone "+" sheet. Each `to` opens the page
 * with its create form (`?new=`, read by `useNewParam`). Agreements, notes and sites need a
 * parent record, so they are created from that record instead.
 */
import type { Access, Resource } from '../../access/permissions';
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
  /** What the user must be allowed to create (mirrors the page's own button) */
  needs: Resource;
};

export const createActions: CreateAction[] = [
  { id: 'item', label: 'Item', icon: 'inventory', to: '/inventory?new=item', needs: 'inventory' },
  { id: 'party', label: 'Party', icon: 'parties', to: '/parties?new=party', needs: 'party' },
  {
    id: 'quotation',
    label: 'Quotation',
    icon: 'agreements',
    to: '/quotations/new',
    needs: 'party',
  },
  {
    id: 'delivery',
    label: 'Delivery',
    icon: 'arrow-right',
    to: '/challans?new=delivery',
    needs: 'challan',
  },
  {
    id: 'return',
    label: 'Return',
    icon: 'arrow-left',
    to: '/challans?new=return',
    needs: 'challan',
  },
  {
    id: 'transfer',
    label: 'Transfer',
    icon: 'challans',
    to: '/challans?new=transfer',
    needs: 'challan',
  },
  { id: 'bill', label: 'Bill', icon: 'bills', to: '/bills?new=bill', needs: 'bill' },
  {
    id: 'payment',
    label: 'Payment',
    icon: 'payments',
    to: '/transactions?new=payment',
    needs: 'payment',
  },
  {
    id: 'expense',
    label: 'Expense',
    icon: 'rupee',
    to: '/transactions?new=expense',
    needs: 'payment',
  },
  {
    id: 'purchase',
    label: 'Purchase',
    icon: 'purchases',
    to: '/purchases?new=purchase',
    needs: 'payment',
  },
  {
    id: 'employee',
    label: 'Employee',
    icon: 'team',
    to: '/team?new=employee',
    needs: 'employee',
  },
  // Managers invite too, so this follows `employee`, not `user`
  { id: 'invite', label: 'Invite', icon: 'plus', to: '/team?new=invite', needs: 'employee' },
];

/** The tiles this person may use, in grid order. */
export const createActionsFor = (access: Access): CreateAction[] =>
  createActions.filter(a => access.can('create', a.needs));
