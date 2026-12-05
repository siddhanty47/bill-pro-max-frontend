import type { ComponentType } from 'react';
import type { ReportCategory, ReportParams, ReportType, StatementData } from '../types';

/** The filter fields of one report type */
export interface ReportFieldsProps {
  params: ReportParams;
  onChange(next: ReportParams): void;
  /** Report shown inside a party page: the party is fixed and its picker hidden */
  lockedPartyId?: string;
}

/** Frontend half of a report type (backend half: services/reports/registry.ts) */
export interface ReportUiDef {
  type: ReportType;
  title: string;
  category: ReportCategory;
  Fields: ComponentType<ReportFieldsProps>;
  Preview: ComponentType<{ data: StatementData }>;
  /** Labels of required filters still empty, e.g. ['From date', 'To date'] */
  missing(params: ReportParams): string[];
  fileName(params: ReportParams, format: 'pdf' | 'csv'): string;
}
