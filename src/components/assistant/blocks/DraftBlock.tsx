import { useState, type FormEvent } from 'react';
import { Button, Card, Field, IconButton, Input, StatusChip, Textarea } from '../../ui';
import type { AssistantDraftBlock, AssistantDraftItem } from '../../../types';
import type { ConfirmOutcome } from '../useAssistantTurn';
import styles from './DisplayBlocks.module.css';

export interface DraftBlockProps {
  block: AssistantDraftBlock;
  /** Save with the edited tool input (sent as the confirm override for the call). */
  onSave: (values: Record<string, unknown>) => void;
  onCancel: () => void;
  disabled: boolean;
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
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

function linesOf(values: Record<string, unknown>): Line[] {
  const items = Array.isArray(values.items) ? (values.items as Partial<AssistantDraftItem>[]) : [];
  return items.map(i => ({
    itemId: text(i.itemId),
    itemName: text(i.itemName) || 'Item',
    quantity: String(i.quantity ?? ''),
  }));
}

function titleOf(block: AssistantDraftBlock): string {
  if (block.form === 'challanItems') return 'Edit challan items';
  return block.values.type === 'return' ? 'Return challan' : 'Delivery challan';
}

/** Put `value` on `out` when non-empty, else drop the key. */
function setOptional(out: Record<string, unknown>, key: string, value: string): void {
  const v = value.trim();
  if (v) out[key] = v;
  else delete out[key];
}

/**
 * A pending challan write as an editable form, in place of its confirm card. Names
 * (party, items, challan number) are read-only; quantities, date, transport and the
 * reason are editable. Nothing is saved until Save.
 */
export function DraftBlock({ block, onSave, onCancel, disabled, outcome }: DraftBlockProps) {
  const { values } = block;
  const isCreate = block.form === 'challan';
  const [lines, setLines] = useState<Line[]>(() => linesOf(values));
  const [date, setDate] = useState(text(values.date));
  const [transporter, setTransporter] = useState(text(values.transporterName));
  const [vehicle, setVehicle] = useState(text(values.vehicleNumber));
  const [reason, setReason] = useState(text(values.reason));
  const [submitted, setSubmitted] = useState(false);
  const title = titleOf(block);

  if (outcome) {
    return (
      <Card
        title={title}
        padded={false}
        actions={
          <StatusChip status={outcome} tone={outcome === 'cancelled' ? 'neutral' : undefined} />
        }
      />
    );
  }

  const dateMissing = isCreate && !date;
  const setQty = (index: number, quantity: string) =>
    setLines(ls => ls.map((l, i) => (i === index ? { ...l, quantity } : l)));
  const remove = (index: number) => setLines(ls => ls.filter((_, i) => i !== index));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (dateMissing || lines.some(l => !validQty(l.quantity))) return;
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
            <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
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
        <Field label="Reason">
          <Textarea
            rows={2}
            value={reason}
            maxLength={500}
            onChange={e => setReason(e.target.value)}
          />
        </Field>
        <div className={styles.footer}>
          <div className={styles.actions}>
            <Button size="sm" onClick={onCancel} disabled={disabled}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" type="submit" disabled={disabled}>
              {isCreate ? 'Save challan' : 'Save items'}
            </Button>
          </div>
        </div>
      </form>
    </Card>
  );
}
