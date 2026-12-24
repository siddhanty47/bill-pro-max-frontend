import { useState, type FormEvent } from 'react';
import { useSelector } from 'react-redux';
import { getErrorMessage } from '../../../api/baseApi';
import { useEditAssistantScanRowMutation } from '../../../api/assistantApi';
import { useGetInventoryQuery } from '../../../api/inventoryApi';
import { useGetPartiesQuery } from '../../../api/partyApi';
import type { RootState } from '../../../store';
import type { AssistantScanResult } from '../../../types';
import {
  DateInput,
  Button,
  Field,
  FormDialog,
  IconButton,
  Input,
  SegmentedControl,
  Select,
} from '../../ui';
import { rowFormProblem, type Line } from './scanRows';
import styles from './ScanReview.module.css';

export interface ScanRowDialogProps {
  jobId: string;
  rowKey: string;
  label: string;
  scan: AssistantScanResult;
  onClose: () => void;
  /** Called with the saved row's readiness. */
  onSaved: (ready: boolean) => void;
}

/**
 * Edit one scanned challan before it is created: type, party, site, date, number and the
 * delivered/returned items (damaged items stay as scanned). Saves to the scan, not a challan.
 */
export function ScanRowDialog({
  jobId,
  rowKey,
  label,
  scan,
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
  const [lines, setLines] = useState<Line[]>(
    d.items.map(i => ({
      itemId: i.itemId ?? '',
      quantity: String(i.quantity),
      ...(i.itemId ? {} : { read: i.readAs ?? i.itemName }),
    }))
  );
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const touch =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setDirty(true);
    };
  const party = parties.find(p => p._id === partyId);
  const sites = (party?.agreements ?? []).filter(a => a.status === 'active');
  const addressOf = (code: string) => party?.sites.find(s => s.code === code)?.address;
  const setLine = (i: number, patch: Partial<Line>) =>
    touch(setLines)(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = rowFormProblem({ partyId, agreementId, date, lines });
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
          items: lines.map(l => ({ itemId: l.itemId, quantity: Number(l.quantity) })),
        },
      }).unwrap();
      const saved = job.items.find(i => i.key === rowKey)?.result as
        AssistantScanResult | undefined;
      onSaved(Boolean(saved?.ready));
      onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const formId = `scan-row-${rowKey}`;
  return (
    <FormDialog
      isOpen
      onClose={onClose}
      title={`Edit ${label}`}
      formId={formId}
      submitLabel="Save challan"
      isSaving={isLoading}
      isDirty={dirty}
      error={error}
    >
      <form id={formId} className={styles.form} onSubmit={submit} noValidate>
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
              setAgreementId('');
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
        <fieldset className={styles.lines}>
          <legend className={styles.legend}>Items</legend>
          {lines.map((l, i) => (
            <div key={i} className={styles.line}>
              <Select
                aria-label={`Item ${i + 1}`}
                value={l.itemId}
                onChange={e => setLine(i, { itemId: e.target.value })}
              >
                <option value="">
                  {l.read ? `Pick an item (photo says ${l.read})` : 'Pick an item'}
                </option>
                {inventory.map(item => (
                  <option key={item._id} value={item._id}>
                    {item.code} · {item.name}
                  </option>
                ))}
              </Select>
              <Input
                aria-label={`Quantity ${i + 1}`}
                inputMode="numeric"
                mono
                value={l.quantity}
                onChange={e => setLine(i, { quantity: e.target.value })}
              />
              <IconButton
                icon="close"
                label={`Remove item ${i + 1}`}
                onClick={() => touch(setLines)(lines.filter((_, k) => k !== i))}
              />
            </div>
          ))}
          <Button
            size="sm"
            icon="plus"
            onClick={() => touch(setLines)([...lines, { itemId: '', quantity: '1' }])}
          >
            Add item
          </Button>
        </fieldset>
      </form>
    </FormDialog>
  );
}
