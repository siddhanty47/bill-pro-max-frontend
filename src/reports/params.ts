/**
 * Report params ↔ URL query string, and the party statement scope (site or agreement).
 */
import type { ReportParams, ReportRun } from '../types';

/** URL keys that are not report params */
const CONTROL_KEYS = new Set(['run']);

export function paramsFromSearch(sp: URLSearchParams): ReportParams {
  const params: ReportParams = {};
  sp.forEach((value, key) => {
    if (value !== '' && !CONTROL_KEYS.has(key)) params[key] = value;
  });
  return params;
}

export function paramsToSearch(params: ReportParams): URLSearchParams {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) sp.set(key, value);
  }
  return sp;
}

/** Scope select value: '' whole party, 'site:<code>', 'agreement:<id>' */
export function scopeValue(params: ReportParams): string {
  if (params.agreementId) return `agreement:${params.agreementId}`;
  if (params.siteCode) return `site:${params.siteCode}`;
  return '';
}

/** Params with the scope from a select value; never both siteCode and agreementId */
export function withScope(params: ReportParams, value: string): ReportParams {
  const next = { ...params };
  delete next.siteCode;
  delete next.agreementId;
  if (value.startsWith('site:')) next.siteCode = value.slice(5);
  else if (value.startsWith('agreement:')) next.agreementId = value.slice(10);
  return next;
}

/** URL that reopens a saved run and previews it */
export function runUrl(run: ReportRun): string {
  const search = paramsToSearch(run.params);
  search.set('run', '1');
  return `/reports/${run.type}?${search.toString()}`;
}
