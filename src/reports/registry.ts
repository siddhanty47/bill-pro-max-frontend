/**
 * Frontend report registry: filters + preview per report type.
 * Backend half: services/reports/registry.ts. Docs: docs/features/reports.md.
 */
import { StatementPreview } from '../components/statements/StatementPreview';
import type { ReportFileFormat, ReportParams, ReportType } from '../types';
import { PartyScopeFields } from './PartyScopeFields';
import type { ReportUiDef } from './types';
import type { ComponentType } from 'react';
import type { ReportData } from '../types';
import {
  AsOfFields,
  CartageFields,
  ChallanRegisterFields,
  DepositsHeldFields,
  MaterialOnRentFields,
  RegisterFields,
  RentCheckFields,
  RevenueFields,
  PeriodFields,
  StockSummaryFields,
} from './BusinessReportFields';
import { fyStartIso, todayIso } from './params';
import { StockSummaryPreview } from '../components/reports/previews/StockSummaryPreview';
import { MaterialOnRentPreview } from '../components/reports/previews/MaterialOnRentPreview';
import { ReceivablesAgingPreview } from '../components/reports/previews/ReceivablesAgingPreview';
import { OutstandingSummaryPreview } from '../components/reports/previews/OutstandingSummaryPreview';
import { SalesRegisterPreview } from '../components/reports/previews/SalesRegisterPreview';
import { RevenueBreakdownPreview } from '../components/reports/previews/RevenueBreakdownPreview';
import { CollectionsPreview } from '../components/reports/previews/CollectionsPreview';
import { ChallanRegisterPreview } from '../components/reports/previews/ChallanRegisterPreview';
import { CartageSummaryPreview } from '../components/reports/previews/CartageSummaryPreview';
import { DepositsHeldPreview } from '../components/reports/previews/DepositsHeldPreview';
import { RentCheckPreview } from '../components/reports/previews/RentCheckPreview';
import { YearEstimatePreview } from '../components/reports/previews/YearEstimatePreview';
import type { ReportCategory } from '../types';

/** The server answers each type with its own data shape; this ties a preview to its type */
const previewOf = <D>(Preview: ComponentType<{ data: D }>) =>
  Preview as unknown as ComponentType<{ data: ReportData }>;

const needs = (params: ReportParams, fields: Array<[string, string]>): string[] =>
  fields.filter(([key]) => !params[key]).map(([, label]) => label);

const statementMissing = (params: ReportParams): string[] =>
  [!params.partyId && 'Party', !params.from && 'From date', !params.to && 'To date'].filter(
    (label): label is string => Boolean(label)
  );

/** Every business-wide report is a table: PDF, CSV and Excel */
const TABLE_FORMATS: ReportFileFormat[] = ['pdf', 'csv', 'xlsx'];

function statement(type: ReportType, kind: string, title: string): ReportUiDef {
  return {
    type,
    title,
    category: 'parties',
    Fields: PartyScopeFields,
    Preview: previewOf(StatementPreview),
    formats: ['pdf', 'csv'],
    missing: statementMissing,
    fileName: (params, format) => `${kind}-statement-${params.from}-${params.to}.${format}`,
  };
}

const periodMissing = (params: ReportParams): string[] =>
  needs(params, [
    ['from', 'From date'],
    ['to', 'To date'],
  ]);

/** A register: a period (this FY to date by default), party / site filters */
function register(
  type: ReportType,
  title: string,
  category: ReportCategory,
  Fields: ReportUiDef['Fields'],
  Preview: ReportUiDef['Preview'],
  extra: ReportParams = {}
): ReportUiDef {
  return {
    type,
    title,
    category,
    Fields,
    Preview,
    formats: TABLE_FORMATS,
    defaults: () => ({ from: fyStartIso(), to: todayIso(), ...extra }),
    missing: periodMissing,
    fileName: (params, format) => `${type}-${params.from}-${params.to}.${format}`,
  };
}

export const reportUi: Record<ReportType, ReportUiDef> = {
  'party-ledger': statement('party-ledger', 'ledger', 'Party ledger'),
  'party-bills': statement('party-bills', 'bills', 'Party bills'),
  'party-items': statement('party-items', 'items', 'Party items'),
  'party-aging': statement('party-aging', 'aging', 'Party aging'),
  'rent-check': {
    ...register(
      'rent-check',
      'Rent check',
      'parties',
      RentCheckFields,
      previewOf(RentCheckPreview)
    ),
    missing: statementMissing,
  },
  'stock-summary': {
    type: 'stock-summary',
    title: 'Stock summary',
    category: 'inventory',
    Fields: StockSummaryFields,
    Preview: previewOf(StockSummaryPreview),
    formats: TABLE_FORMATS,
    missing: () => [],
    fileName: (_params, format) => `stock-summary-${todayIso()}.${format}`,
  },
  'material-on-rent': {
    type: 'material-on-rent',
    title: 'Material on rent',
    category: 'inventory',
    Fields: MaterialOnRentFields,
    Preview: previewOf(MaterialOnRentPreview),
    formats: TABLE_FORMATS,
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
    formats: TABLE_FORMATS,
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
    formats: TABLE_FORMATS,
    defaults: () => ({ from: fyStartIso(), to: todayIso() }),
    missing: periodMissing,
    fileName: (params, format) => `outstanding-summary-${params.from}-${params.to}.${format}`,
  },
  'sales-register': register(
    'sales-register',
    'Sales register (GST)',
    'sales',
    RegisterFields,
    previewOf(SalesRegisterPreview)
  ),
  'revenue-breakdown': register(
    'revenue-breakdown',
    'Revenue breakdown',
    'sales',
    RevenueFields,
    previewOf(RevenueBreakdownPreview),
    { groupBy: 'month' }
  ),
  'year-estimate': {
    type: 'year-estimate',
    title: 'Year estimate',
    category: 'sales',
    Fields: AsOfFields,
    Preview: previewOf(YearEstimatePreview),
    formats: TABLE_FORMATS,
    defaults: () => ({ asOf: todayIso() }),
    missing: params => needs(params, [['asOf', 'As of date']]),
    fileName: (params, format) => `year-estimate-${params.asOf}.${format}`,
  },
  'collections-register': register(
    'collections-register',
    'Collections register',
    'payments',
    RegisterFields,
    previewOf(CollectionsPreview)
  ),
  'challan-register': register(
    'challan-register',
    'Challan register',
    'challans',
    ChallanRegisterFields,
    previewOf(ChallanRegisterPreview)
  ),
  'cartage-summary': register(
    'cartage-summary',
    'Cartage summary',
    'challans',
    CartageFields,
    previewOf(CartageSummaryPreview),
    { groupBy: 'party' }
  ),
  'deposits-held': {
    type: 'deposits-held',
    title: 'Deposits held',
    category: 'payments',
    Fields: DepositsHeldFields,
    Preview: previewOf(DepositsHeldPreview),
    formats: TABLE_FORMATS,
    missing: () => [],
    fileName: (_params, format) => `deposits-held-${todayIso()}.${format}`,
  },
};

export const reportUiList = (): ReportUiDef[] => Object.values(reportUi);

export const isReportType = (value: string): value is ReportType =>
  Object.prototype.hasOwnProperty.call(reportUi, value);
