import type { ComponentType } from 'react';
import type {
  ReportCategory,
  ReportData,
  ReportFileFormat,
  ReportParams,
  ReportType,
} from '../types';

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
  /** Renders the data the server answers for this type (see `previewOf`) */
  Preview: ComponentType<{ data: ReportData }>;
  /** Filters filled in when absent (e.g. `asOf` = today) */
  defaults?(): ReportParams;
  /** Labels of required filters still empty, e.g. ['From date', 'To date'] */
  missing(params: ReportParams): string[];
  /** Download buttons, in order (party statements have no Excel) */
  formats: ReportFileFormat[];
  fileName(params: ReportParams, format: ReportFileFormat): string;
}
