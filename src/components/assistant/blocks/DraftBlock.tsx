import { useState, type FormEvent } from 'react';
import { DateInput, Card, Field, IconButton, Input, Textarea } from '../../ui';
import type { AssistantDraftBlock, AssistantDraftItem } from '../../../types';
import type { ConfirmOutcome } from '../useAssistantTurn';
import { TransporterPicker } from '../../forms/TransporterPicker';
import { BillDraft } from './BillDraft';
import { PartyDraft, RatesDraft, SiteDraft } from './PartyDrafts';
import { InventoryItemDraft, PaymentDraft } from './StockPaymentDrafts';
import { BusinessSettingsDraft, EmployeeDraft } from './AdminDrafts';
import { QuotationDraft } from './QuotationDraft';
import { AnsweredDraft, DraftFooter, type DraftFormProps } from './draftParts';
import { draftText as text, setOptional } from './draftValues';
import styles from './DisplayBlocks.module.css';

export interface DraftBlockProps extends DraftFormProps {
  /** Set once the write was answered: the card collapses to its title and outcome. */
  outcome?: ConfirmOutcome;
}

interface Line {
  itemId: string;
  itemName: string;
  quantity: string;
}

const QTY_ERROR = 'Enter a whole number of 1 or more';
const validQty = (q: string): boolean => /^\d+$/.test(q.trim()) && Number(q) >= 1;

function linesOf(values: Record<string, unknown>): Line[] {
  const items = Array.isArray(values.items) ? (values.items as Partial<AssistantDraftItem>[]) : [];
  return items.map(i => ({
    itemId: text(i.itemId),
    itemName: text(i.itemName) || 'Item',
    quantity: String(i.quantity ?? ''),
  }));
}

const TITLES: Partial<Record<AssistantDraftBlock['form'], string>> = {
  bill: 'New bill',
  challanItems: 'Edit challan items',
  party: 'Edit party',
  site: 'New site',
  agreementRates: 'Change rates',
  payment: 'Record payment',
  businessSettings: 'Business settings',
};

function titleOf(block: AssistantDraftBlock): string {
  const fixed = TITLES[block.form];
  if (fixed) return fixed;
  if (block.form === 'employee') {
    return typeof block.values.employeeId === 'string' ? 'Edit employee' : 'New employee';
  }
  if (block.form === 'quotation') {
    return typeof block.values.quotationId === 'string' ? 'Edit quotation' : 'New quotation';
  }
  if (block.form === 'inventoryItem') {
    return typeof block.values.itemId === 'string' ? 'Edit item' : 'New item';
  }
  return block.values.type === 'return' ? 'Return challan' : 'Delivery challan';
}

/**
 * A pending write as an editable form, in place of its confirm card. Nothing is saved until
 * Save; once answered the form collapses to its title and outcome.
 */
export function DraftBlock({ outcome, ...props }: DraftBlockProps) {
  if (outcome) return <AnsweredDraft title={titleOf(props.block)} outcome={outcome} />;
  switch (props.block.form) {
    case 'bill':
      return <BillDraft {...props} />;
    case 'party':
      return <PartyDraft {...props} />;
    case 'site':
      return <SiteDraft {...props} />;
    case 'agreementRates':
      return <RatesDraft {...props} />;
    case 'inventoryItem':
      return <InventoryItemDraft {...props} />;
    case 'payment':
      return <PaymentDraft {...props} />;
    case 'employee':
      return <EmployeeDraft {...props} />;
    case 'businessSettings':
      return <BusinessSettingsDraft {...props} />;
    case 'quotation':
      return <QuotationDraft {...props} />;
    default:
      return <ChallanDraft {...props} />;
  }
}

/**
 * A pending challan write as an editable form, in place of its confirm card. Names
 * (party, items, challan number) are read-only; quantities, date, transport and the
 * reason are editable. Nothing is saved until Save.
 */
function ChallanDraft({ block, onSave, onCancel, disabled }: DraftFormProps) {
  const { values } = block;
  const isCreate = block.form === 'challan';
  const [lines, setLines] = useState<Line[]>(() => linesOf(values));
  const [date, setDate] = useState(text(values.date));
  const [transporter, setTransporter] = useState(text(values.transporterName));
  const [vehicle, setVehicle] = useState(text(values.vehicleNumber));
  const [cartage, setCartage] = useState(
    typeof values.cartageCharge === 'number' ? String(values.cartageCharge) : ''
  );
  const [reason, setReason] = useState(text(values.reason));
  const [submitted, setSubmitted] = useState(false);
  const title = titleOf(block);

  const cartageBad = !/^\d*(\.\d{1,2})?$/.test(cartage.trim());
  const dateMissing = isCreate && !date;
  const setQty = (index: number, quantity: string) =>
    setLines(ls => ls.map((l, i) => (i === index ? { ...l, quantity } : l)));
  const remove = (index: number) => setLines(ls => ls.filter((_, i) => i !== index));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (dateMissing || cartageBad || lines.some(l => !validQty(l.quantity))) return;
    const out: Record<string, unknown> = {
      ...values,
      items: lines.map(l => ({
        itemId: l.itemId,
        itemName: l.itemName,
        quantity: Number(l.quantity),
      })),
    };
    if (isCreate) {
      out.date = date;
      setOptional(out, 'transporterName', transporter);
      setOptional(out, 'vehicleNumber', vehicle);
      if (cartage.trim()) out.cartageCharge = Number(cartage);
      else delete out.cartageCharge;
    }
    setOptional(out, 'reason', reason);
    onSave(out);
  };

  const subtitle = isCreate ? text(values.partyName) : text(values.challanNumber);

  return (
    <Card title={title} subtitle={subtitle || undefined}>
      <form className={styles.draft} onSubmit={submit} noValidate>
        {isCreate && (
          <Field label="Date" required error={submitted && dateMissing ? 'Pick a date' : undefined}>
            <DateInput value={date} onChange={setDate} clearable />
          </Field>
        )}
        {lines.map((line, i) => (
          <Field
            key={line.itemId || i}
            label={line.itemName}
            error={submitted && !validQty(line.quantity) ? QTY_ERROR : undefined}
            labelAction={
              <IconButton
                icon="close"
                size="sm"
                label={`Remove ${line.itemName}`}
                onClick={() => remove(i)}
                disabled={disabled || lines.length === 1}
              />
            }
          >
            <Input
              mono
              inputMode="numeric"
              aria-label={`Quantity of ${line.itemName}`}
              value={line.quantity}
              onChange={e => setQty(i, e.target.value)}
            />
          </Field>
        ))}
        {isCreate && (
          <TransporterPicker
            name={transporter}
            vehicle={vehicle}
            disabled={disabled}
            onPick={(name, number) => {
              setTransporter(name);
              setVehicle(number);
            }}
          />
        )}
        {isCreate && (
          <div className={styles.draftRow}>
            <Field label="Transporter">
              <Input
                value={transporter}
                maxLength={100}
                onChange={e => setTransporter(e.target.value)}
              />
            </Field>
            <Field label="Vehicle">
              <Input
                mono
                value={vehicle}
                maxLength={20}
                onChange={e => setVehicle(e.target.value)}
              />
            </Field>
          </div>
        )}
        {isCreate && (
          <Field
            label="Cartage (₹)"
            error={submitted && cartageBad ? 'Enter an amount, or leave it blank' : undefined}
          >
            <Input
              mono
              inputMode="decimal"
              value={cartage}
              onChange={e => setCartage(e.target.value)}
            />
          </Field>
        )}
        <Field label="Reason">
          <Textarea
            rows={2}
            value={reason}
            maxLength={500}
            onChange={e => setReason(e.target.value)}
          />
        </Field>
        <DraftFooter
          saveLabel={isCreate ? 'Save challan' : 'Save items'}
          onCancel={onCancel}
          disabled={disabled}
        />
      </form>
    </Card>
  );
}
