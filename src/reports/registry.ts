/**
 * Frontend report registry: filters + preview per report type.
 * Backend half: services/reports/registry.ts. Docs: docs/features/reports.md.
 */
import { StatementPreview } from '../components/statements/StatementPreview';
import type { ReportParams, ReportType } from '../types';
import { PartyScopeFields } from './PartyScopeFields';
import type { ReportUiDef } from './types';

const statementMissing = (params: ReportParams): string[] =>
  [!params.partyId && 'Party', !params.from && 'From date', !params.to && 'To date'].filter(
    (label): label is string => Boolean(label)
  );

function statement(type: ReportType, kind: string, title: string): ReportUiDef {
  return {
    type,
    title,
    category: 'parties',
    Fields: PartyScopeFields,
    Preview: StatementPreview,
    missing: statementMissing,
    fileName: (params, format) => `${kind}-statement-${params.from}-${params.to}.${format}`,
  };
}

export const reportUi: Record<ReportType, ReportUiDef> = {
  'party-ledger': statement('party-ledger', 'ledger', 'Party ledger'),
  'party-bills': statement('party-bills', 'bills', 'Party bills'),
  'party-items': statement('party-items', 'items', 'Party items'),
  'party-aging': statement('party-aging', 'aging', 'Party aging'),
};

export const reportUiList = (): ReportUiDef[] => Object.values(reportUi);

export const isReportType = (value: string): value is ReportType =>
  Object.prototype.hasOwnProperty.call(reportUi, value);
