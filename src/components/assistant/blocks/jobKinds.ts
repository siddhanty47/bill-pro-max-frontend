import type { TagType } from '../../../api/baseApi';
import type { AssistantJobKind } from '../../../types';

/** Polled while running, in case a socket event is missed. */
export const JOB_POLL_MS = 5000;

export interface KindCopy {
  running: string;
  noun: (n: number) => string;
  /** Caches the finished job made stale. */
  invalidate: TagType[];
  /**
   * Also refresh when the job is first seen already done: a small batch of
   * challans can finish before its first fetch.
   */
  refreshIfFirstSeenDone?: boolean;
}

/** Copy and stale caches per kind of job. */
export const KINDS: Record<AssistantJobKind, KindCopy> = {
  monthlyBills: {
    running: 'Making bills',
    noun: n => (n === 1 ? 'bill' : 'bills'),
    invalidate: ['Bill', 'BillNote', 'Dashboard'],
  },
  // A create run started from a scan's review; shown on the scan's own card
  challanCreate: {
    running: 'Creating challans',
    noun: n => (n === 1 ? 'challan' : 'challans'),
    // AssistantJob: the scan's rows now show their challans
    invalidate: ['Challan', 'Inventory', 'Bill', 'BillNote', 'Dashboard', 'AssistantJob'],
    refreshIfFirstSeenDone: true,
  },
  challanScan: {
    running: 'Scanning photos',
    noun: n => (n === 1 ? 'photo' : 'photos'),
    // A scan saves nothing
    invalidate: [],
  },
};
