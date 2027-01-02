/**
 * Domain types for BillProMax frontend
 */

// ============ User & Auth ============

export interface User {
  id: string;
  username: string;
  email: string;
  name: string;
  firstName: string;
  lastName: string;
  roles: string[];
  businessIds: string[];
  phone?: string;
  /** Path of the user's photo (`imageUrl` turns it into a URL) */
  photo?: string;
  /** Colour theme saved on the account (`system` follows the device) */
  theme?: 'system' | 'light' | 'dark';
  /** Runs BillProMax itself: sees the assistant feedback page (the backend checks again) */
  platformAdmin?: boolean;
}

export interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
  /** Signed in, but the backend did not return the user (`api/syncUser`) */
  syncFailed?: boolean;
  currentBusinessId: string | null;
}

// ============ Business Member ============

export interface BusinessMember {
  _id: string;
  businessId: string;
  userId: string;
  email: string;
  name?: string;
  role: string;
  joinedAt: string;
  invitedBy?: string;
}

// ============ Invitation ============

export type InvitationStatus = 'pending' | 'accepted' | 'declined' | 'expired' | 'cancelled';

export interface Invitation {
  _id: string;
  businessId: string;
  email: string;
  role: string;
  invitedBy: string;
  inviterName?: string;
  businessName?: string;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
}

/** An open invitation to the signed-in user's email (`GET /invitations/mine`) */
export interface MyInvitation {
  businessName: string;
  inviterName?: string;
  role: string;
  expiresAt: string;
}

export interface CreateInvitationInput {
  email: string;
  role: string;
}

// ============ In-App Notification ============

export type NotificationType = 'invitation' | 'system' | 'info' | 'attendance_request';

export interface AppNotification {
  _id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  data?: Record<string, string>;
  isRead: boolean;
  createdAt: string;
}

// ============ Business ============

export interface BusinessSettings {
  billingCycle: 'monthly' | 'weekly' | 'yearly';
  currency: string;
  defaultTaxRate: number;
  defaultSgstRate?: number;
  defaultCgstRate?: number;
  defaultIgstRate?: number;
  defaultPaymentDueDays: number;
  /** Last day (MM-DD, in the year after the FY) credit notes may be raised; default '11-30' */
  creditNoteDeadline?: string;
  /** SAC printed on new bills; a bill keeps the one it was issued with (default 995457) */
  sacCode?: string;
  /** HSN printed for items without their own (default 730840) */
  defaultHsnCode?: string;
  /** Printed on invoices and credit/debit notes, one per line */
  invoiceTerms?: string;
  /** Printed on delivery and return challans, one per line */
  challanTerms?: string;
  /** Name in the "Authorised Signatory" box of invoices, notes and challans */
  signatoryName?: string;
  /** Title under it; documents print "Authorised Signatory" when empty */
  signatoryTitle?: string;
  /** Expense categories (unset = defaults in utils/categories) */
  expenseCategories?: string[];
  /** Other-income categories (unset = defaults) */
  incomeCategories?: string[];
  /** Default terms and conditions printed on quotations, one per line */
  quotationTerms?: string;
}

export interface Business {
  _id: string;
  name: string;
  ownerUserId: string;
  domain?: string;
  address?: string;
  phone?: string;
  email?: string;
  gst?: string;
  stateCode?: string;
  /** PAN printed on documents; when empty they read it from the GSTIN */
  pan?: string;
  /** Path (or URL) of the logo on PDFs and in the app; `imageUrl` turns it into a URL */
  logo?: string;
  settings: BusinessSettings;
  isActive: boolean;
  /** Set when its owner deleted it */
  deletedAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** A business the user deleted and can still restore (`GET /businesses/deleted`) */
export interface DeletedBusiness {
  _id: string;
  name: string;
  deletedAt: string;
  /** From this moment it cannot be restored */
  eraseAt: string;
}

export interface CreateBusinessInput {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  gst?: string;
  stateCode?: string;
  settings?: Partial<BusinessSettings>;
}

export interface UpdateBusinessInput {
  name?: string;
  address?: string;
  phone?: string;
  email?: string;
  gst?: string;
  stateCode?: string;
  pan?: string;
  settings?: Partial<BusinessSettings>;
}

// ============ Party ============

export interface PartyContact {
  person: string;
  phone: string;
  email?: string;
  address?: string;
  gst?: string;
  stateCode?: string;
}

/**
 * Site represents a physical location for a party
 */
export interface Site {
  code: string;
  address: string;
  stateCode?: string;
}

export interface AgreementRate {
  itemId: string;
  ratePerDay: number;
  openingBalance?: number;
  /** Per-unit charge for a damaged item; absent = the item's inventory damage rate */
  damageRate?: number;
  /** Per-unit charge for a short (unreturned) item; absent = the item's cost price */
  shortRate?: number;
}

export interface AgreementTerms {
  billingCycle: 'monthly' | 'weekly' | 'yearly';
  paymentDueDays: number;
  securityDeposit?: number;
  deliveryCartage?: number;
  returnCartage?: number;
  loadingCharge?: number;
  unloadingCharge?: number;
}

export interface Agreement {
  agreementId: string;
  /** Site code - references a site in party.sites */
  siteCode: string;
  startDate: string;
  endDate?: string;
  status: 'active' | 'expired' | 'terminated';
  terms: AgreementTerms;
  rates: AgreementRate[];
  /** Agreement this one replaced on the same site (rate change) */
  previousAgreementId?: string;
  /** Agreement that replaced this one on the same site (rate change) */
  nextAgreementId?: string;
  /** Quotation this agreement was made from (marked active) */
  quotationId?: string;
  createdAt: string;
}

export interface Party {
  _id: string;
  businessId: string;
  code: string;
  name: string;
  roles: ('client' | 'supplier')[];
  contact: PartyContact;
  /** Site addresses for the party */
  sites: Site[];
  agreements: Agreement[];
  authProviderId?: string;
  isActive: boolean;
  notes?: string;
  /** Opening money balance (INR) carried in from before BillProMax; positive = party owes us.
   * Kept by the server as the sum of openingBalanceSites. */
  openingBalance?: number;
  /** ISO date the opening balance is as of */
  openingBalanceDate?: string;
  /** Opening amounts per site; siteCode null = the default site (party address) */
  openingBalanceSites?: OpeningBalanceRow[];
  createdAt: string;
  updatedAt: string;
}

/** One opening amount and the site it belongs to; siteCode null = default site */
export interface OpeningBalanceRow {
  siteCode: string | null;
  amount: number;
}

/** Money position for one site, or the whole party */
export interface SiteMoney {
  opening: number;
  billed: number;
  received: number;
  /** Money paid out to the party (a refund, or a supplier paid); adds to outstanding */
  paidOut: number;
  /** Bought from the party; lowers outstanding (absent from an older backend) */
  purchases?: number;
  /** Net money moved in from other sites' receipts (negative when this site's money paid other sites); 0 on the total */
  transferred?: number;
  outstanding: number;
}

/** One site's money; siteCode null = the default site (party address) */
export interface SiteOutstanding extends SiteMoney {
  siteCode: string | null;
  address: string;
  isDefault: boolean;
}

export interface PartyOutstandingBySite {
  partyId: string;
  sites: SiteOutstanding[];
  total: SiteMoney;
}

/** One party's ledger-style outstanding: opening + billed - received + paid out - purchases */
export interface PartyOutstanding {
  partyId: string;
  partyName: string;
  partyCode: string;
  openingBalance: number;
  totalBilled: number;
  totalReceived: number;
  totalPaidOut: number;
  totalPurchases?: number;
  /** Below zero: an advance, or owed to the party for purchases */
  outstanding: number;
}

export interface OutstandingSummary {
  totalOutstanding: number;
  parties: PartyOutstanding[];
  currency: string;
}

export interface CreatePartyInput {
  code?: string;
  name: string;
  roles: ('client' | 'supplier')[];
  contact: PartyContact;
  notes?: string;
  openingBalance?: number;
  /** yyyy-mm-dd */
  openingBalanceDate?: string;
  /** Opening amounts per site; the server derives the total from these */
  openingBalanceSites?: OpeningBalanceRow[];
  /** Initial site for the party (required) */
  initialSite: {
    code?: string;
    address: string;
    stateCode?: string;
  };
}

export interface CreateAgreementInput {
  /** Site code - must reference an existing site in the party */
  siteCode: string;
  startDate: string;
  endDate?: string;
  terms: {
    billingCycle: 'monthly' | 'weekly' | 'yearly';
    paymentDueDays: number;
    securityDeposit?: number;
    deliveryCartage?: number;
    returnCartage?: number;
    loadingCharge?: number;
    unloadingCharge?: number;
  };
  rates: AgreementRate[];
  /** "Received now": security deposit received with the agreement (creates its transaction) */
  depositReceived?: {
    amount: number;
    date: string;
    method: Payment['method'];
    accountId?: string;
    reference?: string;
  };
}

export interface UpdateAgreementInput {
  startDate?: string;
  endDate?: string | null;
  status?: 'active' | 'expired' | 'terminated';
  terms?: {
    billingCycle?: 'monthly' | 'weekly' | 'yearly';
    paymentDueDays?: number;
    securityDeposit?: number;
    deliveryCartage?: number;
    returnCartage?: number;
    loadingCharge?: number;
    unloadingCharge?: number;
  };
}

export interface AgreementWithParty {
  agreementId: string;
  /** Site code - references a site in party.sites */
  siteCode: string;
  siteAddress?: string;
  siteStateCode?: string;
  partyId: string;
  partyName: string;
  /** Set when the agreement was created from a quotation */
  quotationId?: string;
  startDate: string;
  endDate?: string;
  status: 'active' | 'expired' | 'terminated';
  terms: AgreementTerms;
  rates: AgreementRate[];
  /** Agreement this one replaced on the same site (rate change) */
  previousAgreementId?: string;
  /** Agreement that replaced this one on the same site (rate change) */
  nextAgreementId?: string;
  createdAt: string;
}

/** POST /agreements/:agreementId/change-rates body; items left out keep their rate */
export interface ChangeAgreementRatesInput {
  /** YYYY-MM-DD: first day of the new rates */
  effectiveDate: string;
  rates: { itemId: string; ratePerDay: number; damageRate?: number; shortRate?: number }[];
}

export interface AgreementRateWithItem {
  itemId: string;
  itemCode: string;
  itemName: string;
  itemCategory: string;
  ratePerDay: number;
  openingBalance: number;
  damageRate?: number;
  shortRate?: number;
}

export interface AddAgreementRateInput {
  itemId: string;
  ratePerDay: number;
  openingBalance?: number;
  damageRate?: number;
  shortRate?: number;
}

export interface UpdateAgreementRateInput {
  ratePerDay?: number;
  openingBalance?: number;
  damageRate?: number;
  shortRate?: number;
}

// ============ Quotations ============

/** Stored status; `expired` is derived (open and past `validUntil`) */
export type QuotationStatus = 'quotation' | 'converted' | 'declined';
export type QuotationDisplayStatus = QuotationStatus | 'expired';

/** One quoted item line (an agreement rate line without an opening balance) */
export interface QuotationRate {
  itemId: string;
  ratePerDay: number;
  damageRate?: number;
  shortRate?: number;
}

/** Mirrors backend `QuotationView` (model fields plus derived ones) */
export interface Quotation {
  _id: string;
  id: string;
  businessId: string;
  /** `QT/<FY>/NNNN` */
  quotationNumber: string;
  revision: number;
  partyId: string;
  siteCode: string;
  quoteDate: string;
  validUntil: string;
  /** Proposed agreement start */
  startDate: string;
  terms: AgreementTerms;
  rates: QuotationRate[];
  /** Terms and conditions printed on the PDF, one per line */
  termsText: string;
  /** Internal, not printed */
  notes?: string;
  status: QuotationStatus;
  declinedAt?: string;
  declineReason?: string;
  convertedAt?: string;
  /** The agreement it became */
  agreementId?: string;
  /** Set when marking active handed over a live site */
  replacedAgreementId?: string;
  createdAt: string;
  updatedAt: string;
  displayStatus: QuotationDisplayStatus;
  partyName: string;
  partyCode: string;
  siteAddress?: string;
  /** The party already has an active agreement on this quote's site */
  siteHasActiveAgreement: boolean;
  /** Numbers of the other open quotes on the same party and site */
  otherOpenQuotesOnSite: string[];
}

/** Create target: exactly one of partyId+siteCode, partyId+newSite, or newParty */
export interface CreateQuotationInput {
  partyId?: string;
  siteCode?: string;
  newSite?: AddSiteInput;
  newParty?: {
    name: string;
    code?: string;
    contact: PartyContact;
    site: AddSiteInput;
  };
  /** ISO date; defaults to today */
  quoteDate?: string;
  /** ISO date; defaults to quote date + 30 days */
  validUntil?: string;
  startDate: string;
  terms: AgreementTerms;
  rates: QuotationRate[];
  termsText?: string;
  notes?: string;
}

/** Any quote field; the party may switch among existing ones but not be created here */
export interface UpdateQuotationInput {
  partyId?: string;
  siteCode?: string;
  newSite?: AddSiteInput;
  quoteDate?: string;
  validUntil?: string;
  startDate?: string;
  terms?: AgreementTerms;
  rates?: QuotationRate[];
  termsText?: string;
  notes?: string;
}

/** POST /quotations/:id/convert body; `startDate` defaults to the quote's start date */
export interface ConvertQuotationInput {
  /** ISO date */
  startDate?: string;
}

/** Marking active returns the quote (now `converted`), or a dry-run report */
export type ConvertQuotationResult = Quotation;

export interface QuotationListArgs {
  businessId: string;
  status?: QuotationDisplayStatus;
  partyId?: string;
  /** Quote number or party name/code */
  q?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

/**
 * Input for adding a site to an existing party
 */
export interface AddSiteInput {
  code?: string;
  address: string;
  stateCode?: string;
}

/**
 * Input for updating an existing site on a party
 */
export interface UpdateSiteInput {
  code?: string;
  address?: string;
  stateCode?: string;
}

// ============ Inventory ============

export interface PurchaseInfo {
  purchaseId?: string;
  supplierPartyId?: string;
  supplierName?: string;
  costPerUnit: number;
  date: string;
  paymentStatus: 'pending' | 'partial' | 'paid';
}

/**
 * A single quantity adjustment record (purchase, scraped, sold, damaged, or short)
 */
export interface QuantityTransaction {
  _id: string;
  type:
    | 'purchase'
    | 'scraped'
    | 'sold'
    | 'damaged'
    | 'short'
    | 'challan_loss_edit'
    | 'challan_item_edit'
    | 'challan_delivery'
    | 'challan_return'
    | 'challan_delivery_reversed'
    | 'challan_return_reversed';
  quantity: number;
  note?: string;
  date: string;
  rentedDelta?: number;
  challanType?: 'delivery' | 'return';
}

/**
 * One row of an item's stock timeline (`GET /inventory/:id/timeline`, backend
 * `InventoryService.StockTimelineRow`)
 */
export interface StockTimelineRow {
  /** Position in the item's quantity history */
  index: number;
  date: string;
  type: QuantityTransaction['type'];
  quantity: number;
  note?: string;
  /** Pieces into (+) or out of (−) the yard */
  yardDelta: number;
  /** Pieces in the yard after this row, as of its date */
  inYard: number;
  challan?: { _id: string; challanNumber: string; type: 'delivery' | 'return' };
  /** The purchase behind a purchase row; `party` is then the supplier */
  purchase?: { _id: string; invoiceNumber?: string };
  party?: { _id: string; name: string };
  siteCode?: string;
}

/**
 * Input for adjusting inventory quantity
 */
export interface AdjustQuantityInput {
  type: 'purchase' | 'scraped' | 'sold';
  quantity: number;
  /** ISO date string — must not be in the future */
  date: string;
  note?: string;
}

export interface Inventory {
  _id: string;
  businessId: string;
  code: string;
  name: string;
  category: string;
  totalQuantity: number;
  /** @deprecated Compute from quantityHistory using computeRentedFromHistory */
  availableQuantity?: number;
  /** @deprecated Compute from quantityHistory using computeRentedFromHistory */
  rentedQuantity?: number;
  unit: string;
  description?: string;
  defaultRatePerDay?: number;
  damageRate?: number;
  costPrice?: number;
  /** HSN code; blank = the business default */
  hsnCode?: string;
  purchaseInfo?: PurchaseInfo;
  quantityHistory?: QuantityTransaction[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateInventoryInput {
  code: string;
  name: string;
  category: string;
  totalQuantity: number;
  unit: string;
  description?: string;
  defaultRatePerDay?: number;
  damageRate?: number;
  costPrice?: number;
  hsnCode?: string;
  purchaseInfo?: {
    supplierPartyId?: string;
    supplierName?: string;
    costPerUnit: number;
    date: string;
    paymentStatus: 'pending' | 'partial' | 'paid';
  };
}

export interface InventoryStats {
  totalItems: number;
  totalQuantity: number;
  availableQuantity: number;
  rentedQuantity: number;
  categories: string[];
}

// ============ Challan ============

export interface ChallanItem {
  itemId: string;
  itemName: string;
  quantity: number;
}

/** PUT /challans/:id: the whole edit form (backend `updateChallanSchema`) */
export interface UpdateChallanInput {
  date?: string;
  /** The full item list after the edit */
  items: Array<{ itemId: string; quantity: number }>;
  /** Return challans only; the full loss list after the edit */
  damagedItems?: DamagedItem[];
  notes?: string;
  transporterName?: string;
  vehicleNumber?: string;
  cartageCharge?: number;
  loadingCharge?: number;
  unloadingCharge?: number;
  /** One extra charge billed with cartage; the note is required when > 0 */
  otherCharge?: number;
  otherChargeNote?: string;
}

export interface DamagedItem {
  itemId: string;
  itemName: string;
  quantity: number;
  damageRate: number;
  note?: string;
  /** `written_off`: pieces given up when the site was closed (set only by the closure) */
  lossType?: 'damage' | 'short' | 'need_repair' | 'written_off';
}

export interface Challan {
  _id: string;
  businessId: string;
  challanNumber: string;
  type: 'delivery' | 'return';
  partyId: string;
  agreementId: string;
  /** Set on the return challan a site closure made; only reopening the site changes it */
  siteClosureId?: string;
  date: string;
  items: ChallanItem[];
  damagedItems?: DamagedItem[];
  status: 'draft' | 'confirmed' | 'cancelled';
  confirmedBy?: string;
  confirmedAt?: string;
  signature?: string;
  notes?: string;
  transporterName?: string;
  vehicleNumber?: string;
  cartageCharge?: number;
  loadingCharge?: number;
  unloadingCharge?: number;
  /** One extra charge billed with cartage; the note is required when > 0 */
  otherCharge?: number;
  otherChargeNote?: string;
  /** Set when this challan is half of a site-to-site transfer (change it through the transfer) */
  transfer?: ChallanTransferLink;
  createdAt: string;
  updatedAt: string;
}

/** Which site pays rent for the transfer day */
export type RentDay = 'receiving' | 'sending' | 'both';
export type TransferSide = 'receiving' | 'sending';

export interface ChallanTransferLink {
  id: string;
  rentDay: RentDay;
  /** Missing only when the other half was never saved */
  otherChallanId?: string;
}

/** A site-to-site transfer: the return from one site and the delivery to the other */
export interface ChallanTransfer {
  id: string;
  rentDay: RentDay;
  chargeTo: TransferSide;
  /** `incomplete`: an earlier confirm or cancel reached only one half */
  status: 'draft' | 'confirmed' | 'cancelled' | 'incomplete';
  from: Challan;
  to: Challan;
}

export interface UpdateTransferInput {
  date: string;
  items: { itemId: string; itemName: string; quantity: number }[];
  rentDay: RentDay;
  chargeTo: TransferSide;
  notes?: string;
  transporterName?: string;
  vehicleNumber?: string;
  cartageCharge?: number;
  loadingCharge?: number;
  unloadingCharge?: number;
}

export interface CreateTransferInput extends UpdateTransferInput {
  from: { partyId: string; agreementId: string };
  to: { partyId: string; agreementId: string };
}

export interface CreateChallanInput {
  type: 'delivery' | 'return';
  partyId: string;
  agreementId: string;
  date: string;
  challanSequence?: number;
  items: {
    itemId: string;
    itemName: string;
    quantity: number;
  }[];
  damagedItems?: {
    itemId: string;
    itemName: string;
    quantity: number;
    damageRate: number;
    note?: string;
    lossType?: 'damage' | 'short' | 'need_repair' | 'written_off';
  }[];
  notes?: string;
  transporterName?: string;
  vehicleNumber?: string;
  cartageCharge?: number;
  loadingCharge?: number;
  unloadingCharge?: number;
  /** One extra charge billed with cartage; the note is required when > 0 */
  otherCharge?: number;
  otherChargeNote?: string;
}

/** Net quantity of an item currently held by a party (delivery minus returns). */
export interface ItemWithParty {
  itemId: string;
  itemName: string;
  quantity: number;
}

// ============ Challan Extraction ============

export interface ExtractedChallanItem {
  /** Catalog name when matched, else the text read off the challan */
  itemName: string;
  itemId: string | null;
  quantity: number;
  /** Text read off the challan, when it differs from `itemName` */
  readAs?: string;
}

export interface ExtractedChallanData {
  type: 'delivery' | 'return';
  challanNumber: string | null;
  date: string | null;
  partyName: string | null;
  partyId: string | null;
  /** Raw GSTIN/PAN read off the challan (exact party key) */
  partyGstin: string | null;
  /** Raw site address read off the challan (agreement key) */
  siteAddress: string | null;
  agreementId: string | null;
  items: ExtractedChallanItem[];
  transporterName: string | null;
  vehicleNumber: string | null;
  cartageAmount: number | null;
  damagedItems: ExtractedChallanItem[];
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];
}

// ============ Bill ============

export interface BillItem {
  itemId: string;
  itemName: string;
  quantity: number;
  ratePerDay: number;
  totalDays: number;
  amount: number;
}

export interface DamageBillItem {
  itemId: string;
  itemName: string;
  quantity: number;
  damageRate: number;
  amount: number;
  note?: string;
  challanNumber?: string;
}

export interface TransportationBreakupItem {
  challanNumber: string;
  challanType: 'delivery' | 'return';
  cartageCharge: number;
  loadingCharge: number;
  unloadingCharge: number;
  /** The challan's other charge (only when > 0), in totalCharge */
  otherCharge?: number;
  otherChargeNote?: string;
  totalCharge: number;
}

export interface Bill {
  _id: string;
  businessId: string;
  billNumber: string;
  partyId: string;
  agreementId: string;
  billingPeriod: {
    start: string;
    end: string;
  };
  /** Bill date (optional for legacy bills; UI/PDF fallback to period end or createdAt) */
  billDate?: string;
  items: BillItem[];
  subtotal: number;
  taxMode?: 'intra' | 'inter';
  taxRate?: number;
  sgstRate?: number;
  cgstRate?: number;
  igstRate?: number;
  sgstAmount?: number;
  cgstAmount?: number;
  igstAmount?: number;
  taxAmount: number;
  discountRate: number;
  discountAmount: number;
  totalAmount: number;
  currency: string;
  /** SAC the bill prints; sent by `GET /bills/:id` */
  sacCode?: string;
  status: 'draft' | 'sent' | 'paid' | 'partial' | 'overdue' | 'cancelled';
  dueDate: string;
  pdfUrl?: string;
  sentAt?: string;
  paidAt?: string;
  amountPaid: number;
  notes?: string;
  transportationCharges?: number;
  damageItems?: DamageBillItem[];
  damageCharges?: number;
  transportationBreakup?: TransportationBreakupItem[];
  /** Hash of the inputs the bill was priced from */
  inputHash?: string;
  /** Pricing rules version the bill was priced with */
  calcVersion?: number;
  /** When the bill left draft */
  issuedAt?: string;
  /** Current data prices differently from this bill (a draft with drift is out of date) */
  drift?: BillDrift | null;
  /** Adjustment owed on a later bill because this issued bill drifted */
  pendingAdjustment?: BillPendingAdjustment | null;
  /** Signed total of the bill's issued credit/debit notes (debits minus credits) */
  notesTotal?: number;
  /** Spans where stock was negative when the bill was generated */
  negativeStock?: NegativeSpan[];
  createdAt: string;
  updatedAt: string;
}

export type BillNoteType = 'credit' | 'debit';
export type BillNoteSource = 'auto' | 'manual';
export type BillNoteStatus = 'draft' | 'issued' | 'cancelled';
export type BillNoteLineKind = 'hire' | 'damage' | 'transport' | 'other';

/** One note line; amounts are in the note's direction (an auto note line may be negative) */
export interface BillNoteLine {
  kind: BillNoteLineKind;
  itemId?: string;
  itemName?: string;
  description: string;
  amount: number;
}

/** Credit/debit note correcting an issued bill. Mirrors backend `BillNote` model. */
export interface BillNote {
  _id: string;
  businessId: string;
  partyId: string;
  agreementId: string;
  siteCode: string;
  billId: string;
  billNumber: string;
  type: BillNoteType;
  source: BillNoteSource;
  status: BillNoteStatus;
  /** A manual credit of the whole bill (its stored amounts): only the reason can be edited */
  fullValue?: boolean;
  /** CN/2026-27/0001 or DN/2026-27/0001; given on issue only */
  noteNumber?: string;
  /** Issue day (calendar day); set on issue */
  noteDate?: string;
  reason: string;
  lines: BillNoteLine[];
  subtotal: number;
  discountAmount: number;
  taxMode: 'intra' | 'inter';
  sgstRate: number;
  cgstRate: number;
  igstRate: number;
  sgstAmount: number;
  cgstAmount: number;
  igstAmount: number;
  taxAmount: number;
  totalAmount: number;
  causes: BillChangeCause[];
  issuedAt?: string;
  createdBy: { userId: string; name: string };
  createdAt: string;
  updatedAt: string;
}

/** Manual line of a new/edited note (amount positive, in the note's direction) */
export type BillNoteLineInput = BillNoteLine;

export interface CreateBillNoteInput {
  billId: string;
  type: BillNoteType;
  reason: string;
  lines?: BillNoteLineInput[];
  /** Credit for the bill's whole effective amount */
  fullValue?: boolean;
}

export interface UpdateBillNoteInput {
  reason?: string;
  lines?: BillNoteLineInput[];
}

/** Server-side filters of the notes list */
export interface BillNoteFilters {
  businessId: string;
  partyId?: string;
  billId?: string;
  status?: BillNoteStatus;
  type?: BillNoteType;
  source?: BillNoteSource;
}

export interface BillNoteListArgs extends BillNoteFilters {
  page: number;
  pageSize: number;
}

/** Money difference between a bill and what current data would price it at */
export interface PriceDelta {
  total: number;
  subtotal: number;
  taxAmount: number;
  items: Array<{ itemId: string; itemName: string; amount: number }>;
  transport: number;
  damage: number;
}

/** A challan or agreement change that caused a bill's drift */
export interface BillChangeCause {
  /** 'system': raised by a migration or check, cleared only by a refresh */
  kind: 'challan' | 'agreement' | 'system';
  id: string;
  label: string;
  reason?: string;
  at: string;
}

export interface BillDrift {
  delta: PriceDelta;
  detectedAt: string;
  causes: BillChangeCause[];
}

export interface BillPendingAdjustment extends BillDrift {
  amount: number;
}

/** A run of days where an item's stock was below zero */
export interface NegativeSpan {
  itemId: string;
  itemName: string;
  from: string;
  to: string;
  /** Lowest running quantity within the span */
  minQty: number;
}

/** Drafts that drifted and issued bills needing an adjustment, after a change */
export interface ImpactReport {
  drafts: Array<{ billId: string; billNumber: string; delta: number }>;
  issued: Array<{ billId: string; billNumber: string; amount: number }>;
}

export interface GateAffectedBill {
  billId: string;
  billNumber: string;
  status: Bill['status'];
  issued: boolean;
}

export interface GateNegativeSpan {
  itemId: string;
  itemName: string;
  from: string;
  minQty: number;
  firstCause?: string;
  /** Set when the change covers two sites (a transfer) */
  siteCode?: string;
  /** 'yard': more goes out than the yard has; otherwise short with the party */
  place?: 'yard';
}

/** What a challan / agreement change would touch (from `?dryRun=true`) */
export interface GateReport {
  affected: GateAffectedBill[];
  negative: GateNegativeSpan[];
  /** An issued bill is touched, or stock goes newly / further below zero */
  requiresReason: boolean;
  /**
   * 'role' when the caller may not change a billed month at all; 'closedYear' when the change is
   * dated in a closed financial year of the site (nobody may make it)
   */
  blocked: 'role' | 'closedYear' | null;
  /** The closed FY (e.g. '2025-26') when `blocked` is 'closedYear' */
  closedYear?: string;
}

/** One site's year-close state for an FY (`GET /year-close?fy=`) */
export interface YearStatusRow {
  partyId: string;
  partyName: string;
  partyCode: string;
  siteCode: string;
  siteAddress: string;
  /** ISO date; null when no agreement is active in the FY */
  lastBillableDay: string | null;
  closed: boolean;
  /** A later FY (e.g. '2026-27') is closed on the site while this one is open: nothing dated in it can change either */
  lockedByLaterYear?: string;
  closingBillId?: string;
  closingBillNumber?: string;
}

/** Latest closed FY of a site; nothing dated on or before `lockedThrough` can change */
export interface SiteClosedThrough {
  fy: string;
  /** ISO date: the site's last billable day in that FY */
  date: string;
  /** ISO date: 31 March of that FY */
  lockedThrough: string;
}

/** Response of a gated mutation sent with `?dryRun=true`: nothing was written */
export interface DryRunResult {
  dryRun: true;
  report: GateReport;
}

/** Optional args on challan / agreement mutations that can touch billed months */
export interface GateArgs {
  /** Why a billed month or negative stock is being changed */
  reason?: string;
  /** The caller saw the negative stock and wants to save anyway */
  confirmNegative?: boolean;
  /** Report what would be touched and write nothing */
  dryRun?: boolean;
}

export interface GenerateBillInput {
  billDate: string;
  partyId: string;
  agreementId: string;
  billingPeriod: {
    start: string;
    end: string;
  };
  billSequence?: number;
  taxMode?: 'intra' | 'inter';
  taxRate?: number;
  sgstRate?: number;
  cgstRate?: number;
  igstRate?: number;
  discountRate?: number;
  notes?: string;
}

export interface BulkGenerateBillInput {
  billDate: string;
  billingPeriod: {
    start: string;
    end: string;
  };
  taxMode?: 'intra' | 'inter';
  sgstRate?: number;
  cgstRate?: number;
  igstRate?: number;
  discountRate?: number;
  notes?: string;
  agreements: Array<{
    partyId: string;
    agreementId: string;
    /** This agreement's own period (Not billed list); its end is the bill date */
    billingPeriod?: { start: string; end: string };
  }>;
}

// ============ Not billed ============

/** Days as YYYY-MM-DD, inclusive */
export interface DayRange {
  from: string;
  to: string;
}

export type NotBilledWhy = 'no-bill' | 'part-billed' | 'failed';

/** A site with days no bill covers in an ended month (backend NotBilledService) */
export interface NotBilledRow {
  partyId: string;
  partyName: string;
  agreementId: string;
  siteCode: string;
  /** First run of days no bill covers */
  uncovered: DayRange;
  /** Runs of uncovered days (> 1: a hole between bills) */
  gaps: number;
  why: NotBilledWhy;
  /** The agreement ended inside the month */
  closed: boolean;
  /** Bill total for `uncovered`, GST included; absent when it could not be priced */
  estimate?: number;
  error?: string;
  /** A cancelled bill starts on `uncovered.from`; it must be deleted to bill again */
  blockedBy?: { billId: string; billNumber: string };
  skipped?: { skipId: string; reason: string; by?: string; at: string };
}

export interface NotBilledList {
  month: string;
  rows: NotBilledRow[];
  /** count and estimate: rows not skipped */
  totals: { count: number; estimate: number; skipped: number };
}

export interface CreateBillSkipInput {
  partyId: string;
  agreementId: string;
  month: string;
  reason: string;
}

export interface BillGenerationResponse {
  batchId: string;
  jobCount: number;
}

// ============ Payment ============

/** What a transaction is (backend `src/billing/transactionKind.ts`) */
export type TransactionKind =
  | 'receipt'
  | 'deposit_received'
  | 'deposit_refunded'
  | 'deposit_adjusted'
  | 'supplier_payment'
  | 'payout'
  | 'expense'
  | 'salary'
  | 'other_income'
  | 'owner_money'
  | 'transfer';

/** A place money sits (backend `models/Account.ts`), with its running balance */
export interface Account {
  _id: string;
  businessId?: string;
  name: string;
  kind: 'cash' | 'bank';
  openingBalance: number;
  /** Transactions dated on or after this day move the balance */
  openingDate: string;
  isActive: boolean;
  /** Where a payment of this kind lands when no account is picked */
  isDefault: boolean;
  /** Present in lists */
  balance?: number;
}

/** POST /accounts body */
export interface CreateAccountInput {
  name: string;
  kind: 'cash' | 'bank';
  openingBalance: number;
  openingDate: string;
}

/** PATCH /accounts/:id body */
export interface UpdateAccountInput {
  name?: string;
  openingBalance?: number;
  openingDate?: string;
  isDefault?: true;
}

export interface Payment {
  _id: string;
  businessId: string;
  type: 'receivable' | 'payable';
  /** Absent on rows saved before kinds existed (see utils/transactionKind kindOfPayment) */
  kind?: TransactionKind;
  /** Money account; absent on a deposit adjustment (no cash moved) */
  accountId?: string;
  /** Absent on entries with no party: expense, other income, owner money, transfer */
  partyId?: string;
  billId?: string;
  purchaseId?: string;
  /** Expense / other income: from the business's category list */
  category?: string;
  /** Expense / other income: who was paid or paid us */
  payee?: string;
  /** Transfer: the account the money went to */
  toAccountId?: string;
  /** Party site; null = the default site (party address) */
  siteCode?: string | null;
  amount: number;
  currency: string;
  method: 'cash' | 'bank_transfer' | 'upi' | 'cheque' | 'other';
  reference?: string;
  date: string;
  status: 'pending' | 'completed' | 'failed' | 'cancelled';
  notes?: string;
  /** Set when the payment was made by adjusting a security deposit (edit it from the deposit) */
  depositId?: string;
  /** Receipts: what it paid (opening balances and bills); see backend payment-allocation.md */
  allocations?: PaymentAllocation[];
  /** Receipts: 'manual' once the user set (part of) the split */
  allocationMode?: 'auto' | 'manual';
  /** Receipts: the part no due took (the party's advance) */
  unapplied?: number;
  /** Salary: the employee paid */
  employeeId?: string;
  /** Salary: the attendance month it pays, YYYY-MM */
  salaryMonth?: string;
  /** Salary: paid ahead of what was earned (carries to the next month) */
  salaryAdvance?: boolean;
  createdAt: string;
  updatedAt: string;
}

/** Where an employee's month stands (backend services/SalaryService.ts) */
export type SalaryStatus = 'none' | 'due' | 'part_paid' | 'paid';

/** One employee month: earned from attendance, less what an earlier overpayment carried in */
export interface SalaryMonth {
  /** YYYY-MM */
  month: string;
  earned: number;
  carriedIn: number;
  paid: number;
  due: number;
  carriedOut: number;
  status: SalaryStatus;
  payments: Payment[];
}

export interface PaySalaryInput {
  /** YYYY-MM */
  month: string;
  amount: number;
  date: string;
  method: Payment['method'];
  accountId: string;
  advance?: boolean;
  reference?: string;
  notes?: string;
}

export type UpdateSalaryPaymentInput = Partial<
  Pick<PaySalaryInput, 'amount' | 'date' | 'method' | 'accountId' | 'reference' | 'notes'>
>;

/** One part of a receipt: a bill, or the opening balance of a site (null = the default site) */
export interface PaymentAllocation {
  billId?: string;
  /** Present on a single payment (not in lists) */
  billNumber?: string;
  openingSite?: string | null;
  siteCode?: string | null;
  amount: number;
  source: 'auto' | 'manual';
}

/** A hand-set part of a receipt as sent to the API */
export interface PaymentAllocationInput {
  billId?: string;
  openingSite?: string | null;
  amount: number;
}

/** Body of POST /payments/allocation-preview */
export interface AllocationPreviewInput {
  partyId: string;
  amount: number;
  siteCode?: string | null;
  date: string;
  excludePaymentId?: string;
  allocations?: PaymentAllocationInput[];
}

/** One line of a preview: where part of the money would go */
export interface AllocationPreviewRow {
  kind: 'bill' | 'opening';
  billId?: string;
  billNumber?: string;
  openingSite?: string | null;
  siteCode: string | null;
  dueDate: string;
  amount: number;
  /** Pays everything left on that due */
  full: boolean;
  source: 'auto' | 'manual';
}

export interface AllocationPreview {
  rows: AllocationPreviewRow[];
  unapplied: number;
}

/** One of a party's dues (GET /payments/open-dues), in payment order */
export interface OpenDue {
  kind: 'bill' | 'opening';
  billId?: string;
  billNumber?: string;
  openingSite?: string | null;
  siteCode: string | null;
  dueDate: string;
  amount: number;
  left: number;
}

// ---------------------------------------------------------------------------
// Security deposits (backend models/Deposit.ts, services/DepositService.ts)
// ---------------------------------------------------------------------------

export type DepositKind = 'received' | 'refunded' | 'adjusted';

/** Why the money is held: a security deposit, or an advance kept apart from billing */
export type DepositPurpose = 'security' | 'advance';

/** One deposit entry; siteCode null = the default site (party address) */
export interface Deposit {
  _id: string;
  businessId: string;
  partyId: string;
  siteCode: string | null;
  kind: DepositKind;
  /** Absent on entries saved before advances existed (= security) */
  purpose?: DepositPurpose;
  amount: number;
  date: string;
  /** received/refunded only */
  method?: Payment['method'];
  reference?: string;
  notes?: string;
  /** The entry's transaction (adjusted: the payment against dues; received/refunded: the cash
   * transaction). Absent on old entries not yet backfilled */
  paymentId?: string;
  /** Account of the entry's transaction (GET only; null when it has none) */
  accountId?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** One site's position for one purpose (advances: agreed and short are 0) */
export interface DepositSiteSummary {
  siteCode: string | null;
  purpose: DepositPurpose;
  agreed: number;
  received: number;
  refunded: number;
  adjusted: number;
  held: number;
  short: number;
  /** The site was closed; a balance still held is owed to the client */
  closed?: boolean;
}

export interface DepositSummary {
  sites: DepositSiteSummary[];
  /** Security deposits held */
  totalHeld: number;
  /** Advances held */
  advanceHeld: number;
}

/** GET /parties/:partyId/deposits */
export interface PartyDeposits {
  entries: Deposit[];
  summary: DepositSummary;
}

export interface RecordDepositInput {
  kind: 'received' | 'refunded';
  /** Default security */
  purpose?: DepositPurpose;
  siteCode?: string | null;
  amount: number;
  date: string;
  method: Payment['method'];
  reference?: string;
  notes?: string;
  /** Money account; none = the default account for the method */
  accountId?: string;
}

export interface AdjustDepositInput {
  /** Default security */
  purpose?: DepositPurpose;
  siteCode?: string | null;
  amount: number;
  date: string;
  notes?: string;
}

/** Site and kind never change; method/reference/account are ignored on adjusted entries */
export type UpdateDepositInput = Partial<
  Pick<Deposit, 'amount' | 'date' | 'method' | 'reference' | 'notes'>
> & { accountId?: string };

/** PATCH /payments/:id (backend `updatePaymentSchema`): party, bill and type stay */
export interface UpdatePaymentInput {
  /** Move to another money account */
  accountId?: string;
  amount?: number;
  method?: Payment['method'];
  reference?: string;
  date?: string;
  notes?: string;
  /** Party site; null = the default site. Automatic money pays this site's dues first */
  siteCode?: string | null;
  /** Receipts: set the split by hand */
  allocations?: PaymentAllocationInput[];
  /** Receipts: back to automatic */
  allocationMode?: 'auto';
}

export interface CreatePaymentInput {
  /** Money account; omitted = the default account for the method */
  accountId?: string;
  type: 'receivable' | 'payable';
  partyId: string;
  billId?: string;
  purchaseId?: string;
  /** Party site; null = the default site. A payment from a bill takes the bill's site */
  siteCode?: string | null;
  amount: number;
  method: 'cash' | 'bank_transfer' | 'upi' | 'cheque' | 'other';
  reference?: string;
  date: string;
  notes?: string;
  /** Paying a draft bill issues it: confirms its negative stock was seen */
  acknowledgeNegative?: boolean;
  /** Receipts: the split set by hand (otherwise the oldest dues are paid automatically) */
  allocations?: PaymentAllocationInput[];
}

export interface PaymentStats {
  totalReceivable: number;
  totalPayable: number;
  pendingReceivable: number;
  pendingPayable: number;
}

// ============ GSTIN Lookup ============

/**
 * GSTIN details returned from the lookup API.
 * Used to auto-fill party and business forms.
 */
export interface GstinDetails {
  /** The GSTIN number */
  gstin: string;
  /** Legal name of the business */
  legalName: string;
  /** Trade name of the business */
  tradeName: string;
  /** Formatted principal address */
  address: string;
  /** Registration status (Active, Cancelled, Suspended, etc.) */
  status: string;
  /** Constitution of business (Proprietorship, Partnership, Pvt Ltd, etc.) */
  businessType: string;
  /** Type of GST registration (Regular, Composition, etc.) */
  registrationType: string;
  /** Date of GST registration */
  registrationDate: string;
  /** State jurisdiction */
  stateJurisdiction: string;
  /** Central jurisdiction */
  centralJurisdiction: string;
  /** Nature of business activities */
  businessActivities: string[];
  /** Whether the GSTIN is valid and active */
  isActive: boolean;
}

// ============ API Response ============

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message: string;
  timestamp: string;
  requestId?: string;
}

/** One server-side page of a list, as the list pages consume it. */
export interface PagedList<T> {
  rows: T[];
  page: number;
  pageSize: number;
  total: number;
}

/** POST /bills/bulk-refresh: what happened to each bill */
export interface BulkRefreshResult {
  refreshed: Array<{ billId: string; billNumber: string; totalAmount: number }>;
  skipped: Array<{
    billId: string;
    billNumber: string;
    reason: 'issued' | 'up-to-date' | 'not-found';
  }>;
  failed: Array<{ billId: string; billNumber: string; code: string; message: string }>;
}

/** Bills list status filter value for drafts with drift (sent to the API as `outOfDate=true`) */
export const OUT_OF_DATE_FILTER = 'out-of-date';

/** Arguments of a server-paged list query (challans/bills). Empty filters are not sent. */
export interface ListPageArgs {
  businessId: string;
  page: number;
  pageSize: number;
  search?: string;
  status?: string;
  /** A field the list's route sorts by; without it the list keeps its own order */
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export type ChallanPageArgs = ListPageArgs & { type?: string };

/** A page of purchases; `totalCost` covers every match, not only the page */
export type PurchasePageArgs = Omit<ListPageArgs, 'status'> & {
  supplierPartyId?: string;
  /** Bill dates (YYYY-MM-DD), both inclusive */
  from?: string;
  to?: string;
};

export interface PurchaseItem {
  itemId: string;
  itemName: string;
  quantity: number;
  /** Before GST */
  costPerUnit: number;
  totalCost: number;
}

/** A supplier's bill: adds stock, what the business owes the supplier, and an expense */
export interface Purchase {
  _id: string;
  businessId: string;
  supplierPartyId: string;
  supplierName: string;
  date: string;
  fy: string;
  items: PurchaseItem[];
  otherCharges: number;
  gstRate: number;
  taxMode: 'intra' | 'inter';
  cgst: number;
  sgst: number;
  igst: number;
  roundOff: number;
  totalCost: number;
  /** False = the pieces were already in the stock count */
  addToStock: boolean;
  invoiceNumber?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePurchaseInput {
  supplierPartyId: string;
  date: string;
  invoiceNumber?: string;
  items: Array<Pick<PurchaseItem, 'itemId' | 'quantity' | 'costPerUnit'>>;
  otherCharges?: number;
  gstRate?: number;
  taxMode?: 'intra' | 'inter';
  roundOff?: number;
  addToStock?: boolean;
  notes?: string;
  /** Also saves a payment to the supplier on the bill date */
  paidNow?: { amount: number; method: Payment['method']; reference?: string };
}

export type UpdatePurchaseInput = Partial<Omit<CreatePurchaseInput, 'paidNow'>>;

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
  message: string;
  timestamp: string;
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  timestamp: string;
  requestId?: string;
}

// ============ Employee ============

export type EmployeeType = 'transporter' | 'general' | 'worker' | 'operator' | 'supervisor';

export type SalaryType = 'monthly' | 'daily';

export interface TransporterDetails {
  vehicleNumber: string;
}

export interface EmergencyContact {
  name: string;
  phone: string;
}

/** A transporter as the challan form sees it (`GET /employees/transporters`) */
export interface TransporterOption {
  _id: string;
  name: string;
  details: { vehicleNumber: string };
}

export interface Employee {
  _id: string;
  businessId: string;
  name: string;
  phone?: string;
  type: EmployeeType;
  details?: TransporterDetails;
  designation?: string;
  address?: string;
  joiningDate?: string;
  salaryType?: SalaryType;
  monthlySalary?: number;
  dailyRate?: number;
  /** Deprecated: built-in Standard's ₹/hour when no pay policy is set */
  overtimeRatePerHour?: number;
  /** Pay policy; missing = built-in Standard */
  payPolicyId?: string;
  overrides?: PayOverrides;
  emergencyContact?: EmergencyContact;
  notes?: string;
  isActive: boolean;
  /** Login (member userId) of this employee: their own attendance and requests */
  memberUserId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateEmployeeInput {
  name: string;
  phone?: string;
  type: EmployeeType;
  details?: TransporterDetails;
  designation?: string;
  address?: string;
  joiningDate?: string;
  salaryType?: SalaryType;
  monthlySalary?: number;
  dailyRate?: number;
  overtimeRatePerHour?: number;
  /** Omitted = the business default policy */
  payPolicyId?: string | null;
  overrides?: PayOverridesInput;
  emergencyContact?: EmergencyContact;
  notes?: string;
  /** Login of a member of this business */
  memberUserId?: string;
}

export interface UpdateEmployeeInput {
  name?: string;
  phone?: string;
  details?: Partial<TransporterDetails>;
  designation?: string;
  address?: string;
  joiningDate?: string;
  salaryType?: SalaryType;
  monthlySalary?: number;
  dailyRate?: number;
  overtimeRatePerHour?: number;
  /** null = back to built-in Standard */
  payPolicyId?: string | null;
  overrides?: PayOverridesInput;
  emergencyContact?: Partial<EmergencyContact>;
  notes?: string;
  /** null unlinks the login */
  memberUserId?: string | null;
}

// ============ Pay policies & holidays ============

export type PayType = 'monthly' | 'daily';
export type OvertimeKind =
  'none' | 'hour_amount' | 'hour_multiplier' | 'shift_amount' | 'shift_multiplier';
export type OffDayKind = 'day_amount' | 'day_multiplier';

export interface PaidLeaveRule {
  per: 'month' | 'year';
  days: number;
  carryForward: boolean;
  carryCap: number;
}

/** The pay rules a policy carries */
export interface PolicyRules {
  payType: PayType;
  shiftHours: number;
  /** Weekdays off, 0 = Sunday … 6 = Saturday */
  weeklyOffs: number[];
  overtime: { kind: OvertimeKind; value: number };
  offDayWork: { kind: OffDayKind; value: number };
  paidLeave: PaidLeaveRule;
}

export interface PayPolicy extends PolicyRules {
  _id: string;
  businessId: string;
  name: string;
  isDefault: boolean;
  isArchived: boolean;
  /** Employees on this policy (list endpoint only) */
  employeeCount?: number;
  createdAt: string;
  updatedAt: string;
}

export type CreatePayPolicyInput = Partial<PolicyRules> & { name: string; payType: PayType };
export type UpdatePayPolicyInput = Partial<PolicyRules> & { name?: string };

/** Per-employee numbers replacing the policy's (never its kinds) */
export interface PayOverrides {
  overtimeValue?: number;
  offDayValue?: number;
  paidLeaveDays?: number;
}

/** null clears an override */
export interface PayOverridesInput {
  overtimeValue?: number | null;
  offDayValue?: number | null;
  paidLeaveDays?: number | null;
}

export interface Holiday {
  _id: string;
  businessId: string;
  /** IST day, YYYY-MM-DD */
  date: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface LeaveBalance {
  allowance: number;
  used: number;
  left: number;
}

// ============ Attendance ============

export type AttendanceStatus = 'present' | 'absent' | 'half-day' | 'leave';

export interface Attendance {
  _id: string;
  businessId: string;
  employeeId: string;
  date: string;
  status: AttendanceStatus;
  overtimeHours?: number;
  notes?: string;
  /** How the day got marked: by hand, or by an approved request */
  source?: 'manual' | 'request';
  requestId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarkAttendanceInput {
  date: string;
  status: AttendanceStatus;
  overtimeHours?: number;
  notes?: string;
}

export interface AttendanceSummary {
  present: number;
  absent: number;
  halfDay: number;
  leave: number;
  totalDays: number;
  workingDays: number;
  effectiveDays: number;
  overtimeHours: number;
  /** Off days worked (weekly offs and holidays), half days as 0.5 */
  sundaysWorked: number;
  offDaysWorked?: number;
  paidLeaveDays?: number;
  unpaidLeaveDays?: number;
  holidays?: number;
}

export interface SalaryBreakdown {
  month: number;
  year: number;
  workingDays: number;
  effectiveDays: number;
  overtimeHours: number;
  sundaysWorked: number;
  salaryType: 'monthly' | 'daily' | null;
  monthlySalary: number;
  dailyRate: number;
  /** Effective ₹/hour (0 for per-shift overtime) */
  overtimeRatePerHour: number;
  /** Pay for days worked and paid leave (off days worked are in offDayPay) */
  baseSalary: number;
  overtimePay: number;
  totalPay: number;
  policyName?: string;
  shiftHours?: number;
  workedDays?: number;
  offDaysWorked?: number;
  offDayPay?: number;
  paidLeaveDays?: number;
  unpaidLeaveDays?: number;
  absentDays?: number;
  holidays?: number;
  dayWage?: number;
  hourlyWage?: number;
  overtimeKind?: OvertimeKind;
  overtimeValue?: number;
  offDayKind?: OffDayKind;
  offDayValue?: number;
  leaveBalance?: LeaveBalance;
}

// ============ Team attendance (marking screens) ============

/** One employee on the team-day screen; `status` null = unmarked */
export interface TeamDayRow {
  employeeId: string;
  name: string;
  policyName: string;
  shiftHours: number;
  isOffDay: boolean;
  status: AttendanceStatus | null;
  overtimeHours: number;
  notes: string;
  /** Newest pending request covering this day */
  pendingRequestId?: string;
}

export interface TeamDayCounts {
  present: number;
  absent: number;
  halfDay: number;
  leave: number;
  overtimeHours: number;
}

/** GET /attendance/day */
export interface TeamDay {
  date: string;
  holiday: string | null;
  rows: TeamDayRow[];
  counts: TeamDayCounts;
}

export interface DayMarkCount {
  date: string;
  absent: number;
  halfDay: number;
  leave: number;
  overtimeHours: number;
}

/** GET /attendance/marks */
export interface AttendanceMarks {
  from: string;
  to: string;
  days: DayMarkCount[];
  holidays: { date: string; name: string }[];
  weeklyOffs: number[];
}

/** One mark to save; `status` null removes it; absent OT / notes keep what is stored */
export interface BulkAttendanceEntry {
  employeeId: string;
  date: string;
  status: AttendanceStatus | null;
  overtimeHours?: number;
  notes?: string;
}

export interface BulkAttendanceResult {
  saved: number;
  deleted: number;
}

/** A day of the employee month calendar */
export interface MonthDay {
  date: string;
  status: AttendanceStatus | null;
  isOffDay: boolean;
  holiday: string | null;
  isFuture: boolean;
  overtimeHours: number;
  notes: string;
  /** Only on leave on a working day up to today */
  paidLeave?: boolean;
  /** Newest pending request covering this day */
  pendingRequestId?: string;
}

/** GET /employees/:id/attendance/month */
export interface EmployeeMonthView {
  month: number;
  year: number;
  days: MonthDay[];
  breakdown: SalaryBreakdown;
}

// ============ Attendance requests ============

export type RequestState = 'pending' | 'approved' | 'rejected' | 'cancelled';

/** A member's request to correct past attendance or for leave ahead (backend AttendanceRequest) */
export interface AttendanceRequest {
  _id: string;
  businessId: string;
  employeeId: string;
  requestedBy: string;
  requesterName?: string;
  requesterRole: string;
  /** IST day keys, inclusive */
  from: string;
  to: string;
  status: AttendanceStatus;
  overtimeHours?: number;
  reason: string;
  state: RequestState;
  decidedBy?: string;
  decidedByName?: string;
  decidedAt?: string;
  decisionNote?: string;
  createdAt: string;
  updatedAt: string;
}

/** GET /attendance-requests: what the caller may do with each */
export interface AttendanceRequestView extends AttendanceRequest {
  employeeName: string;
  canDecide: boolean;
  canCancel: boolean;
}

export interface CreateAttendanceRequestInput {
  from: string;
  to: string;
  status: AttendanceStatus;
  overtimeHours?: number;
  reason: string;
}

/** GET /my-attendance?month=YYYY-MM */
export interface MyAttendance {
  employee: { _id: string; name: string };
  view: EmployeeMonthView;
  requests: AttendanceRequestView[];
}

/** GET /members/me */
export interface MyMembership {
  role: string;
  userId: string;
  employeeId: string | null;
}

// ============ ShareLink ============

export type ShareLinkStatus = 'active' | 'revoked';

export interface ShareLink {
  _id: string;
  businessId: string;
  partyId: string;
  token: string;
  siteCode?: string;
  label?: string;
  expiresAt?: string;
  status: ShareLinkStatus;
  createdBy: string;
  lastAccessedAt?: string;
  accessCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateShareLinkInput {
  siteCode?: string;
  expiresAt?: string;
  label?: string;
}

export interface UpdateShareLinkInput {
  expiresAt?: string | null;
  label?: string;
}

export interface PortalInfo {
  partyName: string;
  partyCode: string;
  businessName: string;
  siteCode: string | null;
  siteName: string | null;
}

export interface PortalSummary {
  totalOutstanding: number;
  /** Party opening balance (0 on site-scoped links) */
  openingBalance: number;
  totalBilled: number;
  totalPaid: number;
  /** Money the business paid out to the party */
  totalPaidOut: number;
  /** Bought from the party (0 on site-scoped links) */
  totalPurchases?: number;
  totalItemsInUse: number;
  itemsBreakdown: PortalRunningItem[];
  billCount: number;
  overdueBills: number;
  /** Security deposit held (link's site or whole party); not part of outstanding */
  depositHeld?: number;
  /** Advances held (link's site or whole party); not part of outstanding */
  advanceHeld?: number;
}

export interface PortalChallan {
  _id: string;
  challanNumber: string;
  type: 'delivery' | 'return';
  date: string;
  agreementId: string;
  items: { itemName: string; quantity: number }[];
  status: string;
}

export interface PortalBill {
  _id: string;
  billNumber: string;
  billingPeriod: { start: string; end: string };
  billDate?: string;
  totalAmount: number;
  /** Signed total of the bill's issued credit/debit notes */
  notesTotal: number;
  /** totalAmount + notesTotal */
  effectiveAmount: number;
  amountPaid: number;
  status: string;
  dueDate: string;
}

/** Issued credit/debit note as shown on the client portal */
export interface PortalNote {
  _id: string;
  noteNumber?: string;
  type: BillNoteType;
  noteDate?: string;
  billNumber: string;
  totalAmount: number;
  reason: string;
}

export interface PortalRunningItem {
  itemName: string;
  quantity: number;
}

// ============ Inventory Preset ============

export interface PresetItem {
  code: string;
  name: string;
  category: string;
  unit: string;
  description?: string;
  defaultRatePerDay?: number;
  damageRate?: number;
  costPrice?: number;
  hsnCode?: string;
}

export interface InventoryPreset {
  _id: string;
  name: string;
  description?: string;
  tags: string[];
  items: PresetItem[];
  isSystem: boolean;
  /** Every business can see and import it; otherwise only the one that made it */
  isPublic: boolean;
  /** Made by this business */
  isOwn: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PresetSummary {
  _id: string;
  name: string;
  description?: string;
  tags: string[];
  itemCount: number;
  isSystem: boolean;
  /** Every business can see and import it; otherwise only the one that made it */
  isPublic: boolean;
  /** Made by this business */
  isOwn: boolean;
}

/** A ready list of items for a new business (`GET /presets/starter`) */
export interface StarterGroup {
  id: string;
  name: string;
  description: string;
  itemCount: number;
  items: { code: string; name: string; category: string; unit: string }[];
}

/** Ready lists to add, or another of the user's businesses to copy the items of */
export type StarterItemsInput = { groups: string[] } | { fromBusinessId: string };

// ============ Import from a file ============

export type ImportKind = 'parties' | 'items';
export type ImportField =
  | 'name'
  | 'person'
  | 'phone'
  | 'email'
  | 'gst'
  | 'address'
  | 'site'
  | 'balance'
  | 'debit'
  | 'credit'
  | 'size'
  | 'code'
  | 'category'
  | 'unit'
  | 'quantity'
  | 'rate'
  | 'damageRate'
  | 'costPrice'
  | 'hsn';
export type RatePer = 'day' | 'month';

/** A file as text cells, with a guess of which column is which */
export interface ImportTable {
  fileName: string;
  sheet?: string;
  /** Sheets with something in them; none for a CSV */
  sheets: string[];
  columns: { header: string; samples: string[] }[];
  rows: string[][];
  /** Field → index of its column */
  match: Partial<Record<ImportField, number>>;
  ratePer: RatePer;
  /** Copied from a PDF or photo by AI: numbers may be misread */
  readByAi: boolean;
}

/** One row as text, by field */
export type ImportRow = Partial<Record<ImportField, string>>;

export interface ImportRowsInput {
  rows: ImportRow[];
  ratePer?: RatePer;
}

export interface CheckedRow {
  /** Index in the rows sent */
  row: number;
  /** `join`: one more site or amount of the party in an earlier row */
  action: 'add' | 'join' | 'skip';
  label: string;
  /** `error`: the row is left out. `note`: added, with something to know */
  problems: { field?: ImportField; level: 'error' | 'note'; text: string }[];
}

export interface ImportCheck {
  rows: CheckedRow[];
  totals: {
    records: number;
    sites?: number;
    owed?: number;
    advance?: number;
    quantity?: number;
  };
}

export interface AddImportInput extends ImportRowsInput {
  /** One per tap on Add: sent twice, it adds once */
  requestId: string;
  fileName: string;
  /** yyyy-mm-dd: the day the balances are from */
  balanceDate?: string;
}

export interface ImportResult {
  importId: string;
  added: number;
  skipped: number;
}

export interface ImportSummary extends ImportResult {
  fileName: string;
  createdAt: string;
  byName?: string;
  undone: boolean;
}

export interface ImportUndone {
  removed: number;
  /** Used since, so they stayed */
  kept: { id: string; name: string }[];
}

// ============ First steps ============

export type SetupStepId =
  | 'details'
  | 'items'
  | 'parties'
  | 'siteStock'
  | 'challan'
  | 'bill'
  | 'delivery'
  | 'return'
  | 'payment';

/** First steps of the signed-in person in a business; no steps for some roles */
export interface Setup {
  steps: { id: SetupStepId; done: boolean }[];
  hidden: boolean;
  /** The setup with the assistant is not finished (owner, manager) */
  talkOpen?: true;
  /** Joined by invitation and has not seen the welcome yet */
  welcome?: { role: BusinessMember['role']; invitedBy?: string };
}

export interface UpdateSetupInput {
  hidden?: boolean;
  welcomed?: true;
  siteStockDone?: boolean;
  /** Finished, or going on alone: the papers brought in are deleted */
  talkDone?: true;
}

// ============ Setup with the assistant (backend docs/features/import.md) ============

export type SetupFileKind = 'items' | 'parties' | 'challan' | 'agreement';

/** One paper a new business brought in */
export interface SetupFile {
  id: string;
  name: string;
  size: number;
  status: 'waiting' | 'reading' | 'read' | 'failed';
  /** How many rows, challans or agreements were read */
  found: Partial<Record<SetupFileKind, number>>;
  /** Why it failed, or that nothing was found in it */
  error?: string;
}

/** A question about one cell of a list */
export interface SetupAsk {
  field: ImportField;
  text: string;
  /** The value to take on a yes */
  use?: string;
  /** It looks like this other row: on a yes the two become one */
  same?: string;
}

/** What all files say together, doubles joined */
export interface SetupList {
  rows: { row: ImportRow; from: string[]; asks: SetupAsk[] }[];
  joined: number;
  /** Lists whose own total does not fit their rows */
  warnings: string[];
}

export interface SetupChallanItem {
  name: string;
  quantity: number;
  unsure?: boolean;
  couldBe?: number;
}

/** A challan as read from its page */
export interface SetupChallan {
  key: string;
  fileId: string;
  fileName: string;
  type: 'delivery' | 'return';
  number: string | null;
  date: string | null;
  partyName: string | null;
  partyGstin: string | null;
  siteAddress: string | null;
  items: SetupChallanItem[];
  damaged: SetupChallanItem[];
  transporterName: string | null;
  vehicleNumber: string | null;
  cartage: number | null;
  warnings: string[];
}

/** A name on the challans: `id` when there is no doubt, else the records it may be */
export interface SetupName {
  written: string;
  id?: string;
  ask: { id: string; name: string }[];
  gst?: string;
  siteAddress?: string;
}

export interface SetupChallans {
  challans: SetupChallan[];
  items: SetupName[];
  parties: SetupName[];
  /** Every item and party of the business, to pick from */
  records: Record<ImportKind, { id: string; name: string }[]>;
}

export interface SetupStockLine {
  itemId: string;
  quantity: number;
}

export interface SetupStockChallan {
  key: string;
  type: 'delivery' | 'return';
  number?: string;
  date: string;
  partyId: string;
  siteAddress?: string;
  items: SetupStockLine[];
  damaged: SetupStockLine[];
  vehicleNumber?: string;
  transporterName?: string;
  cartage?: number;
}

export interface SetupAgreement {
  key: string;
  partyId: string;
  partyName: string;
  site: { code?: string; address: string; rename?: boolean };
  fromPaper: boolean;
  lines: {
    itemId: string;
    name: string;
    ratePerDay: number;
    source: 'paper' | 'inventory' | 'none';
  }[];
  challans: string[];
}

export interface SetupAgreementDraft {
  startDate: string;
  agreements: SetupAgreement[];
  notes: string[];
}

export interface SaveSetupStockInput {
  requestId: string;
  challans: SetupStockChallan[];
  agreements: (Pick<SetupAgreement, 'key' | 'partyId' | 'site' | 'challans'> & {
    startDate: string;
    lines: { itemId: string; ratePerDay: number }[];
  })[];
  rents: { itemId: string; ratePerDay: number }[];
}

export interface SetupStockProgress {
  status: 'saving' | 'done';
  total: number;
  done: number;
  agreements: number;
  challans: number;
  problems: { key: string; text: string }[];
}

export type SetupSayStep = 'business' | 'files' | 'items' | 'parties' | 'challans' | 'agreements';

export interface SetupSayInput {
  step: SetupSayStep;
  text: string;
  rows: string[][];
  parties?: string[];
}

export type SetupEdit =
  | { do: 'set'; rows: number[]; field: string; value: string }
  | { do: 'add'; values: Record<string, string> }
  | { do: 'remove'; rows: number[] };

export interface SetupSaid {
  reply: string;
  edits: SetupEdit[];
}

export interface ImportPresetResult {
  imported: number;
  skipped: number;
  total: number;
  importedItems: Array<{ code: string; name: string }>;
  skippedItems: Array<{ code: string; name: string; reason: string }>;
}

export interface CreatePresetInput {
  name: string;
  description?: string;
  tags?: string[];
  /** Default: private */
  isPublic?: boolean;
  items: Array<{
    code: string;
    name: string;
    category: string;
    unit: string;
    description?: string;
    defaultRatePerDay?: number;
    damageRate?: number;
    costPrice?: number;
  }>;
}

// ============ Statement Preview ============

export interface StatementBusiness {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  gst?: string;
}

export interface StatementParty {
  name: string;
  code: string;
  address?: string;
  phone?: string;
  gst?: string;
}

export interface StatementPeriod {
  from: string;
  to: string;
}

export interface LedgerEntry {
  date: string;
  description: string;
  reference: string;
  debit: number;
  credit: number;
  balance: number;
  billId?: string;
  purchaseId?: string;
  /** `transfer`: on a site statement, money moved to or from another site's dues */
  kind?: 'opening' | 'bill' | 'note' | 'payment' | 'payout' | 'purchase' | 'transfer';
}

export interface LedgerStatementData {
  type: 'ledger';
  business: StatementBusiness;
  party: StatementParty;
  period: StatementPeriod;
  openingBalance: number;
  entries: LedgerEntry[];
  totalDebits: number;
  totalCredits: number;
  closingBalance: number;
  /** Security deposit held for the scope; never part of the balance */
  depositHeld?: number;
  /** Advances held for the scope; never part of the balance */
  advanceHeld?: number;
  currency: string;
}

export interface BillStatementRow {
  billId: string;
  billNumber: string;
  billDate: string;
  periodStart?: string;
  periodEnd?: string;
  siteCode: string;
  rentCharges: number;
  transportationCharges: number;
  damageCharges: number;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  /** Signed total of the bill's issued notes (debits minus credits) */
  notesTotal: number;
}

export interface BillStatementTotals {
  rentCharges: number;
  transportationCharges: number;
  damageCharges: number;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  notesTotal: number;
  billCount: number;
}

export interface BillStatementData {
  type: 'bills';
  business: StatementBusiness;
  party: StatementParty;
  period: StatementPeriod;
  siteCode?: string;
  bills: BillStatementRow[];
  totals: BillStatementTotals;
  currency: string;
}

/** One row of an item statement. 'opening' = agreement opening stock (no challan). */
export interface ItemEvent {
  date: string;
  /** 'Opening stock' for an opening row */
  challanNumber: string;
  /** Empty for an opening row */
  challanId: string;
  type: 'opening' | 'delivery' | 'return';
  quantity: number;
  runningQty: number;
}

export interface ItemDamages {
  damaged: number;
  short: number;
  needRepair: number;
  /** Written off when the site was closed (present only when > 0) */
  writtenOff?: number;
}

export interface ItemStatementItem {
  itemName: string;
  itemId: string;
  openingQty: number;
  events: ItemEvent[];
  totalDelivered: number;
  totalReturned: number;
  closingQty: number;
  damages: ItemDamages;
}

export interface ItemStatementData {
  type: 'items';
  business: StatementBusiness;
  party: StatementParty;
  period: StatementPeriod;
  items: ItemStatementItem[];
  grandTotals: {
    /** Opening quantities plus opening stock that starts inside the period */
    totalOpening: number;
    totalDelivered: number;
    totalReturned: number;
    /** Σ closingQty: pieces with the party at the end of the period */
    netHeld: number;
    totalDamaged: number;
    totalShort: number;
  };
}

export interface AgingBill {
  /**
   * 'opening' = party opening balance, 'payout' = money paid out to the party, 'advance' = unused
   * on-account credit, 'supplier_due' = owed to the party for purchases (no billId on any)
   */
  kind: 'bill' | 'opening' | 'payout' | 'advance' | 'supplier_due';
  billId: string;
  billNumber: string;
  billDate: string;
  dueDate: string;
  daysOverdue: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  bucket: string;
}

export interface AgingBuckets {
  current: number;
  days31_60: number;
  days61_90: number;
  days90Plus: number;
}

export interface AgingStatementData {
  type: 'aging';
  business: StatementBusiness;
  party: StatementParty;
  asOfDate: string;
  bills: AgingBill[];
  buckets: AgingBuckets;
  grandTotal: number;
  currency: string;
}

export type StatementData =
  LedgerStatementData | BillStatementData | ItemStatementData | AgingStatementData;

// ============ Reports ============

/** Report types the backend registry serves (backend services/reports/registry.ts) */
export type ReportType =
  | 'party-ledger'
  | 'party-bills'
  | 'party-items'
  | 'party-aging'
  | 'rent-check'
  | 'stock-summary'
  | 'material-on-rent'
  | 'receivables-aging'
  | 'outstanding-summary'
  | 'sales-register'
  | 'revenue-breakdown'
  | 'year-estimate'
  | 'collections-register'
  | 'challan-register'
  | 'cartage-summary'
  | 'deposits-held';
export type ReportCategory = 'parties' | 'inventory' | 'sales' | 'payments' | 'challans';
/** Report filters as they travel in the query string (all strings, dates YYYY-MM-DD) */
export type ReportParams = Record<string, string>;
export type ReportFormat = 'view' | 'pdf' | 'csv' | 'xlsx';

/** A report download format */
export type ReportFileFormat = 'pdf' | 'csv' | 'xlsx';

export interface ReportCatalogEntry {
  type: ReportType;
  title: string;
  description: string;
  category: ReportCategory;
  /** Download formats the report offers, e.g. ['pdf', 'csv', 'xlsx'] */
  formats: ReportFileFormat[];
}

/** Stock summary: every active item now (backend services/reports/stockReports.ts) */
export interface StockSummaryRow {
  itemId: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  owned: number;
  onRent: number;
  /** owned - onRent; negative when more is out than owned */
  inYard: number;
  /** Damaged / short on confirmed returns in the last 12 months */
  damaged: number;
  lost: number;
}

export interface StockSummaryData {
  business: StatementBusiness;
  asOf: string;
  category?: string;
  items: StockSummaryRow[];
  totals: Pick<StockSummaryRow, 'owned' | 'onRent' | 'inYard' | 'damaged' | 'lost'>;
}

/** Pieces with one party, site and item as of a day */
export interface RentRow {
  partyId: string;
  partyCode: string;
  partyName: string;
  siteCode: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  unit: string;
  quantity: number;
}

export interface MaterialOnRentData {
  business: StatementBusiness;
  asOf: string;
  groupBy: 'item' | 'party' | 'matrix';
  filters: { item?: string; party?: string; siteCode?: string };
  rows: RentRow[];
  totalQuantity: number;
}

export interface AgingPartyRow {
  partyId: string;
  code: string;
  name: string;
  current: number;
  days31_60: number;
  days61_90: number;
  days90Plus: number;
  total: number;
}

export interface ReceivablesAgingData {
  business: StatementBusiness;
  asOf: string;
  parties: AgingPartyRow[];
  totals: Omit<AgingPartyRow, 'partyId' | 'code' | 'name'>;
}

export interface OutstandingPartyRow {
  partyId: string;
  code: string;
  name: string;
  opening: number;
  billed: number;
  /** Issued notes in the period: debit +, credit - */
  notes: number;
  received: number;
  /** Money paid out to the party in the period (adds to what it owes) */
  paidOut: number;
  /** Bought from the party in the period (lowers what it owes) */
  purchases?: number;
  closing: number;
}

export interface OutstandingSummaryData {
  business: StatementBusiness;
  period: { from: string; to: string };
  parties: OutstandingPartyRow[];
  totals: Pick<
    OutstandingPartyRow,
    'opening' | 'billed' | 'notes' | 'received' | 'paidOut' | 'purchases' | 'closing'
  >;
}

/** Period + filters label shared by the register reports */
interface RegisterBase {
  business: { name: string };
  period: { from: string; to: string };
  /** "Party (CODE) · Site A", empty when unfiltered */
  filters: string;
}

export interface SalesRow {
  kind: 'bill' | 'credit' | 'debit';
  /** A draft bill (listed, not yet issued); notes are always issued */
  draft: boolean;
  number: string;
  date: string;
  partyId: string;
  party: string;
  gstin: string;
  siteCode: string;
  /** Pre-tax value; credit notes negative */
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  discount: number;
  total: number;
  billNumber?: string;
}
type SalesMoney = 'taxable' | 'cgst' | 'sgst' | 'igst' | 'discount' | 'total';
export interface SalesRegisterData extends RegisterBase {
  rows: SalesRow[];
  totals: Record<SalesMoney, number>;
  /** Issued bills and notes only (what GST returns use) */
  issuedTotals: Record<SalesMoney, number>;
  draftTotals: Record<SalesMoney, number>;
}

/** `draft` = the part of `net` from draft bills */
type RevenueKey = 'rent' | 'damage' | 'cartage' | 'discount' | 'notes' | 'net' | 'draft';
export interface RevenueRow extends Record<RevenueKey, number> {
  /** Month (YYYY-MM), party id, item id, or "~cartage" / "~discount" / "~notes" */
  key: string;
  label: string;
}
export interface RevenueBreakdownData extends RegisterBase {
  groupBy: 'month' | 'party' | 'item';
  rows: RevenueRow[];
  totals: Record<RevenueKey, number>;
}

export interface CollectionRow {
  paymentId: string;
  date: string;
  partyId: string;
  party: string;
  siteCode: string;
  method: string;
  reference: string;
  billNumber: string;
  amount: number;
}
export interface CollectionsData extends RegisterBase {
  rows: CollectionRow[];
  byMethod: Array<{ method: string; count: number; amount: number }>;
  total: number;
}

export interface ChallanRegisterRow {
  challanId: string;
  number: string;
  date: string;
  type: 'delivery' | 'return';
  partyId: string;
  party: string;
  siteCode: string;
  quantity: number;
  damaged: number;
  vehicle: string;
  transporter: string;
  charges: number;
}
export interface ChallanRegisterData extends RegisterBase {
  challanType?: 'delivery' | 'return';
  rows: ChallanRegisterRow[];
  totals: { delivered: number; returned: number; damaged: number; charges: number };
}

export interface CartageRow {
  key: string;
  label: string;
  challans: number;
  cartage: number;
  loading: number;
  unloading: number;
  /** Challans' other charges (labour, cleaning…) */
  other: number;
  total: number;
}
export interface CartageSummaryData extends RegisterBase {
  groupBy: 'party' | 'site' | 'transporter' | 'vehicle';
  rows: CartageRow[];
  totals: Omit<CartageRow, 'key' | 'label'>;
}

/** What GET /reports/:type/data answers, by type */
export type ReportData =
  | StatementData
  | StockSummaryData
  | MaterialOnRentData
  | ReceivablesAgingData
  | OutstandingSummaryData
  | SalesRegisterData
  | RevenueBreakdownData
  | CollectionsData
  | ChallanRegisterData
  | CartageSummaryData
  | DepositsHeldData
  | RentCheckData
  | YearEstimateData;

/** One "Deposits held" row: a party site's deposit position (backend DepositsHeldRow) */
export interface DepositsHeldRow {
  partyId: string;
  partyName: string;
  partyCode: string;
  siteCode: string | null;
  purpose?: DepositPurpose;
  agreed: number;
  received: number;
  refunded: number;
  adjusted: number;
  held: number;
}

/** Report 'deposits-held' (backend services/reports/depositReports.ts) */
export interface DepositsHeldData {
  business: StatementBusiness;
  asOf: string;
  rows: DepositsHeldRow[];
  totals: Pick<DepositsHeldRow, 'agreed' | 'received' | 'refunded' | 'adjusted' | 'held'>;
}

/** One charge recalculated by the rent check (backend services/reports/rentCheckReport.ts) */
export interface RentCheckLine {
  kind: 'rent' | 'cartage' | 'damage';
  label: string;
  from: string | null;
  to: string | null;
  days: number | null;
  quantity: number | null;
  rate: number | null;
  amount: number;
}

/** A bill covering some of the days checked, with what it charged for them */
export interface RentCheckBill {
  billId: string;
  billNumber: string;
  status: string;
  from: string;
  to: string;
  amount: number;
  /** Part of it could not be placed on exact days */
  approx: boolean;
}

/** Before GST unless named otherwise; `difference` = calculated − billed */
export interface RentCheckMoney {
  calculated: number;
  billed: number;
  difference: number;
  gst: number;
  totalWithGst: number;
  /** Issued notes on the listed bills; not part of the difference */
  notes: number;
}

export interface RentCheckSite {
  siteCode: string;
  lines: RentCheckLine[];
  bills: RentCheckBill[];
  negativeStock: Array<{ itemName: string; from: string; to: string; minQty: number }>;
  totals: RentCheckMoney;
}

/** Report 'rent-check' */
export interface RentCheckData {
  business: StatementBusiness;
  party: { partyId: string; name: string; code: string };
  period: { from: string; to: string };
  siteCode?: string;
  sites: RentCheckSite[];
  totals: RentCheckMoney;
}

/** Before GST; `estimate` = billed + notes + earned + rest */
export interface YearEstimateMoney {
  billed: number;
  /** The part of `billed` on draft bills */
  draft: number;
  notes: number;
  earned: number;
  rest: number;
  estimate: number;
}

export interface YearEstimateRow extends YearEstimateMoney {
  partyId: string;
  partyName: string;
  partyCode: string;
  siteCode: string;
  notBilledSince: string | null;
  approx: boolean;
}

/** Report 'year-estimate' (backend services/reports/yearEstimateReport.ts) */
export interface YearEstimateData {
  business: StatementBusiness;
  asOf: string;
  year: { from: string; to: string };
  rows: YearEstimateRow[];
  totals: YearEstimateMoney;
  failed: Array<{ partyName: string; siteCode: string; reason: string }>;
}

/** One saved report in the history: same type + filters = one row (backend ReportRun) */
export interface ReportRun {
  _id: string;
  type: ReportType;
  params: ReportParams;
  title: string;
  lastRunAt: string;
  lastRunBy: { userId: string; name: string };
  lastFormat: ReportFormat;
  runCount: number;
}

// ============ Audit Log ============

export interface AuditFieldChange {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface AuditLogEntry {
  _id: string;
  businessId: string;
  documentId: string;
  documentType: string;
  action: 'created' | 'updated' | 'deleted';
  changes: AuditFieldChange[];
  performedBy: {
    userId: string;
    name: string;
    /** Made through the AI assistant */
    via?: 'assistant';
  };
  createdAt: string;
}

export interface PortalPayment {
  _id: string;
  /** receivable = paid by the party; payable = paid out to the party */
  type: 'receivable' | 'payable';
  amount: number;
  method: 'cash' | 'bank_transfer' | 'upi' | 'cheque' | 'other';
  date: string;
  status: 'pending' | 'completed' | 'failed' | 'cancelled';
  reference: string | null;
  /** Made by adjusting the security deposit against dues */
  fromDeposit?: boolean;
}

// ---------------------------------------------------------------------------
// AI Assistant (conversational agent)
// Mirrors backend models/Conversation.ts + services/AssistantService.ts
// ---------------------------------------------------------------------------

export type AssistantRole = 'user' | 'assistant' | 'tool';

export interface AssistantToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface AssistantToolResult {
  toolCallId: string;
  content: string;
  isError?: boolean;
  /** UI blocks for the chat (never sent to the model). */
  display?: AssistantDisplayBlock[];
  /** Frontend cache tags to invalidate after this result. */
  invalidate?: string[];
}

/** Metadata marker for a file attached to a message (bytes are not stored). */
export interface AssistantAttachmentMeta {
  kind: 'image' | 'audio';
  mediaType: string;
  filename?: string;
}

export interface AssistantMessage {
  role: AssistantRole;
  content?: string;
  attachments?: AssistantAttachmentMeta[];
  toolCalls?: AssistantToolCall[];
  toolResults?: AssistantToolResult[];
  /** Who produced the message; absent = model. 'button' = a chat-card action. */
  source?: 'model' | 'button';
  createdAt?: string;
}

/** Record types the assistant page context may name (backend `PAGE_CONTEXT_RECORD_TYPES`). */
export type AssistantPageRecordType =
  'party' | 'agreement' | 'quotation' | 'challan' | 'bill' | 'billNote' | 'payment' | 'item';

/** The page a chat message is sent from (backend `assistantPageContextSchema`). */
export interface AssistantPageContext {
  /** In-app path, ≤ 200 chars. */
  path: string;
  /** Open tab, ≤ 40 chars. */
  tab?: string;
  /** The open record: id ≤ 64, label ≤ 120. */
  record?: { type: AssistantPageRecordType; id: string; label: string };
  /** List filters (≤ 10, values ≤ 60) and search (≤ 100). */
  list?: { entity: string; filters?: Record<string, string>; search?: string };
  /** Ticked rows, 1–50. */
  selected?: { entity: string; items: { id: string; label: string }[] };
}

/** Response of the voice transcription endpoint. */
export interface AssistantTranscription {
  text: string;
}

export interface AssistantPendingAction {
  toolCalls: AssistantToolCall[];
  summary: string;
  /** Who proposed it; 'button' = a chat-card action (runs on approve without the model). */
  source?: 'model' | 'button';
  createdAt: string;
}

export interface AssistantConversationSummary {
  _id: string;
  title?: string;
  createdAt: string;
  updatedAt: string;
}

/** The user's own thumbs up or down on an answer. */
export type AssistantRating = 'up' | 'down';

export type AssistantFeedbackReason =
  'wrong_answer' | 'not_done' | 'wrong_change' | 'too_slow' | 'other';

/** `POST /assistant/feedback`. `details` = the sent form; only then is chat text stored. */
export interface AssistantFeedbackInput {
  conversationId: string;
  answerId: string;
  /** null takes the rating back */
  rating: AssistantRating | null;
  details?: { reasons: AssistantFeedbackReason[]; comment?: string };
}

/** One rated answer on the feedback page; `shared` only when the user sent the form. */
export interface AssistantFeedbackRow {
  _id: string;
  rating: AssistantRating;
  businessName: string;
  shared?: {
    reasons: AssistantFeedbackReason[];
    comment?: string;
    prompt: string;
    answer: string;
    tools: Array<{ name: string; failed: boolean }>;
    page?: string;
    userName: string;
  };
  updatedAt: string;
}

/** `GET /assistant-feedback` (platform admins only). */
export interface AssistantFeedbackList {
  items: AssistantFeedbackRow[];
  counts: Record<AssistantRating, number>;
  pagination: { page: number; pageSize: number; total: number };
}

/**
 * One rendered piece of a stored conversation (backend `services/assistant/conversationView.ts`
 * `ConversationViewPart`): the same parts the chat shows live. A waiting confirm is last.
 */
export type AssistantViewPart =
  | { kind: 'user'; text: string; attachments?: Array<'image' | 'audio'> }
  /** `answerId`: the answer can be rated (older ones can't) */
  | { kind: 'text'; text: string; answerId?: string; rating?: AssistantRating }
  | { kind: 'display'; toolCallId: string; blocks: AssistantDisplayBlock[] }
  | { kind: 'confirm'; action: AssistantProposedAction };

/** `GET /assistant/conversations/:id`: the conversation as chat parts. */
export interface AssistantConversation extends AssistantConversationSummary {
  parts: AssistantViewPart[];
  /** A turn or a background run is still at work; its answer comes later */
  working?: boolean;
}

// Display blocks: mirror backend services/assistant/display/types.ts.
export type AssistantValueKind = 'money' | 'qty' | 'date' | 'text' | 'code' | 'docNumber';

export interface AssistantValue {
  kind: AssistantValueKind;
  value: string | number | null;
}

export interface AssistantAppLink {
  label: string;
  to: string;
}

export type AssistantActionRef =
  | {
      kind: 'tool';
      label: string;
      tool: string;
      input: Record<string, unknown>;
      tone?: 'primary' | 'danger';
    }
  | {
      kind: 'download';
      label: string;
      entity: 'bill' | 'challan' | 'quotation';
      id: string;
      fileName: string;
    };

export interface AssistantStatusRef {
  entity: 'challan' | 'bill' | 'payment' | 'party';
  value: string;
}

export interface AssistantLabelledValue {
  label: string;
  value: AssistantValue;
}

export type AssistantDisplayBlock =
  | {
      type: 'card';
      title: string;
      subtitle?: string;
      status?: AssistantStatusRef;
      fields: AssistantLabelledValue[];
      link?: AssistantAppLink;
      actions?: AssistantActionRef[];
    }
  | {
      type: 'table';
      title?: string;
      columns: Array<{
        key: string;
        label: string;
        kind: AssistantValueKind;
        align?: 'end';
      }>;
      rows: Array<{
        cells: Record<string, string | number | null>;
        link?: AssistantAppLink;
        actions?: AssistantActionRef[];
      }>;
      total?: AssistantLabelledValue;
      moreLink?: AssistantAppLink;
    }
  | { type: 'stats'; items: AssistantLabelledValue[] }
  | { type: 'guide'; title: string; description: string; url: string }
  | {
      type: 'confirm';
      title: string;
      fields: AssistantLabelledValue[];
      toolCallIds: string[];
      /** The records it covers; absent from older backends */
      run?: AssistantRunQuestion;
    }
  | {
      /** A change that ran (or is running); the chat reads the live run by `runId` */
      type: 'run';
      runId: string;
      title: string;
      total: number;
    }
  | {
      /** Background work the assistant started; the chat reads the live job by `jobId`. */
      type: 'progress';
      jobId: string;
      kind: AssistantJobKind;
      title: string;
      total: number;
    };

/** What one question covers (backend `display/types.ts` confirm `run`). */
export interface AssistantRunQuestion {
  runId: string;
  ready: number;
  /** The change, when it is the same on every record */
  summary?: string;
  records: { label: string; link?: string; summary?: string }[];
  leftOut: { label: string; reason: string }[];
  /** Records that touch an issued bill: saved only with a reason */
  needsReason: number;
  /** Issued bills touched; each gets a draft credit/debit note for the difference */
  bills?: string[];
  /** Offered as the reason: the user's own words */
  reason?: string;
  tone?: 'danger';
}

export interface AssistantRunItem {
  key: string;
  label: string;
  link?: string;
  summary?: string;
  status: 'ready' | 'left_out' | 'running' | 'done' | 'failed' | 'undone';
  problem?: string;
  canUndo?: boolean;
}

/** What a change did, record by record (`GET /assistant/runs/:runId`). */
export interface AssistantRunView {
  runId: string;
  title: string;
  risk: 'auto' | 'ask' | 'warn';
  state: 'proposed' | 'running' | 'done' | 'cancelled';
  total: number;
  done: number;
  failed: number;
  leftOut: number;
  undone: number;
  summary?: string;
  items: AssistantRunItem[];
  invalidate: string[];
}

/** `assistant:run` socket event: a run moved on. */
export interface AssistantRunEvent {
  runId: string;
  state: AssistantRunView['state'];
  done: number;
  failed: number;
  total: number;
}

/** Kinds of background job the assistant runs (backend models/AssistantJob.ts). */
export type AssistantJobKind = 'monthlyBills' | 'challanScan' | 'challanCreate';

/** What the user said about a whole scan batch (backend `scanHintsSchema`). */
export interface AssistantScanHints {
  type?: 'delivery' | 'return';
  partyId?: string;
  agreementId?: string;
  /** YYYY-MM */
  month?: string;
}

/** A scanned challan photo: the job item's `result` for `challanScan`. */
export interface AssistantScanResult {
  draft: ExtractedChallanData;
  /** Where the photo and the user's words disagree (the user's value was kept). */
  conflicts: string[];
  /** Nothing needs a person. */
  ready: boolean;
  /** Number the challan will get, when the photo shows one. */
  challanNumber: string | null;
  partyName: string | null;
  siteCode: string | null;
  siteAddress: string | null;
  /** A person changed the row in the review. */
  edited?: boolean;
  /** The create job that took the row (cleared when it failed). */
  createJobId?: string;
  createdChallanId?: string;
  createdChallanNumber?: string;
  /** Taken out of the scan; never created */
  removed?: boolean;
}

/** `PATCH /assistant/jobs/:jobId/items/:key`: each field replaces the scanned value. */
export interface AssistantScanRowEdit {
  type?: 'delivery' | 'return';
  partyId?: string;
  agreementId?: string;
  /** YYYY-MM-DD */
  date?: string;
  /** Digits of the challan number; null = next free number */
  challanNumber?: string | null;
  items?: Array<{ itemId: string; quantity: number }>;
  damagedItems?: Array<{ itemId: string; quantity: number }>;
  transporterName?: string | null;
  vehicleNumber?: string | null;
  /** 0 = no cartage; null = the agreement's default */
  cartageAmount?: number | null;
  /** Takes the row out of the scan, or puts it back; sent on its own */
  removed?: boolean;
}

export interface AssistantJobItem {
  key: string;
  label: string;
  status: 'queued' | 'done' | 'failed';
  error?: string;
  /** monthlyBills: `{ billId, billNumber, totalAmount }`; challanScan: `AssistantScanResult`;
   * challanCreate: `{ challanId, challanNumber }` */
  result?: Record<string, unknown>;
}

/** A background job as `GET /assistant/jobs/:jobId` returns it. */
export interface AssistantJob {
  jobId: string;
  kind: AssistantJobKind;
  title: string;
  status: 'running' | 'done';
  total: number;
  done: number;
  failed: number;
  items: AssistantJobItem[];
  /** challanScan: what the user said about the batch. */
  hints?: AssistantScanHints;
  /** challanCreate: the scan job its rows come from. */
  sourceJobId?: string;
  /** challanScan: the latest create job started from its review. */
  followUpJobId?: string;
  createdAt: string;
  updatedAt: string;
}

/** `assistant:job` socket event: a job item settled. */
export interface AssistantJobEvent {
  jobId: string;
  status: AssistantJob['status'];
  total: number;
  done: number;
  failed: number;
}

/** A tool's UI blocks for the chat, keyed to the call that produced them. */
export interface AssistantTurnDisplay {
  toolCallId: string;
  toolName: string;
  display: AssistantDisplayBlock[];
}

/** Editable forms a pending write can open in place of its confirm card. */
export type AssistantDraftForm =
  | 'challan'
  | 'challanItems'
  | 'bill'
  | 'party'
  | 'site'
  | 'agreementRates'
  | 'inventoryItem'
  | 'payment'
  | 'employee'
  | 'businessSettings'
  | 'quotation';

/** A challan line in a draft form (names resolved by the backend). */
export interface AssistantDraftItem {
  itemId: string;
  itemName: string;
  quantity: number;
}

/**
 * A pending write's editable form, pre-filled from the tool input (backend
 * `display/types.ts` `DraftBlock`). Save sends the edited values as the confirm
 * override for `toolCallId`; the backend re-validates them with the tool schema.
 */
export interface AssistantDraftBlock {
  type: 'draft';
  form: AssistantDraftForm;
  toolName: string;
  toolCallId: string;
  values: Record<string, unknown>;
}

/** A proposed (write) action awaiting the user's confirmation. */
export interface AssistantProposedAction {
  summary: string;
  calls: Array<{ name: string; input: Record<string, unknown> }>;
  confirm?: AssistantDisplayBlock;
  /** Set when the one pending write can be edited before saving. */
  draft?: AssistantDraftBlock;
}

/** Edited inputs for pending tool calls, keyed by tool call id. */
export type AssistantConfirmOverrides = Record<string, Record<string, unknown>>;

/** One event of an assistant debug trace (backend `services/assistant/debugTrace.ts`). */
export interface AssistantDebugEvent {
  /** ms since the request started */
  t: number;
  kind:
    | 'system_prompt'
    | 'model_request'
    | 'model_response'
    | 'tool_result'
    | 'preflight_refused'
    | 'confirm_gate'
    | 'error'
    | 'step_limit';
  step?: number;
  data: Record<string, unknown>;
}

/** Debug trace of one assistant request; sent only to owners with `X-Assistant-Debug: 1`. */
export interface AssistantDebugTrace {
  entry: 'chat' | 'confirm' | 'action';
  startedAt: string;
  durationMs: number;
  events: AssistantDebugEvent[];
}

/** Result of a chat/confirm/action turn (HTTP response data); `debug` only when asked for. */
export type AssistantRunResult = { debug?: AssistantDebugTrace } & (
  | {
      status: 'completed';
      conversationId: string;
      message: string;
      /** Names the answer for `POST /assistant/feedback`; absent when it can't be rated */
      answerId?: string;
      displays?: AssistantTurnDisplay[];
      invalidate?: string[];
    }
  | {
      status: 'awaiting_confirmation';
      conversationId: string;
      action: AssistantProposedAction;
      displays?: AssistantTurnDisplay[];
      invalidate?: string[];
    }
  | {
      /** A long run goes on in the background; its answer comes as `assistant:turn-done` */
      status: 'working';
      conversationId: string;
      runId: string;
      displays?: AssistantTurnDisplay[];
      invalidate?: string[];
    }
  | {
      status: 'error';
      conversationId: string;
      error: string;
      displays?: AssistantTurnDisplay[];
      invalidate?: string[];
    }
);

/** WebSocket streaming event payloads (room: user:${userId}). */
/** `turnId` echoes the request's id (when sent), so a tab can ignore other tabs' turns. */
interface AssistantEventBase {
  conversationId: string;
  turnId?: string;
}
export interface AssistantDeltaEvent extends AssistantEventBase {
  text: string;
  step?: number;
}
export interface AssistantStepEndEvent extends AssistantEventBase {
  step: number;
}
export interface AssistantDisplayEvent extends AssistantEventBase {
  toolCallId: string;
  toolName: string;
  display: AssistantDisplayBlock[];
}
export interface AssistantToolEvent extends AssistantEventBase {
  name: string;
  status: 'running' | 'done';
  label?: string;
}
export interface AssistantConfirmEvent extends AssistantEventBase {
  action: AssistantProposedAction;
}
export interface AssistantMessageEvent extends AssistantEventBase {
  message: string;
}
export interface AssistantErrorEvent extends AssistantEventBase {
  error: string;
}
/** The turn that waited for a background run finished. */
export interface AssistantTurnDoneEvent {
  conversationId: string;
  result: AssistantRunResult;
}

// ---------- Global search (mirrors backend services/search/types.ts) ----------
export type SearchAgreementStatus = 'active' | 'expired' | 'terminated';

export type SearchIndexRow =
  | {
      t: 'party';
      id: string;
      name: string;
      code: string;
      gst?: string;
      phone?: string;
      sites: { code: string; address: string }[];
    }
  | {
      t: 'agreement';
      id: string;
      partyId: string;
      partyName: string;
      partyCode: string;
      siteCode: string;
      siteAddress?: string;
      status: SearchAgreementStatus;
    }
  | { t: 'item'; id: string; name: string; code: string; category?: string };

export interface SearchCapabilities {
  entities: boolean;
  bills: boolean;
  challans: boolean;
}
export interface SearchIndexResponse {
  version: string;
  capabilities: SearchCapabilities;
  rows: SearchIndexRow[];
}
export interface BillSearchHit {
  id: string;
  billNumber: string;
  partyId: string;
  partyName: string;
  billDate?: string;
  status: Bill['status'];
  totalAmount: number;
}
export interface ChallanSearchHit {
  id: string;
  challanNumber: string;
  partyId: string;
  partyName: string;
  date: string;
  type: Challan['type'];
  status: Challan['status'];
}
export interface DocumentSearchResponse {
  bills: BillSearchHit[];
  challans: ChallanSearchHit[];
}

// ============ Dashboard ============

/** Sidebar badge counts; a key is absent when the caller cannot read it. */
export interface NavCounts {
  inventory?: number;
  parties?: number;
  agreements?: number;
  draftChallans?: number;
  overdueBills?: number;
  draftNotes?: number;
  /** Last IST month's sites with unbilled days and no skip (not priced) */
  notBilledLastMonth?: number;
}

/** Current vs previous value; the % change is computed on the client. */
export interface Trend {
  value: number;
  previous: number;
}

export type AgingKey = '0-30' | '31-60' | '61-90' | '90+';

export interface Aging {
  buckets: Array<{ key: AgingKey; amount: number }>;
  total: number;
  advances: number;
  /** Owed to suppliers for purchases; in neither `total` nor `advances` */
  supplierDues?: number;
}

/** One active inventory item (all of them), sorted by pieces at sites, then code. */
export interface StockRow {
  itemId: string;
  code: string;
  name: string;
  unit: string;
  atSites: number;
  inYard: number;
  damagedLost: number;
}

/** One item currently at a party's sites (or damaged or lost there in the last 12 months). */
/** Party credit score: mirrors backend `src/billing/creditScore.ts` (`CreditScore`) */
export type CreditBand = 'good' | 'moderate' | 'bad' | 'worst';
export type CreditBucketKey = 'current' | 'days31_60' | 'days61_90' | 'days90Plus';
export interface PartyCreditScore {
  /** 0–100; null when nothing is unpaid and no bill was paid in the window */
  score: number | null;
  band: CreditBand | null;
  unpaidScore: number | null;
  historyScore: number | null;
  buckets: Array<{ key: CreditBucketKey; amount: number; pct: number }>;
  outstanding: number;
  paidBills: number;
  avgDaysLate: number | null;
  asOf: string;
  historyDays: number;
}

export interface PartyStockRow {
  itemId: string;
  code: string;
  name: string;
  unit: string;
  onSite: number;
  damagedLost: number;
}

/** A party that owes money (outstanding > 0, gross as in aging), highest first. */
export interface PartyRow {
  partyId: string;
  code: string;
  name: string;
  outstanding: number;
}

/** A purchase or a payout in the dashboard's latest expenses */
export interface ExpenseEntry {
  kind: 'purchase' | 'payout' | 'expense';
  /** Purchase or payment id */
  id: string;
  date: string;
  /** '' for an expense entry (no party) */
  partyId: string;
  /** The party, or an expense entry's category */
  partyName: string;
  /** An expense entry's payee */
  payee?: string;
  amount: number;
  /** Supplier's bill number, or the payment reference */
  reference?: string;
}

/** This month's expenses by kind, last month's total and the latest entries */
export interface ExpensesSummary {
  purchases: number;
  /** Payouts to parties nothing was bought from */
  payouts: number;
  /** Expense entries (no party) */
  entries: number;
  /** Earned from attendance; only for roles that read employees */
  salaries?: number;
  total: number;
  lastMonthTotal: number;
  /** 5 latest purchases, payouts and expense entries, newest first */
  recent: ExpenseEntry[];
}

/** Running bill: rent with GST from the 1st of this month to today (`GET /dashboard/month-to-date`) */
export interface MonthToDate {
  from: string;
  to: string;
  amount: number;
  /** Sites that could not be priced (left out of `amount`) */
  failedSites: number;
}

/** Dashboard summary; a key is absent when the caller cannot read what it needs. */
export interface DashboardSummary {
  billedThisMonth?: Trend;
  /** Bills of last month vs the month before (bills are dated at month end); needs bill read */
  billedLastMonth?: Trend;
  /** Needs payment read; `salaries` also needs employee read */
  expenses?: ExpensesSummary;
  collectedThisMonth?: Trend;
  /** Money paid out (client refunds, suppliers) this month; needs payment read */
  paidOutThisMonth?: Trend;
  /** Purchases + payouts to parties nothing was bought from, this month; needs payment read */
  expensesThisMonth?: Trend;
  avgDaysToPay?: number | null;
  aging?: Aging;
  stock?: StockRow[];
  onRentPct?: number;
  activeSites?: number;
  rentPerDay?: number;
  /** Present only with party, bill and payment read. */
  parties?: PartyRow[];
  /** Security deposits held across the business; needs payment read */
  depositsHeld?: { amount: number; parties: number };
  /** Last full month vs the month before (the four headline numbers); needs bill + payment */
  lastMonth?: LastMonth;
  /** Received ÷ billed over the last 12 full months, % (1 dp); null when nothing billed */
  collectionRate12m?: number | null;
  /** Profit and cash count salaries (the caller can read employees) */
  salariesIncluded?: boolean;
  /** Billed and profit from 1 April of last month's financial year to the end of last month */
  profitFy?: ProfitFy;
  /**
   * Rent billed in the last 12 full months and the average original cost of stock owned then;
   * null when that cost is 0. Needs bill + inventory + payment
   */
  stockReturn?: StockReturn | null;
  /** The 5 items that earned the most rent in the last 12 months; needs bill + inventory */
  topItems?: TopItem[];
  /** The 5 parties billed the most in the last 12 months; needs bill + party */
  topClients?: TopClient[];
  /** Every other party billed in those months; present with `topClients` */
  otherClients?: { count: number; billed12m: number };
  /** Billed in the last 12 months before tax; needs bill */
  incomeSplit?: IncomeSplit;
  /** Last month's spending without GST; needs payment (`salaries` also employee read) */
  spendingLastMonth?: SpendingLastMonth;
}

/** Financial year so far: `from` = its 1 April (`YYYY-04-01`) */
export interface ProfitFy {
  from: string;
  billed: number;
  profit: number;
}

export interface StockReturn {
  rent12m: number;
  /** Average original cost (no wear, no GST) of stock owned at each month end */
  stockValue: number;
}

export interface TopItem {
  itemId: string;
  name: string;
  rent12m: number;
}

export interface TopClient {
  partyId: string;
  name: string;
  billed12m: number;
}

export interface IncomeSplit {
  rent: number;
  transport: number;
  /** Damage and loss charges */
  damage: number;
}

export interface SpendingLastMonth {
  /** Earned from attendance; only for roles that read employees */
  salaries?: number;
  /** Payouts to parties nothing was bought from */
  payouts: number;
  /** Purchases (all stock), counted in profit over 10 years */
  stock: number;
  /** Expense entries (fuel, rent, ...: no party) */
  entries: number;
}

/** The dashboard's headline numbers for the last full month */
export interface LastMonth {
  billed: Trend;
  collected: Trend;
  profit: Trend;
  cashKept: Trend;
  /** Cost (with GST) of stock purchases dated last month */
  stockBought: number;
}

export type DashboardMetric = 'billing' | 'utilization' | 'steel' | 'profit' | 'cash';
export type RangeKey = '1M' | '3M' | '6M' | '1Y' | '3Y' | 'ALL';
export type Bucket = 'day' | 'week' | 'month';

/**
 * One chart point. billing: { t, billed, collected }; utilization: { t, pct, atSites, total };
 * steel: { t, index, provisional }; profit: { t, billed, running, wear, profit };
 * cash: { t, in, out, kept, stockBought }.
 */
export interface SeriesPoint {
  t: string;
  [k: string]: number | string | boolean;
}

export interface SeriesResponse {
  metric: DashboardMetric;
  range: RangeKey;
  bucket: Bucket;
  points: SeriesPoint[];
  /** steel only: change over the points in %, 1 dp; null when fewer than 2 points */
  changePct?: number | null;
  /** profit, cash: salaries counted (the caller can read employees) */
  salariesIncluded?: boolean;
  /** profit: items with stock but no purchase or cost price, so their wear is not counted */
  unvaluedItems?: number;
}

type CashEntryCommon = {
  amount: number;
  date: string;
  method: Payment['method'];
  accountId: string;
  reference?: string;
  notes?: string;
};

/** POST /payments/entries: an entry with no party (mirrors backend createCashEntrySchema) */
export type CashEntryInput =
  | (CashEntryCommon & { kind: 'expense' | 'other_income'; category: string; payee?: string })
  | (CashEntryCommon & { kind: 'owner_money'; direction: 'in' | 'out' })
  | (Omit<CashEntryCommon, 'method'> & {
      kind: 'transfer';
      toAccountId: string;
      method?: Payment['method'];
    });

/** PATCH /payments/entries/:id: kind and direction never change */
export type UpdateCashEntryInput = Partial<{
  amount: number;
  date: string;
  method: Payment['method'];
  accountId: string;
  reference: string;
  notes: string;
  category: string;
  payee: string;
  toAccountId: string;
}>;

// ─── Site closing (backend models/SiteClosure.ts, services/siteClosure) ───

export interface SiteClosureLostRent {
  /** YYYY-MM */
  month: string;
  agreementId: string;
  from: string;
  to: string;
  /** Without GST */
  amount: number;
}

export interface SiteClosureItem {
  itemId: string;
  itemName: string;
  atSite: number;
  returned: number;
  lost: number;
  owned: number;
  /** Book value of the lost pieces */
  lostValue: number;
  noCost: boolean;
}

export interface SiteClosureMoney {
  purpose: DepositPurpose;
  held: number;
  action: 'refund' | 'adjust' | 'keep';
  amount: number;
  depositEntryIds: string[];
  status: 'done' | 'failed';
  error?: string;
}

export interface SiteClosure {
  _id: string;
  businessId: string;
  partyId: string;
  agreementId: string;
  agreementIds: string[];
  siteCode: string;
  windowFrom: string;
  closeDate: string;
  lostRent: SiteClosureLostRent[];
  lostRentTotal: number;
  items: SiteClosureItem[];
  returnChallanId?: string;
  money: SiteClosureMoney[];
  previousEndDate?: string;
  previousStatus: 'active' | 'expired' | 'terminated';
  reason: string;
  closedBy: { userId: string; name?: string };
  createdAt: string;
  updatedAt: string;
}

/** GET /site-closures/preview: what closing on `closeDate` would do */
export interface ClosurePreview {
  partyId: string;
  partyName: string;
  /** The site's latest agreement */
  agreementId: string;
  siteCode: string;
  agreementIds: string[];
  closeDate: string;
  windowFrom: string;
  lastIssuedTo: string | null;
  lostRent: SiteClosureLostRent[];
  lostRentTotal: number;
  items: Array<{
    itemId: string;
    itemName: string;
    atSite: number;
    owned: number;
    unitValue: number;
    noCost: boolean;
  }>;
  money: Array<{ purpose: DepositPurpose; held: number; billsOwe: number }>;
  drafts: Array<{ billId: string; billNumber: string }>;
}

/** POST /site-closures */
export interface CloseSiteInput {
  agreementId: string;
  /** YYYY-MM-DD */
  closeDate: string;
  reason: string;
  items: Array<{ itemId: string; returned: number; lost: number }>;
  money: Array<{
    purpose: DepositPurpose;
    adjust: number;
    rest: 'refund' | 'keep';
    refund?: {
      date: string;
      method: 'cash' | 'bank_transfer' | 'upi' | 'cheque' | 'other';
      accountId?: string;
      reference?: string;
    };
  }>;
}

// ============ Help (Learn page) ============

export interface HelpIndex {
  areas: { id: string; title: string }[];
  /** `words`: other words people use for it, only for the search */
  topics: { id: string; area: string; title: string; words: string }[];
}

export interface HelpTopic {
  /** `<area>/<name>` */
  id: string;
  area: string;
  areaTitle: string;
  title: string;
  /** Markdown */
  body: string;
  /** App page where it is done */
  link?: string;
  /** The published guide that says more */
  guideUrl?: string;
}
