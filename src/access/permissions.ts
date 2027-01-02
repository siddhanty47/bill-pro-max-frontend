/**
 * @file What each role may do, mirroring the backend's `middleware/rbac.ts`. It decides what the
 * app shows; the server checks every request (and takes money out of answers) on its own.
 */
export type Role =
  'owner' | 'manager' | 'accountant' | 'viewer' | 'staff' | 'client-portal' | 'employee';
export type Action = 'create' | 'read' | 'update' | 'delete';
export type Resource =
  | 'business'
  | 'party'
  | 'inventory'
  | 'challan'
  | 'bill'
  | 'payment'
  | 'report'
  | 'user'
  | 'employee'
  | 'account';

const ALL: Action[] = ['create', 'read', 'update', 'delete'];
const READ: Action[] = ['read'];

const PERMISSIONS: Record<Role, Partial<Record<Resource, Action[]>>> = {
  owner: {
    business: ALL,
    party: ALL,
    inventory: ALL,
    challan: ALL,
    bill: ALL,
    payment: ALL,
    report: ALL,
    user: ALL,
    employee: ALL,
    account: ALL,
  },
  manager: {
    business: READ,
    party: ALL,
    inventory: ALL,
    challan: ALL,
    bill: ALL,
    payment: ALL,
    report: ALL,
    employee: ALL,
    account: READ,
  },
  accountant: {
    party: READ,
    inventory: READ,
    challan: READ,
    bill: ALL,
    payment: ALL,
    report: READ,
    account: READ,
  },
  viewer: {
    party: READ,
    inventory: READ,
    challan: READ,
    bill: READ,
    payment: READ,
    report: READ,
  },
  staff: {
    party: READ,
    inventory: READ,
    challan: ['create', 'read', 'update'],
  },
  'client-portal': { challan: READ, bill: READ, payment: READ },
  employee: {},
};

/** What the signed-in person is and may do in the open business. */
export interface Access {
  /** Undefined until known, or without a business */
  role?: Role;
  /** The employee record their login is linked to */
  employeeId: string | null;
  can: (action: Action, resource: Resource) => boolean;
  /** Rates, charges, bills, dues: everyone but the yard (and employees) */
  seesMoney: boolean;
  isOwner: boolean;
  /** Owner or manager */
  manages: boolean;
}

export function accessOf(role: Role | undefined, employeeId: string | null = null): Access {
  const can = (action: Action, resource: Resource): boolean =>
    Boolean(role && PERMISSIONS[role]?.[resource]?.includes(action));
  return {
    role,
    employeeId,
    can,
    seesMoney: can('read', 'bill'),
    isOwner: role === 'owner',
    manages: role === 'owner' || role === 'manager',
  };
}
