/**
 * Frontend report registry: filters + preview per report type.
 * Backend half: services/reports/registry.ts. Docs: docs/features/reports.md.
 */
import { StatementPreview } from '../components/statements/StatementPreview';
import type { ReportParams, ReportType } from '../types';
import { PartyScopeFields } from './PartyScopeFields';
import type { ReportUiDef } from './types';
import type { ComponentType } from 'react';
import type { ReportData } from '../types';
import {
  AsOfFields,
  MaterialOnRentFields,
  PeriodFields,
  StockSummaryFields,
} from './BusinessReportFields';
import { fyStartIso, todayIso } from './params';
import { StockSummaryPreview } from '../components/reports/previews/StockSummaryPreview';
import { MaterialOnRentPreview } from '../components/reports/previews/MaterialOnRentPreview';
import { ReceivablesAgingPreview } from '../components/reports/previews/ReceivablesAgingPreview';
import { OutstandingSummaryPreview } from '../components/reports/previews/OutstandingSummaryPreview';

/** The server answers each type with its own data shape; this ties a preview to its type */
const previewOf = <D>(Preview: ComponentType<{ data: D }>) =>
  Preview as unknown as ComponentType<{ data: ReportData }>;

const needs = (params: ReportParams, fields: Array<[string, string]>): string[] =>
  fields.filter(([key]) => !params[key]).map(([, label]) => label);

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
    Preview: previewOf(StatementPreview),
    missing: statementMissing,
    fileName: (params, format) => `${kind}-statement-${params.from}-${params.to}.${format}`,
  };
}

export const reportUi: Record<ReportType, ReportUiDef> = {
  'party-ledger': statement('party-ledger', 'ledger', 'Party ledger'),
  'party-bills': statement('party-bills', 'bills', 'Party bills'),
  'party-items': statement('party-items', 'items', 'Party items'),
  'party-aging': statement('party-aging', 'aging', 'Party aging'),
  'stock-summary': {
    type: 'stock-summary',
    title: 'Stock summary',
    category: 'inventory',
    Fields: StockSummaryFields,
    Preview: previewOf(StockSummaryPreview),
    missing: () => [],
    fileName: (_params, format) => `stock-summary-${todayIso()}.${format}`,
  },
  'material-on-rent': {
    type: 'material-on-rent',
    title: 'Material on rent',
    category: 'inventory',
    Fields: MaterialOnRentFields,
    Preview: previewOf(MaterialOnRentPreview),
    defaults: () => ({ asOf: todayIso(), groupBy: 'item' }),
    missing: params => needs(params, [['asOf', 'As of date']]),
    fileName: (params, format) => `material-on-rent-${params.asOf}.${format}`,
  },
  'receivables-aging': {
    type: 'receivables-aging',
    title: 'Receivables aging',
    category: 'parties',
    Fields: AsOfFields,
    Preview: previewOf(ReceivablesAgingPreview),
    defaults: () => ({ asOf: todayIso() }),
    missing: params => needs(params, [['asOf', 'As of date']]),
    fileName: (params, format) => `receivables-aging-${params.asOf}.${format}`,
  },
  'outstanding-summary': {
    type: 'outstanding-summary',
    title: 'Outstanding summary',
    category: 'parties',
    Fields: PeriodFields,
    Preview: previewOf(OutstandingSummaryPreview),
    defaults: () => ({ from: fyStartIso(), to: todayIso() }),
    missing: params =>
      needs(params, [
        ['from', 'From date'],
        ['to', 'To date'],
      ]),
    fileName: (params, format) => `outstanding-summary-${params.from}-${params.to}.${format}`,
  },
};

export const reportUiList = (): ReportUiDef[] => Object.values(reportUi);

export const isReportType = (value: string): value is ReportType =>
  Object.prototype.hasOwnProperty.call(reportUi, value);
