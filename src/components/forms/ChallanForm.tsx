/**
 * Challan creation form with predicted challan number,
 * color-coded type support, and running-quantity display per item. A date in a closed
 * financial year of the chosen site is refused at the date field.
 */
import { useAccess } from '../../access/AccessContext';
import { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type {
  Party,
  Inventory,
  Challan,
  CreateChallanInput,
  TransporterOption,
  ExtractedChallanData,
  Site,
} from '../../types';
import { NewSiteAgreement } from './NewSiteAgreement';
import ScanReviewPanel from './ScanReviewPanel';
import { useStockLevels } from '../../hooks/useStockLevels';
import {
  useGetNextChallanNumberQuery,
  useGetItemsWithPartyQuery,
  useExtractChallanFromPhotoMutation,
} from '../../api/challanApi';
import { getErrorMessage } from '../../api/baseApi';
import { useGetTransportersQuery } from '../../api/employeeApi';
import { useSiteLock } from '../../hooks/useSiteLock';
import { CodeAutocomplete, type AutocompleteItem } from '../CodeAutocomplete';
import { DocumentNumberBadge } from '../DocumentNumberBadge';
import {
  Button,
  Field,
  Fieldset,
  Icon,
  IconButton,
  Input,
  Notice,
  Select,
  StatusChip,
  Table,
  TBody,
  Td,
  Textarea,
  Th,
  THead,
  Tr,
} from '../ui';
import { formatDate } from '../../utils/format';
import { lossRateFor } from '../../utils/lossRates';
import { siteLabel } from '../../utils/sites';
import { optionalNumber } from './optionalNumber';
import { otherChargeOut, otherChargeRefine } from './otherCharge';
import styles from './ChallanForm.module.css';
import { QuantityTotal } from './QuantityTotal';
import { sumQuantities } from '../../utils/inventoryUtils';
import { FormDateInput } from './FormDateInput';
import { todayKey } from '../../utils/istDay';

/**
 * Compute the Indian financial year string (e.g. "2025-26") from a date.
 * FY runs April–March; Jan–Mar belongs to the previous FY.
 */
function getFinancialYear(date: Date): string {
  const month = date.getMonth();
  const year = date.getFullYear();
  const fyStartYear = month < 3 ? year - 1 : year;
  const fyEndYear = fyStartYear + 1;
  return `${fyStartYear}-${String(fyEndYear).slice(-2)}`;
}

/**
 * Client-side prediction of the next challan number using the already-loaded
 * challans list. Mirrors the backend logic: count challans whose number starts
 * with the matching prefix + FY, then increment.
 */
function predictChallanNumberLocally(
  challans: Challan[],
  type: 'delivery' | 'return',
  dateStr: string
): string {
  const prefix = type === 'delivery' ? 'D' : 'R';
  const fy = getFinancialYear(dateStr ? new Date(dateStr) : new Date());
  const pattern = `${prefix}-${fy}-`;
  const count = challans.filter(c => c.challanNumber.startsWith(pattern)).length;
  return `${prefix}-${fy}-${String(count + 1).padStart(4, '0')}`;
}

const challanSchema = z
  .object({
    type: z.enum(['delivery', 'return']),
    partyId: z.string().min(1, 'Select a party'),
    agreementId: z.string().min(1, 'Select an agreement'),
    date: z.string().min(1, 'Date is required'),
    challanSequence: z.number().int().min(1).max(9999).optional(),
    items: z
      .array(
        z.object({
          itemId: z.string().min(1, 'Select an item'),
          itemName: z.string().min(1),
          quantity: z
            .number({ error: 'Enter a quantity' })
            .int('Quantity must be a whole number')
            .min(1, 'Quantity must be at least 1'),
        })
      )
      .min(1, 'Add at least one item'),
    damagedItems: z
      .array(
        z.object({
          itemId: z.string().min(1, 'Select an item'),
          itemName: z.string().min(1),
          quantity: z
            .number({ error: 'Enter a quantity' })
            .int('Quantity must be a whole number')
            .min(1, 'Quantity must be at least 1'),
          damageRate: z.number({ error: 'Enter a rate' }).min(0, 'Rate cannot be negative'),
          note: z.string().max(500).optional(),
          lossType: z.enum(['damage', 'short', 'need_repair']),
        })
      )
      .optional(),
    notes: z.string().max(1000).optional(),
    transporterId: z.string().optional(),
    transporterName: z.string().max(100).optional(),
    vehicleNumber: z.string().max(20).optional(),
    cartageCharge: z.number().min(0).optional(),
    loadingCharge: z.number().min(0).optional(),
    unloadingCharge: z.number().min(0).optional(),
    otherCharge: z.number().min(0).optional(),
    otherChargeNote: z.string().trim().max(100).optional(),
  })
  .superRefine(otherChargeRefine);

type FormData = z.infer<typeof challanSchema>;

/**
 * Column name shown inside a grid cell on phones, where the header row is
 * hidden and each row stacks. Hidden from assistive tech: the control in the
 * cell carries its own label.
 */
function PhoneLabel({ children }: { children: string }) {
  return (
    <span className={styles.phoneLabel} aria-hidden="true">
      {children}
    </span>
  );
}

/** "Row 2: Select an item" for each grid row the schema rejected (first message per row). */
function rowMessages(rows: unknown): string[] {
  if (!Array.isArray(rows)) return [];
  const messages: string[] = [];
  rows.forEach((row, i) => {
    if (!row) return;
    const fields = row as Record<string, { message?: string } | undefined>;
    const message = ['itemId', 'quantity', 'damageRate', 'note']
      .map(key => fields[key]?.message)
      .find(Boolean);
    if (message) messages.push(`Row ${i + 1}: ${message}`);
  });
  return messages;
}

/** Options of the agreement box that make one for a site */
const NEW_FOR = 'new:';

interface ChallanFormProps {
  businessId: string;
  /** Challan type — determined by which button opened the form. */
  type: 'delivery' | 'return';
  parties: Party[];
  inventoryItems: Inventory[];
  /** Existing challans used as fallback for client-side number prediction. */
  challans: Challan[];
  onSubmit: (data: CreateChallanInput) => Promise<void>;
  /** Only used when the form renders its own actions (no `formId`) */
  onCancel?: () => void;
  isLoading?: boolean;
  /** Set inside a `FormDialog`: the form takes this id and renders no Cancel/Save */
  formId?: string;
  onDirtyChange?: (dirty: boolean) => void;
}

/**
 * Form for creating delivery or return challans.
 * Displays a predicted challan number and per-item running quantities
 * for the selected party + agreement combination.
 */
export function ChallanForm({
  businessId,
  type: challanType,
  parties,
  inventoryItems,
  challans,
  onSubmit,
  onCancel,
  isLoading,
  formId,
  onDirtyChange,
}: ChallanFormProps) {
  const [partySearchValue, setPartySearchValue] = useState('');
  const [itemSearchValues, setItemSearchValues] = useState<Record<number, string>>({});
  const [damagedItemSearchValues, setDamagedItemSearchValues] = useState<Record<number, string>>(
    {}
  );
  const [isExtracting, setIsExtracting] = useState(false);
  // The yard enters no amounts; the server fills them in from the agreement
  const { seesMoney } = useAccess();
  const [extractionWarnings, setExtractionWarnings] = useState<string[]>([]);
  const [extractionReview, setExtractionReview] = useState<ExtractedChallanData | null>(null);
  /** Scanned agreement to select once the chosen party's agreement options have rendered */
  const [pendingAgreementId, setPendingAgreementId] = useState<string | null>(null);
  const [extractChallanFromPhoto] = useExtractChallanFromPhotoMutation();
  const photoInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    formState: { errors, isDirty },
  } = useForm<FormData>({
    resolver: zodResolver(challanSchema),
    defaultValues: {
      type: challanType,
      date: todayKey(),
      items: [{ itemId: '', itemName: '', quantity: 1 }],
      damagedItems: [],
    },
  });

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const {
    fields,
    append,
    remove,
    replace: replaceItems,
  } = useFieldArray({
    control,
    name: 'items',
  });

  const {
    fields: damagedFields,
    append: appendDamaged,
    remove: removeDamaged,
    replace: replaceDamagedItems,
  } = useFieldArray({
    control,
    name: 'damagedItems',
  });

  const selectedPartyId = watch('partyId');
  const selectedAgreementId = watch('agreementId');
  const selectedParty = parties.find(p => p._id === selectedPartyId);
  const activeAgreements = useMemo(
    () => selectedParty?.agreements?.filter(a => a.status === 'active') ?? [],
    [selectedParty]
  );
  /** A challan can only go to a site with an agreement; for the others one can be made here */
  const sitesWithout = useMemo(
    () =>
      (selectedParty?.sites ?? []).filter(s => !activeAgreements.some(a => a.siteCode === s.code)),
    [selectedParty, activeAgreements]
  );
  const [askFor, setAskFor] = useState<Site | null>(null);
  /** Site whose agreement was just made: chosen once the parties are loaded again */
  const [madeFor, setMadeFor] = useState<string | null>(null);
  const made = madeFor && activeAgreements.find(a => a.siteCode === madeFor)?.agreementId;
  useEffect(() => {
    if (made) setValue('agreementId', made, { shouldValidate: true, shouldDirty: true });
  }, [made, setValue]);

  const challanDate = watch('date');
  const siteLock = useSiteLock(businessId, selectedPartyId, selectedAgreementId);
  const { availableOf } = useStockLevels(businessId);
  const agreementField = register('agreementId');
  const dateLocked = siteLock.isLocked(challanDate);

  /** Active transporters (slim list any challan creator may read) */
  const { data: transporterRows } = useGetTransportersQuery(businessId, { skip: !businessId });
  const transporters: TransporterOption[] = useMemo(() => transporterRows ?? [], [transporterRows]);

  // A scanned agreement is selected only once it is an option of the selected party (the select's
  // options render after partyId changes); one that is not among them is dropped.
  useEffect(() => {
    if (!pendingAgreementId || !selectedPartyId) return;
    if (activeAgreements.some(a => a.agreementId === pendingAgreementId)) {
      setValue('agreementId', pendingAgreementId, { shouldValidate: true });
    }
    setPendingAgreementId(null);
  }, [pendingAgreementId, selectedPartyId, activeAgreements, setValue]);

  /** Auto-fill cartage charges when agreement or challan type changes */
  const selectedAgreement = selectedParty?.agreements?.find(
    a => a.agreementId === selectedAgreementId
  );

  useEffect(() => {
    if (!selectedAgreement || !seesMoney) return;
    const terms = selectedAgreement.terms;
    const cartage = challanType === 'delivery' ? terms.deliveryCartage : terms.returnCartage;
    if (cartage != null) setValue('cartageCharge', cartage);
    if (terms.loadingCharge != null) setValue('loadingCharge', terms.loadingCharge);
    if (terms.unloadingCharge != null) setValue('unloadingCharge', terms.unloadingCharge);
  }, [selectedAgreementId, challanType, selectedAgreement, seesMoney, setValue]);

  /** Handle transporter selection — auto-fill name and vehicle */
  const handleTransporterChange = useCallback(
    (transporterId: string) => {
      setValue('transporterId', transporterId);
      const transporter = transporters.find(t => t._id === transporterId);
      if (transporter) {
        setValue('transporterName', transporter.name);
        setValue('vehicleNumber', transporter.details?.vehicleNumber ?? '');
      } else {
        setValue('transporterName', '');
        setValue('vehicleNumber', '');
      }
    },
    [transporters, setValue]
  );

  /** Fetch predicted next challan number; fall back to client-side estimation. */
  const {
    data: apiPredictedNumber,
    isFetching: isPredictedLoading,
    isError: isPredictedError,
  } = useGetNextChallanNumberQuery(
    { businessId, type: challanType, date: challanDate },
    { skip: !businessId || !challanDate }
  );

  const predictedNumber = useMemo(() => {
    if (apiPredictedNumber) return apiPredictedNumber;
    if (isPredictedError || !isPredictedLoading) {
      return predictChallanNumberLocally(challans, challanType, challanDate);
    }
    return undefined;
  }, [
    apiPredictedNumber,
    isPredictedError,
    isPredictedLoading,
    challans,
    challanType,
    challanDate,
  ]);

  /** Parse predicted number into prefix and default sequence */
  const challanPrefix = useMemo(() => {
    if (!predictedNumber) return '';
    const parts = predictedNumber.split('-');
    // Remove the last segment (sequence) to get the prefix
    return parts.slice(0, -1).join('-') + '-';
  }, [predictedNumber]);

  const defaultSequence = useMemo(() => {
    if (!predictedNumber) return undefined;
    const parts = predictedNumber.split('-');
    const seq = parseInt(parts[parts.length - 1], 10);
    return isNaN(seq) ? undefined : seq;
  }, [predictedNumber]);

  /** Set the default challan sequence when predicted number loads */
  useEffect(() => {
    if (defaultSequence != null) {
      setValue('challanSequence', defaultSequence);
    }
  }, [defaultSequence, setValue]);

  /**
   * Items with the selected party at the chosen agreement's site, counted by the backend's
   * shared party-stock rules (opening stock + challans), so the form shows the same number
   * as the statement and the share link.
   */
  const { data: apiItemsWithParty, isError: isItemsWithPartyError } = useGetItemsWithPartyQuery(
    { businessId, partyId: selectedPartyId, agreementId: selectedAgreementId },
    { skip: !businessId || !selectedPartyId || !selectedAgreementId }
  );

  /** Running quantity for an item, or null while it can't be known (no data or a failed load). */
  const getRunningQty = useCallback(
    (itemId: string): number | null => {
      if (!itemId) return 0;
      if (!apiItemsWithParty || isItemsWithPartyError) return null;
      return apiItemsWithParty.find(i => i.itemId === itemId)?.quantity ?? 0;
    },
    [apiItemsWithParty, isItemsWithPartyError]
  );

  const partyAutocompleteItems: AutocompleteItem[] = useMemo(() => {
    return parties
      .filter(p => p.isActive !== false && p.sites.length > 0)
      .map(party => ({
        code: party.code || party.name.substring(0, 4).toUpperCase(),
        label: party.name,
        sublabel: party.contact.person,
        id: party._id,
      }));
  }, [parties]);

  const inventoryAutocompleteItems: AutocompleteItem[] = useMemo(() => {
    return inventoryItems.map(item => {
      const avail = availableOf(item);
      return {
        code: item.code || item.name.substring(0, 4).toUpperCase(),
        label: item.name,
        sublabel: `Avail: ${avail} ${item.unit}`,
        id: item._id,
      };
    });
  }, [inventoryItems, availableOf]);

  const handlePartySelect = useCallback(
    (item: AutocompleteItem) => {
      setValue('partyId', item.id);
      setValue('agreementId', '');
      setPartySearchValue(item.code);
      setMadeFor(null);
      const party = parties.find(p => p._id === item.id);
      const hasAgreement = party?.agreements?.some(a => a.status === 'active');
      if (party && !hasAgreement && party.sites.length === 1) setAskFor(party.sites[0]);
    },
    [setValue, parties]
  );

  const handleInventorySelect = useCallback(
    (index: number, item: AutocompleteItem) => {
      const inventoryItem = inventoryItems.find(i => i._id === item.id);
      setValue(`items.${index}.itemId`, item.id);
      setValue(`items.${index}.itemName`, inventoryItem?.name || item.label);
      setItemSearchValues(prev => ({ ...prev, [index]: item.code }));
    },
    [inventoryItems, setValue]
  );

  const handleItemSearchChange = useCallback((index: number, value: string) => {
    setItemSearchValues(prev => ({ ...prev, [index]: value }));
  }, []);

  const handleDamagedItemSelect = useCallback(
    (index: number, item: AutocompleteItem) => {
      const inventoryItem = inventoryItems.find(i => i._id === item.id);
      setValue(`damagedItems.${index}.itemId`, item.id);
      setValue(`damagedItems.${index}.itemName`, inventoryItem?.name || item.label);
      setValue(
        `damagedItems.${index}.damageRate`,
        lossRateFor('damage', item.id, selectedAgreement, inventoryItem)
      );
      setValue(`damagedItems.${index}.lossType`, 'damage');
      setDamagedItemSearchValues(prev => ({ ...prev, [index]: item.code }));
    },
    [inventoryItems, selectedAgreement, setValue]
  );

  const handleDamagedItemSearchChange = useCallback((index: number, value: string) => {
    setDamagedItemSearchValues(prev => ({ ...prev, [index]: value }));
  }, []);

  /** Apply extracted data from a photo to the form fields */
  /**
   * Apply a scan to the form. Returns the result as applied: a party, agreement or item id that is
   * not in this business's lists is dropped (shown as "not matched" in the review).
   */
  const applyExtractedData = useCallback(
    (scanned: ExtractedChallanData): ExtractedChallanData => {
      const party = scanned.partyId ? parties.find(p => p._id === scanned.partyId) : undefined;
      const knownItem = (item: ExtractedChallanData['items'][number]) => {
        const inv = item.itemId ? inventoryItems.find(i => i._id === item.itemId) : undefined;
        return inv
          ? { ...item, itemName: inv.name }
          : { ...item, itemId: null, itemName: item.readAs ?? item.itemName };
      };
      const agreementOk =
        !!party && party.agreements?.some(a => a.agreementId === scanned.agreementId);
      const result: ExtractedChallanData = {
        ...scanned,
        partyId: party ? party._id : null,
        agreementId: agreementOk ? scanned.agreementId : null,
        items: scanned.items.map(knownItem),
        damagedItems: scanned.damagedItems.map(knownItem),
      };

      if (result.date) setValue('date', result.date);

      if (party) {
        setValue('partyId', party._id);
        setValue('agreementId', '');
        setPartySearchValue(party.code || party.name);
      }
      setPendingAgreementId(result.agreementId);

      if (result.challanNumber) {
        const seq = parseInt(result.challanNumber.replace(/\D/g, ''), 10);
        if (!isNaN(seq) && seq > 0 && seq <= 9999) {
          setValue('challanSequence', seq);
        }
      }

      if (result.vehicleNumber) setValue('vehicleNumber', result.vehicleNumber);
      if (result.transporterName) setValue('transporterName', result.transporterName);
      if (seesMoney && result.cartageAmount != null)
        setValue('cartageCharge', result.cartageAmount);

      // Replace items array atomically (avoid per-item remove/append re-renders)
      if (result.items.length > 0) {
        const newItems = result.items.map(item => ({
          itemId: item.itemId || '',
          itemName: item.itemName,
          quantity: item.quantity,
        }));
        replaceItems(newItems);

        const newSearchValues: Record<number, string> = {};
        result.items.forEach((item, index) => {
          // Always set search value so CodeAutocomplete input is never blank
          const inv = item.itemId ? inventoryItems.find(i => i._id === item.itemId) : null;
          newSearchValues[index] = inv?.code || inv?.name || item.itemName;
        });
        setItemSearchValues(newSearchValues);
      }

      // Handle damaged items for returns
      if (result.damagedItems.length > 0 && challanType === 'return') {
        // The scan resolves the agreement in this same pass (state still holds the old one).
        const scannedAgreement = party?.agreements?.find(a => a.agreementId === result.agreementId);
        const newDamagedItems = result.damagedItems.map(item => {
          const inv = inventoryItems.find(i => i._id === item.itemId);
          return {
            itemId: item.itemId || '',
            itemName: item.itemName,
            quantity: item.quantity,
            damageRate: lossRateFor('damage', item.itemId ?? '', scannedAgreement, inv),
            note: '',
            lossType: 'damage' as const,
          };
        });
        replaceDamagedItems(newDamagedItems);

        const newDamagedSearchValues: Record<number, string> = {};
        result.damagedItems.forEach((item, index) => {
          const inv = item.itemId ? inventoryItems.find(i => i._id === item.itemId) : null;
          newDamagedSearchValues[index] = inv?.code || inv?.name || item.itemName;
        });
        setDamagedItemSearchValues(newDamagedSearchValues);
      }
      return result;
    },
    [parties, inventoryItems, challanType, seesMoney, setValue, replaceItems, replaceDamagedItems]
  );

  /** Upload a challan photo and auto-fill the form with extracted data */
  const handlePhotoUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      if (file.size > 5 * 1024 * 1024) {
        setExtractionWarnings(['Image must be under 5MB. Use a smaller photo.']);
        return;
      }

      setIsExtracting(true);
      setExtractionWarnings([]);
      setExtractionReview(null);

      try {
        const result = await extractChallanFromPhoto({ businessId, photo: file }).unwrap();
        setExtractionReview(applyExtractedData(result));
      } catch (err) {
        setExtractionWarnings([getErrorMessage(err)]);
      } finally {
        setIsExtracting(false);
        e.target.value = '';
      }
    },
    [businessId, extractChallanFromPhoto, applyExtractedData]
  );

  const handleFormSubmit = async (data: FormData) => {
    if (siteLock.isLocked(data.date)) return;
    const damagedItems =
      data.type === 'return' && data.damagedItems?.length
        ? data.damagedItems
            .filter(d => d.itemId)
            .map(d => ({
              itemId: d.itemId,
              itemName: d.itemName,
              quantity: d.quantity,
              damageRate: d.damageRate,
              note: d.note || undefined,
              lossType: d.lossType || 'damage',
            }))
        : undefined;

    await onSubmit({
      type: data.type,
      partyId: data.partyId,
      agreementId: data.agreementId,
      date: data.date,
      challanSequence: data.challanSequence,
      items: data.items.map(item => ({
        itemId: item.itemId,
        itemName: item.itemName,
        quantity: item.quantity,
      })),
      damagedItems: damagedItems?.length ? damagedItems : undefined,
      notes: data.notes || undefined,
      transporterName: data.transporterName || undefined,
      vehicleNumber: data.vehicleNumber || undefined,
      cartageCharge: data.cartageCharge,
      loadingCharge: data.loadingCharge,
      unloadingCharge: data.unloadingCharge,
      ...otherChargeOut(data),
    });
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const onFormSubmit = handleSubmit(handleFormSubmit as any);

  /** Per-row messages from the schema (item not picked, bad quantity), shown under each grid. */
  const itemRowErrors = rowMessages(errors.items);
  const lossRowErrors = rowMessages(errors.damagedItems);

  return (
    <>
      <form id={formId} onSubmit={onFormSubmit} noValidate>
        {/* Photo upload for auto-fill */}
        <div className={styles.scan}>
          <input
            ref={photoInputRef}
            type="file"
            id="challan-photo"
            accept="image/jpeg,image/png,image/webp"
            className={styles.hiddenFileInput}
            onChange={handlePhotoUpload}
            disabled={isLoading || isExtracting}
            tabIndex={-1}
            aria-hidden="true"
          />
          {/* Android only offers the camera when the input asks for it with `capture`, so the
            camera gets its own input and button (shown on touch screens). */}
          <input
            ref={cameraInputRef}
            type="file"
            id="challan-camera"
            accept="image/*"
            capture="environment"
            className={styles.hiddenFileInput}
            onChange={handlePhotoUpload}
            disabled={isLoading || isExtracting}
            tabIndex={-1}
            aria-hidden="true"
          />
          <div className={styles.scanButtons}>
            <Button
              variant="ai"
              className={styles.cameraButton}
              onClick={() => cameraInputRef.current?.click()}
              loading={isExtracting}
              disabled={isLoading}
            >
              Take photo
            </Button>
            <Button
              variant="ai"
              onClick={() => photoInputRef.current?.click()}
              loading={isExtracting}
              disabled={isLoading}
            >
              Scan photo
            </Button>
          </div>
          {extractionWarnings.length > 0 && (
            <Notice tone="danger">
              {extractionWarnings.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
            </Notice>
          )}
          {extractionReview && (
            <ScanReviewPanel
              result={extractionReview}
              onDismiss={() => setExtractionReview(null)}
            />
          )}
        </div>

        <div className={styles.grid}>
          {/* Challan number: prefix (read-only) + editable sequence */}
          <DocumentNumberBadge
            label="Challan #"
            prefix={challanPrefix}
            isLoading={isPredictedLoading}
            disabled={isLoading || isPredictedLoading}
            variant={challanType}
            register={register('challanSequence', { setValueAs: optionalNumber })}
            error={errors.challanSequence?.message}
          />
          <Field
            label="Date"
            required
            error={errors.date?.message ?? (dateLocked ? siteLock.message : undefined)}
          >
            <FormDateInput control={control} name="date" disabled={isLoading} clearable />
          </Field>

          <div>
            <CodeAutocomplete
              label="Party"
              placeholder="Party code or name"
              value={partySearchValue}
              onChange={setPartySearchValue}
              items={partyAutocompleteItems}
              onSelect={handlePartySelect}
              disabled={isLoading}
              error={errors.partyId?.message}
              required
            />
            <input type="hidden" {...register('partyId')} />
          </div>
          <Field
            label={seesMoney ? 'Agreement' : 'Site'}
            required
            error={errors.agreementId?.message}
          >
            <Select
              {...agreementField}
              disabled={isLoading || !selectedPartyId}
              onChange={e => {
                const site = sitesWithout.find(s => `${NEW_FOR}${s.code}` === e.target.value);
                if (!site) return void agreementField.onChange(e);
                // The box stays on what was chosen before until there is an agreement
                e.target.value = selectedAgreementId ?? '';
                setAskFor(site);
              }}
            >
              <option value="">{seesMoney ? 'Select agreement' : 'Select site'}</option>
              {activeAgreements.map(agreement => (
                <option key={agreement.agreementId} value={agreement.agreementId}>
                  {siteLabel(agreement.siteCode, selectedParty?.sites)} (from{' '}
                  {formatDate(agreement.startDate)})
                </option>
              ))}
              {sitesWithout.map(site => (
                <option key={site.code} value={`${NEW_FOR}${site.code}`}>
                  {siteLabel(site.code, selectedParty?.sites)}: create agreement
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <input type="hidden" {...register('type')} />

        {/* Items — spreadsheet-style grid */}
        <Fieldset legend="Items" className={styles.section}>
          <Table aria-label="Items">
            <THead>
              <Tr className={styles.headRow}>
                <Th className={styles.colItem}>Item</Th>
                <Th align="right" className={styles.colQty}>
                  Qty
                </Th>
                <Th align="right" className={styles.colRunning}>
                  Running
                </Th>
                <Th className={styles.colAction} aria-label="Actions" />
              </Tr>
            </THead>
            <TBody>
              {fields.map((field, index) => {
                const currentItemId = watch(`items.${index}.itemId`);
                const runningQty = getRunningQty(currentItemId);
                // Over stock: flagged on the row; a draft still saves, confirming asks first
                const qtyNow = Number(watch(`items.${index}.quantity`));
                const invItem = inventoryItems.find(i => i._id === currentItemId);
                const yardQty = invItem ? availableOf(invItem) : null;
                const overRunning =
                  challanType === 'return' && runningQty != null && qtyNow > runningQty;
                const overYard = challanType === 'delivery' && yardQty != null && qtyNow > yardQty;
                const rowErrors = errors.items?.[index];

                return (
                  <Tr key={field.id} stackOnMobile className={styles.itemRow}>
                    <Td className={styles.colItem}>
                      <CodeAutocomplete
                        label=""
                        aria-label={`Item for row ${index + 1}`}
                        placeholder="Item code or name"
                        value={itemSearchValues[index] || ''}
                        onChange={value => handleItemSearchChange(index, value)}
                        items={inventoryAutocompleteItems}
                        onSelect={item => handleInventorySelect(index, item)}
                        disabled={isLoading}
                      />
                      <input type="hidden" {...register(`items.${index}.itemId`)} />
                      <input type="hidden" {...register(`items.${index}.itemName`)} />
                    </Td>
                    <Td align="right" className={styles.colQty}>
                      <PhoneLabel>Qty</PhoneLabel>
                      <Input
                        mono
                        grouped
                        align="right"
                        type="number"
                        inputMode="numeric"
                        aria-label={`Quantity for row ${index + 1}`}
                        invalid={!!rowErrors?.quantity}
                        {...register(`items.${index}.quantity`, { valueAsNumber: true })}
                        disabled={isLoading}
                      />
                    </Td>
                    <Td align="right" className={styles.colRunning}>
                      <PhoneLabel>Running</PhoneLabel>
                      <span className={styles.runningCell}>
                        {overRunning ? (
                          <StatusChip
                            status="running"
                            tone="danger"
                            title="More than the party has"
                          >
                            <Icon name="warning" size={12} />
                            <span className="mono">{runningQty}</span>
                            <span className={styles.srOnly}>
                              More than the {runningQty} with the party
                            </span>
                          </StatusChip>
                        ) : (
                          <StatusChip status="running" tone="neutral" title="With the party now">
                            <span className="mono">{runningQty ?? '–'}</span>
                          </StatusChip>
                        )}
                        {overYard && (
                          <StatusChip
                            status="yard"
                            tone="danger"
                            title={`Only ${yardQty} in the yard`}
                          >
                            <Icon name="warning" size={12} />
                            Yard <span className="mono">{yardQty}</span>
                            <span className={styles.srOnly}>Only {yardQty} in the yard</span>
                          </StatusChip>
                        )}
                      </span>
                    </Td>
                    <Td align="right" className={styles.colAction}>
                      <IconButton
                        label={`Remove row ${index + 1}`}
                        icon="close"
                        onClick={() => remove(index)}
                        disabled={isLoading || fields.length <= 1}
                      />
                    </Td>
                  </Tr>
                );
              })}
            </TBody>
          </Table>
          {errors.items?.message && <Notice tone="danger">{errors.items.message}</Notice>}
          {itemRowErrors.length > 0 && (
            <Notice tone="danger">
              {itemRowErrors.map(m => (
                <p key={m}>{m}</p>
              ))}
            </Notice>
          )}
          <div className={styles.addRow}>
            <Button
              size="sm"
              icon="plus"
              onClick={() => append({ itemId: '', itemName: '', quantity: 1 })}
              disabled={isLoading}
            >
              Add item
            </Button>
            <QuantityTotal label="Items total" quantity={sumQuantities(watch('items'))} />
          </div>
        </Fieldset>

        <Field label="Notes" className={styles.section}>
          <Textarea {...register('notes')} rows={2} disabled={isLoading} />
        </Field>

        {/* Loss section (return challans only) */}
        {challanType === 'return' && (
          <Fieldset legend="Loss" className={styles.section}>
            {damagedFields.length > 0 && (
              <Table aria-label="Loss items">
                <THead>
                  <Tr className={styles.headRow}>
                    <Th className={styles.colItem}>Item</Th>
                    <Th className={styles.colType}>Type</Th>
                    <Th align="right" className={styles.colQty}>
                      Qty
                    </Th>
                    {seesMoney && (
                      <Th align="right" className={styles.colRate}>
                        Rate
                      </Th>
                    )}
                    <Th className={styles.colNote}>Note</Th>
                    <Th className={styles.colAction} aria-label="Actions" />
                  </Tr>
                </THead>
                <TBody>
                  {damagedFields.map((field, index) => {
                    const rowErrors = errors.damagedItems?.[index];
                    return (
                      <Tr key={field.id} stackOnMobile className={styles.lossRow}>
                        <Td className={styles.colItem}>
                          <CodeAutocomplete
                            label=""
                            aria-label={`Loss item for row ${index + 1}`}
                            placeholder="Item code or name"
                            value={damagedItemSearchValues[index] || ''}
                            onChange={value => handleDamagedItemSearchChange(index, value)}
                            items={inventoryAutocompleteItems}
                            onSelect={item => handleDamagedItemSelect(index, item)}
                            disabled={isLoading}
                          />
                          <input type="hidden" {...register(`damagedItems.${index}.itemId`)} />
                          <input type="hidden" {...register(`damagedItems.${index}.itemName`)} />
                        </Td>
                        <Td className={styles.colType}>
                          <Select
                            aria-label={`Loss type for row ${index + 1}`}
                            {...register(`damagedItems.${index}.lossType`, {
                              onChange: e => {
                                const lossType = e.target.value as
                                  'damage' | 'short' | 'need_repair';
                                const itemId = watch(`damagedItems.${index}.itemId`);
                                const inv = inventoryItems.find(i => i._id === itemId);
                                if (inv) {
                                  setValue(
                                    `damagedItems.${index}.damageRate`,
                                    lossRateFor(lossType, itemId ?? '', selectedAgreement, inv)
                                  );
                                }
                              },
                            })}
                            disabled={isLoading}
                            title="Damaged = received damaged; Short = missing or less; Need repair = can be fixed"
                          >
                            <option value="damage">Damaged</option>
                            <option value="short">Short</option>
                            <option value="need_repair">Need repair</option>
                          </Select>
                        </Td>
                        <Td align="right" className={styles.colQty}>
                          <PhoneLabel>Qty</PhoneLabel>
                          <Input
                            mono
                            grouped
                            align="right"
                            type="number"
                            inputMode="numeric"
                            aria-label={`Loss quantity for row ${index + 1}`}
                            invalid={!!rowErrors?.quantity}
                            {...register(`damagedItems.${index}.quantity`, { valueAsNumber: true })}
                            disabled={isLoading}
                          />
                        </Td>
                        {seesMoney && (
                          <Td align="right" className={styles.colRate}>
                            <PhoneLabel>Rate</PhoneLabel>
                            <Input
                              money
                              align="right"
                              aria-label={`Rate for row ${index + 1}`}
                              invalid={!!rowErrors?.damageRate}
                              {...register(`damagedItems.${index}.damageRate`, {
                                valueAsNumber: true,
                              })}
                              disabled={isLoading}
                            />
                          </Td>
                        )}
                        <Td className={styles.colNote}>
                          <PhoneLabel>Note</PhoneLabel>
                          <Input
                            type="text"
                            aria-label={`Note for row ${index + 1}`}
                            placeholder="Optional"
                            {...register(`damagedItems.${index}.note`)}
                            disabled={isLoading}
                          />
                        </Td>
                        <Td align="right" className={styles.colAction}>
                          <IconButton
                            label={`Remove loss row ${index + 1}`}
                            icon="close"
                            onClick={() => removeDamaged(index)}
                            disabled={isLoading}
                          />
                        </Td>
                      </Tr>
                    );
                  })}
                </TBody>
              </Table>
            )}
            {lossRowErrors.length > 0 && (
              <Notice tone="danger">
                {lossRowErrors.map(m => (
                  <p key={m}>{m}</p>
                ))}
              </Notice>
            )}
            <div className={styles.addRow}>
              <Button
                size="sm"
                icon="plus"
                onClick={() =>
                  appendDamaged({
                    itemId: '',
                    itemName: '',
                    quantity: 1,
                    damageRate: 0,
                    note: '',
                    lossType: 'damage',
                  })
                }
                disabled={isLoading}
              >
                Add loss item
              </Button>
              {damagedFields.length > 0 && (
                <QuantityTotal label="Loss total" quantity={sumQuantities(watch('damagedItems'))} />
              )}
            </div>
          </Fieldset>
        )}

        {/* Transportation */}
        <Fieldset legend="Transportation" className={styles.section}>
          <Field label="Transporter">
            <Select
              {...register('transporterId')}
              onChange={e => handleTransporterChange(e.target.value)}
              disabled={isLoading}
            >
              <option value="">Select transporter</option>
              {transporters.map(t => (
                <option key={t._id} value={t._id}>
                  {t.name} — {t.details?.vehicleNumber}
                </option>
              ))}
            </Select>
          </Field>

          <div className={styles.pair}>
            <Field label="Transporter name">
              <Input
                type="text"
                {...register('transporterName')}
                disabled={isLoading}
                placeholder="From transporter"
              />
            </Field>
            <Field label="Vehicle number">
              <Input
                mono
                type="text"
                {...register('vehicleNumber')}
                disabled={isLoading}
                placeholder="From transporter"
              />
            </Field>
          </div>

          {seesMoney && (
            <>
              <div className={styles.trio}>
                <Field label="Cartage">
                  <Input
                    money
                    {...register('cartageCharge', { setValueAs: optionalNumber })}
                    disabled={isLoading}
                    placeholder="From agreement"
                  />
                </Field>
                <Field label="Loading">
                  <Input
                    money
                    {...register('loadingCharge', { setValueAs: optionalNumber })}
                    disabled={isLoading}
                    placeholder="From agreement"
                  />
                </Field>
                <Field label="Unloading">
                  <Input
                    money
                    {...register('unloadingCharge', { setValueAs: optionalNumber })}
                    disabled={isLoading}
                    placeholder="From agreement"
                  />
                </Field>
              </div>

              <div className={styles.otherCharge}>
                <Field label="Other charges">
                  <Input
                    money
                    {...register('otherCharge', { setValueAs: optionalNumber })}
                    disabled={isLoading}
                    placeholder="Labour, cleaning…"
                  />
                </Field>
                <Field label="Charge note" error={errors.otherChargeNote?.message}>
                  <Input
                    type="text"
                    maxLength={100}
                    {...register('otherChargeNote')}
                    disabled={isLoading}
                    placeholder="What it is for"
                  />
                </Field>
              </div>
            </>
          )}
        </Fieldset>

        {!formId && (
          <div className={styles.actions}>
            <Button onClick={onCancel} disabled={isLoading}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" loading={isLoading}>
              Create challan
            </Button>
          </div>
        )}
      </form>
      {askFor && selectedParty && (
        <NewSiteAgreement
          key={askFor.code}
          businessId={businessId}
          party={selectedParty}
          site={askFor}
          startDate={challanDate || todayKey()}
          inventoryItems={inventoryItems}
          onClose={() => setAskFor(null)}
          onCreated={siteCode => {
            setMadeFor(siteCode);
            setAskFor(null);
          }}
        />
      )}
    </>
  );
}
