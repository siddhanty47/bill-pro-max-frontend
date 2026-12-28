import { useState, type FormEvent } from 'react';
import { useSelector } from 'react-redux';
import { getErrorMessage } from '../../../api/baseApi';
import { useEditAssistantScanRowMutation } from '../../../api/assistantApi';
import { useGetInventoryQuery } from '../../../api/inventoryApi';
import { useGetPartiesQuery } from '../../../api/partyApi';
import type { RootState } from '../../../store';
import type { AssistantJob, AssistantScanResult, ExtractedChallanItem } from '../../../types';
import { DateInput, Field, FormDialog, Input, Notice, SegmentedControl, Select } from '../../ui';
import { TransporterPicker } from '../../forms/TransporterPicker';
import { ScanLines } from './ScanLines';
import { ScanPhoto } from './ScanPhoto';
import { fixReasons, rowFormProblem, type Line } from './scanRows';
import styles from './ScanReview.module.css';

export interface ScanRowDialogProps {
  jobId: string;
  rowKey: string;
  label: string;
  scan: AssistantScanResult;
  /** Why the last try to create it failed */
  failure?: string;
  /** One of a run of challans to fix: its place, and Skip to leave it as it is. */
  run?: { position: number; total: number; onSkip: () => void };
  onClose: () => void;
  /** Called with the saved scan job. A row that still has a problem keeps the dialog open. */
  onSaved: (job: AssistantJob, isReady: boolean) => void;
}

const linesOf = (items: ExtractedChallanItem[]): Line[] =>
  items.map(i => ({
    itemId: i.itemId ?? '',
    quantity: String(i.quantity),
    ...(i.itemId ? {} : { read: i.readAs ?? i.itemName }),
  }));
const itemsOf = (lines: Line[]) =>
  lines.map(l => ({ itemId: l.itemId, quantity: Number(l.quantity) }));

/**
 * Edit one scanned challan before it is created, with its photo beside the form and what to
 * check on top. Saves to the scan, not a challan. A save that still has a problem (e.g. the
 * number already exists) keeps the dialog open and says why.
 */
export function ScanRowDialog({
  jobId,
  rowKey,
  label,
  scan,
  failure,
  run,
  onClose,
  onSaved,
}: ScanRowDialogProps) {
  const businessId = useSelector((s: RootState) => s.auth.currentBusinessId) ?? '';
  const { data: parties = [] } = useGetPartiesQuery(businessId, { skip: !businessId });
  const { data: inventory = [] } = useGetInventoryQuery(businessId, { skip: !businessId });
  const [save, { isLoading }] = useEditAssistantScanRowMutation();

  const d = scan.draft;
  const [type, setType] = useState<'delivery' | 'return'>(d.type);
  const [partyId, setPartyId] = useState(d.partyId ?? '');
  const [agreementId, setAgreementId] = useState(d.agreementId ?? '');
  const [date, setDate] = useState(d.date ?? '');
  const [number, setNumber] = useState(d.challanNumber ?? '');
  const [lines, setLines] = useState(() => linesOf(d.items));
  const [damaged, setDamaged] = useState(() => linesOf(d.damagedItems));
  const [transporter, setTransporter] = useState((d.transporterName ?? '').slice(0, 100));
  const [vehicle, setVehicle] = useState((d.vehicleNumber ?? '').slice(0, 20));
  const [cartage, setCartage] = useState(d.cartageAmount === null ? '' : String(d.cartageAmount));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const touch =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setDirty(true);
    };
  const party = parties.find(p => p._id === partyId);
  const activeSites = (p: typeof party) => (p?.agreements ?? []).filter(a => a.status === 'active');
  const sites = activeSites(party);
  const addressOf = (code: string) => party?.sites.find(s => s.code === code)?.address;
  const reasons = [...(failure ? [failure] : []), ...fixReasons(scan)];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = rowFormProblem({
      partyId,
      agreementId,
      date,
      lines,
      damaged: type === 'return' ? damaged : [],
      cartage,
    });
    if (problem) {
      setError(problem);
      return;
    }
    setError(undefined);
    try {
      const job = await save({
        businessId,
        jobId,
        key: rowKey,
        edit: {
          type,
          partyId,
          agreementId,
          date,
          challanNumber: number.trim() || null,
          items: itemsOf(lines),
          damagedItems: type === 'return' ? itemsOf(damaged) : [],
          transporterName: transporter.trim() || null,
          vehicleNumber: vehicle.trim() || null,
          cartageAmount: cartage.trim() ? Number(cartage) : null,
        },
      }).unwrap();
      const saved = job.items.find(i => i.key === rowKey)?.result as
        AssistantScanResult | undefined;
      setDirty(false);
      onSaved(job, Boolean(saved?.ready));
      if (!saved?.ready)
        setError(saved?.conflicts.join(' ') || 'This challan still needs a check.');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const formId = `scan-row-${rowKey}`;
  return (
    <FormDialog
      isOpen
      onClose={onClose}
      title={run ? `Fix ${run.position} of ${run.total}: ${label}` : `Edit ${label}`}
      formId={formId}
      submitLabel={run && run.position < run.total ? 'Save and next' : 'Save challan'}
      onSkip={run?.onSkip}
      isSaving={isLoading}
      isDirty={dirty}
      error={error}
    >
      <div className={styles.split}>
        <div className={styles.photoSide}>
          <ScanPhoto jobId={jobId} photoKey={rowKey} label={label} />
        </div>
        <form id={formId} className={styles.form} onSubmit={submit} noValidate>
          {reasons.length > 0 && (
            <Notice tone="warning" title="Check">
              <ul className={styles.list}>
                {reasons.map((reason, i) => (
                  <li key={i}>{reason}</li>
                ))}
              </ul>
            </Notice>
          )}
          <SegmentedControl
            label="Type"
            value={type}
            onChange={touch(setType)}
            options={[
              { value: 'delivery', label: 'Delivery', dot: 'info' },
              { value: 'return', label: 'Return', dot: 'warning' },
            ]}
          />
          <Field label="Party" required>
            <Select
              value={partyId}
              onChange={e => {
                touch(setPartyId)(e.target.value);
                // The only site is the site
                const only = activeSites(parties.find(p => p._id === e.target.value));
                setAgreementId(only.length === 1 ? only[0].agreementId : '');
              }}
            >
              <option value="">Pick a party</option>
              {parties.map(p => (
                <option key={p._id} value={p._id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Site" required>
            <Select value={agreementId} onChange={e => touch(setAgreementId)(e.target.value)}>
              <option value="">Pick a site</option>
              {sites.map(a => (
                <option key={a.agreementId} value={a.agreementId}>
                  {[a.siteCode, addressOf(a.siteCode)].filter(Boolean).join(' · ')}
                </option>
              ))}
            </Select>
          </Field>
          <div className={styles.formRow}>
            <Field label="Date" required>
              <DateInput value={date} onChange={touch(setDate)} clearable />
            </Field>
            <Field label="Challan number" hint="Blank takes the next number">
              <Input mono value={number} onChange={e => touch(setNumber)(e.target.value)} />
            </Field>
          </div>
          <ScanLines
            legend="Items"
            noun="Item"
            lines={lines}
            inventory={inventory}
            onChange={touch(setLines)}
          />
          {type === 'return' && (
            <ScanLines
              legend="Damaged items"
              noun="Damaged item"
              lines={damaged}
              inventory={inventory}
              onChange={touch(setDamaged)}
            />
          )}
          <TransporterPicker
            name={transporter}
            vehicle={vehicle}
            onPick={(name, plate) => {
              touch(setTransporter)(name);
              touch(setVehicle)(plate);
            }}
          />
          <div className={styles.formRow}>
            <Field label="Transporter">
              <Input
                value={transporter}
                maxLength={100}
                onChange={e => touch(setTransporter)(e.target.value)}
              />
            </Field>
            <Field label="Vehicle">
              <Input
                mono
                value={vehicle}
                maxLength={20}
                onChange={e => touch(setVehicle)(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Cartage (₹)" hint="Blank takes the agreement's cartage">
            <Input
              mono
              inputMode="decimal"
              value={cartage}
              onChange={e => touch(setCartage)(e.target.value)}
            />
          </Field>
        </form>
      </div>
    </FormDialog>
  );
}
