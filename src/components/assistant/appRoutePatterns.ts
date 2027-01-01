/**
 * Frontend route patterns the assistant may link to. Exact copy of
 * `APP_ROUTE_PATTERNS` in the backend repo's
 * `src/services/assistant/display/links.ts`; `appRoutePatterns.test.ts` checks
 * each one is a route in `App.tsx`. Keep both lists in step.
 */
export const APP_ROUTE_PATTERNS: readonly string[] = [
  '/',
  '/profile',
  '/parties',
  '/parties/:partyId',
  '/agreements',
  '/agreements/:agreementId',
  '/challans',
  '/challans/:challanId',
  '/bills',
  '/bills/:billId',
  '/bill-notes',
  '/bill-notes/:noteId',
  '/inventory',
  '/inventory/:itemId',
  '/payments',
  '/payments/:paymentId',
  '/purchases',
  '/purchases/:purchaseId',
  '/transactions',
  '/transactions/:paymentId',
  '/reports',
  '/reports/:type',
  '/share/:token',
  '/business',
  '/business/new',
  '/import/parties',
  '/import/items',
  '/site-stock',
  '/learn',
  '/learn/:area/:name',
  '/team',
  '/attendance',
  '/my-attendance',
  '/year-close',
  '/quotations/:id',
];
