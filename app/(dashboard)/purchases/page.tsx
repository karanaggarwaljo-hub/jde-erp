'use client';
import { currentIdentity, indexProductsById } from '@/lib/trade-history';

import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import BillButton, { type PurchaseBillSummary } from '@/components/purchases/BillButton';
import MoneyPicker from '@/components/money/MoneyPicker';
import { PURCHASE_DRAFT_KEY, type PurchaseDraft } from '@/components/StockPlanning';
import type { MoneyChoice } from '@/lib/money-book';
import { useEntryIntent } from '@/lib/use-entry-intent';
import SummaryLine, { type SummaryFact } from '@/components/SummaryLine';
import {
  Plus,
  Upload,
  Undo2,
  Receipt,
  Wallet,
  PackageCheck,
  CheckCircle2,
  Clock,
  Search,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { parseSpreadsheetFile, fileToBase64, hashFile, SPREADSHEET_ACCEPT, isSpreadsheetFileName, SCANNABLE_TYPES, type ImportedLine } from '@/lib/client-import';
import { cleanScannedEmail, cleanScannedPhone, contactFills } from '@/lib/supplier-contact';
import { cleanHsnCode } from '@/lib/hsn';
import { matchImportedLine, normalizeImportText, planFieldUpdates, rememberedNamesFor, supplierNameKey, type MatchableProduct, type RememberedNames } from '@/lib/import-matching';
import { savePurchase, receivePurchaseStock, recordPurchasePayment } from '@/lib/client-purchases';
import { purchaseDue } from '@/lib/purchase-balance';
import { isChequeDate } from '@/lib/cheques';
import { billGstTotals, cleanGstPercent, purchaseGstRate, scannedBillGst, scannedLineDiscount, withGstCosts } from '@/lib/purchase-gst';
import { buildLastPaidIndex, partLabeler } from '@/lib/purchase-entry';
import { brandKey, hasNumber } from '@/lib/part-numbers';
import { getReturnablePurchaseItems, recordPurchaseReturn } from '@/lib/client-purchase-returns';
import { useCompanyTable } from '@/lib/useCompanyTable';
import { usePartPhotos } from '@/lib/usePartPhotos';
import { money, wholeMoney } from '@/lib/money';
import { parseJsonOrThrow } from '@/lib/parseJsonOrThrow';
import { createPart } from '@/lib/client-inventory';
import { amountReceived } from '@/lib/invoice-totals';
import { resizeImageForUpload, DOCUMENT_SCAN_DIMENSION } from '@/lib/imageResize';
import { pdfPageImages } from '@/lib/pdf-pages';
import { jcbNumberIn, looksLikeCodeOnly, nameFromSupplierCode, referenceFor } from '@/lib/supplier-code-name';
import { partKey } from '@/lib/reference-parts';
import type { PageImage } from '@/lib/scan-pages';
import {
  NEW_PART,
  type ImportLineReview,
  type ImportPreview,
  type PaymentStatus,
  type PoItem,
  type POLine,
  type PurchaseOrder,
  type Supplier,
} from '@/lib/purchase-types';
import ImportReviewModal from '@/components/purchases/ImportReviewModal';
import SupplierBillsPanel from '@/components/purchases/SupplierBillsPanel';
import PurchaseFormModal from '@/components/purchases/PurchaseFormModal';
import RecordPaymentModal from '@/components/purchases/RecordPaymentModal';
import SupplierReturnModal from '@/components/purchases/SupplierReturnModal';
import { shopDay } from '@/lib/logbook';

type PurchaseTab = 'purchases' | 'invoices';

// Only this page reads these two: a product row as Inventory stores it, and the goods-received
// note the save writes. Everything the dialogs also need lives in lib/purchase-types.ts.
type Product = { id: string; company_id: string; part_number: string; other_numbers?: string[] | null; other_names?: string[] | null; oem_number: string; hsn_code: string; brand: string; name: string; category: string; cost_price: number; sale_price: number; current_stock: number; image_url?: string | null };
type Grn = { id: string; company_id: string; po_number: string; supplier: string; received_at: string; status: string };

/** Which purchase orders the table is showing. Purely a view filter — it never changes what is
 *  loaded, only which of the already-loaded rows get painted. */
type OrderFilter = 'all' | 'awaiting' | 'unpaid' | 'received';

// How many rows are painted at once. Every order is already in memory — paging costs no request.
const PAGE_SIZE = 25;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-08-18" -> "18 Aug 2026". Anything that isn't a plain ISO date is shown exactly as stored,
 *  so an unrecognised format is never silently reinterpreted into a different day. */
function formatDay(iso: string) {
  if (typeof iso !== 'string' || !ISO_DATE.test(iso)) return iso;
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day || month > 12) return iso;
  return `${day} ${MONTHS[month - 1]} ${year}`;
}


/** Which page buttons to show: short lists show every page, long ones collapse to 1 … n-1 n n+1 … last. */
function pageWindow(current: number, total: number): Array<number | 'gap'> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const wanted = [1, total, current - 1, current, current + 1]
    .filter((n) => n >= 1 && n <= total)
    .sort((a, b) => a - b);
  const shown: Array<number | 'gap'> = [];
  let previous = 0;
  for (const n of wanted) {
    if (n === previous) continue;
    if (previous && n - previous > 1) shown.push('gap');
    shown.push(n);
    previous = n;
  }
  return shown;
}

/** Today in the shop (India time). The UTC date is still yesterday until 5:30 am. */
function todayIso() {
  return shopDay(new Date());
}

function isSpreadsheetFile(file: File) {
  return isSpreadsheetFileName(file.name);
}

function isScannableFile(file: File) {
  return SCANNABLE_TYPES.includes(file.type);
}

function cleanedGuess(text: string): string {
  return text.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
}

function reviewImportedLines(lines: ImportedLine[], products: Product[], links: Record<number, string>, remembered?: RememberedNames): ImportLineReview[] {
  const descriptionCounts = new Map<string, number>();
  for (const line of lines) {
    const key = normalizeImportText(line.description);
    if (key) descriptionCounts.set(key, (descriptionCounts.get(key) ?? 0) + 1);
  }

  return lines.map((line, index) => {
    const match = matchImportedLine(line, products, remembered);

    // An owner decision always wins over what the matcher guessed — including the decision to
    // keep a suggested line separate and create a new part after all.
    const decision = links[index];
    const decided = decision === NEW_PART ? null : decision ? products.find((product) => product.id === decision) ?? null : undefined;
    const matchedProduct = decided !== undefined ? decided : match.kind === 'exact' ? match.product : null;
    const needsDecision = match.kind === 'suggested' && decision === undefined;

    const warnings: string[] = [];
    const descriptionKey = normalizeImportText(line.description);
    let costDifferencePercent: number | null = null;

    if (!line.description.trim()) warnings.push('Missing item description');
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) warnings.push('Quantity must be greater than zero');
    if (!Number.isFinite(line.unit_price) || line.unit_price <= 0) warnings.push('Unit cost must be greater than zero');
    if (descriptionKey && (descriptionCounts.get(descriptionKey) ?? 0) > 1) warnings.push('This item appears more than once in this import');

    if (!matchedProduct) {
      if (line.description.trim() && !needsDecision) warnings.push('No inventory match — a new part will be created');
    } else if (matchedProduct.cost_price > 0 && line.unit_price > 0) {
      costDifferencePercent = ((line.unit_price - matchedProduct.cost_price) / matchedProduct.cost_price) * 100;
      if (Math.abs(costDifferencePercent) >= 5) {
        warnings.push(`Cost is ${Math.abs(costDifferencePercent).toFixed(0)}% ${costDifferencePercent > 0 ? 'higher' : 'lower'} than previous cost (₹${Number(matchedProduct.cost_price).toLocaleString()})`);
      }
    }

    const plan = matchedProduct ? planFieldUpdates(line, matchedProduct) : null;

    return { match, matchedProduct, needsDecision, warnings, conflicts: plan?.conflicts ?? [], fills: plan?.filled ?? [], costDifferencePercent };
  });
}

// Forms the Day Book's Record tiles can open on arrival (see lib/entry-intent.ts).
const PURCHASE_ENTRY_KINDS = ['purchase'] as const;

export default function PurchasesPage() {
  const { rows: products, reload: reloadProducts, activeCompany } = useCompanyTable<Product>('products');
  const photoFor = usePartPhotos();
  const { rows: suppliers, create: createSupplier, update: updateSupplier, reload: reloadSuppliers } = useCompanyTable<Supplier>('suppliers');
  const { rows: purchaseOrders, loading: poLoading, reload: reloadPurchaseOrders } = useCompanyTable<PurchaseOrder>('purchase_orders');
  const { reload: reloadGrns } = useCompanyTable<Grn>('grns');
  const { rows: poItems, reload: reloadPoItems } = useCompanyTable<PoItem>('po_items');
  // Read-only here: what has been credited back against each purchase, for the bill worksheet.
  const { rows: supplierReturns, reload: reloadSupplierReturns } = useCompanyTable<{ purchase_order_id: string; total: number }>('purchase_returns');
  // What each supplier calls a part, kept when a bill line is linked by hand (lib/import-matching.ts).
  type SupplierPartName = { id: string; supplier: string; name_key: string; product_id: string; supplier_text?: string };
  const { rows: supplierPartNames, create: createSupplierPartName, update: updateSupplierPartName } = useCompanyTable<SupplierPartName>('supplier_part_names');

  // `value` is what a line stores and what the save path matches on, so it stays exactly the
  // label it has always been. The rest is what the picker searches on and what the row shows.
  //
  // Numbers are coerced here rather than at each use: Postgres numeric columns arrive as strings
  // over the REST API, and the cost warnings compare them.
  // Each part's label, unique even for one part kept in two brands (lib/trade-history.ts). A line
  // is matched back to its part by this label, so resolveProduct uses the same one.
  const labelOf = useMemo(() => partLabeler(products), [products]);
  const partOptions = useMemo(() => products.map((product) => ({
    value: labelOf(product),
    otherNumbers: product.other_numbers ?? [],
    otherNames: product.other_names ?? [],
    price: Number(product.cost_price) || 0,
    salePrice: Number(product.sale_price) || 0,
    category: product.category,
    partNumber: product.part_number,
    name: product.name,
    brand: product.brand,
    stock: Number(product.current_stock) || 0,
    photo: photoFor(product)?.url ?? null,
  })), [products, photoFor, labelOf]);
  const supplierOptions = suppliers.map((s) => s.name);

  // Which purchases have their supplier bill kept, for the Bill / Attach bill button. Asked again
  // a few seconds after the list changes too: a scanned bill is attached by the server just after
  // the purchase is saved, not before the answer.
  const [bills, setBills] = useState<Record<string, PurchaseBillSummary>>({});
  const [billsKey, setBillsKey] = useState(0);
  const activeCompanyId = activeCompany?.id ?? '';
  useEffect(() => {
    if (!activeCompanyId) return;
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/purchases/bill?companyId=${encodeURIComponent(activeCompanyId)}&list=1`);
        const data = (await parseJsonOrThrow(res, 'Could not load supplier bills.')) as Record<string, PurchaseBillSummary>;
        if (active) setBills(data);
      } catch {
        // The buttons simply offer "Attach bill"; nothing else on the page depends on this.
      }
    };
    void load();
    const again = setTimeout(() => { void load(); }, 5000);
    return () => { active = false; clearTimeout(again); };
  }, [activeCompanyId, purchaseOrders.length, billsKey]);

  const [activeTab, setActiveTab] = useState<PurchaseTab>('purchases');
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [purchaseError, setPurchaseError] = useState('');
  const [savingPurchase, setSavingPurchase] = useState(false);
  // Which PO's "Mark Received" is currently in flight — guards against a double-click opening
  // two FIFO stock batches for the same purchase order. Only the clicked order's own button
  // needs to disable, so this is one id rather than a page-wide saving flag.
  const [receivingPoId, setReceivingPoId] = useState<string | null>(null);
  const [supplierName, setSupplierName] = useState('');
  const [billDate, setBillDate] = useState('');
  const [taxIncluded, setTaxIncluded] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayIso());
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('unpaid');
  const [amountPaid, setAmountPaid] = useState(0);
  const [lines, setLines] = useState<POLine[]>([]);

  // View-only state: which slice of the already-loaded orders the table paints.
  const [orderSearch, setOrderSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all');
  const [page, setPage] = useState(1);

  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [confirmingImport, setConfirmingImport] = useState(false);
  // Line index -> the part the owner linked it to, or NEW_PART for "keep this separate".
  // Only suggested (not exact) matches ever need an entry here.
  const [importLinks, setImportLinks] = useState<Record<number, string>>({});
  // Whether this invoice has been paid, asked the same way the manual purchase form asks it.
  // It used to be hardcoded to zero here, so a purchase recorded from a file was always filed as
  // unpaid credit — adding the full amount to the supplier's balance even when it was settled on
  // the spot, with no way to say so short of editing the order afterwards.
  const [importPaymentStatus, setImportPaymentStatus] = useState<PaymentStatus>('unpaid');
  const [importAmountPaid, setImportAmountPaid] = useState(0);
  // Paying one specific purchase. Until now the only way to pay a supplier was from the
  // Suppliers screen, which spread the money across their oldest unpaid orders automatically —
  // there was no way to say "this invoice is settled".
  const [payingOrder, setPayingOrder] = useState<PurchaseOrder | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  // Whether a purchase was paid by cheque, and the cheque's details — one choice per payment screen.
  const [purchaseMoney, setPurchaseMoney] = useState<MoneyChoice | null>(null);
  const [importMoney, setImportMoney] = useState<MoneyChoice | null>(null);
  const [payMoney, setPayMoney] = useState<MoneyChoice | null>(null);
  const [payError, setPayError] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);
  const [returningOrder, setReturningOrder] = useState<PurchaseOrder | null>(null);
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({});
  const [returnNote, setReturnNote] = useState('');
  const [returnError, setReturnError] = useState('');
  const [savingReturn, setSavingReturn] = useState(false);
  const [returnableQtyByPoItemId, setReturnableQtyByPoItemId] = useState<Record<string, number> | null>(null);
  const [loadingReturnAvailability, setLoadingReturnAvailability] = useState(false);

  const total = lines.reduce((sum, line) => sum + line.quantity * line.unit_price, 0);
  // Same rule as everywhere else money is taken in — see lib/invoice-totals.ts.
  const paidAmount = amountReceived(paymentStatus, total, amountPaid);
  const rememberedNames = importPreview ? rememberedNamesFor(supplierPartNames, importPreview.supplier) : undefined;
  // Each line at its cost with GST (the owner's choice: a part's cost includes the GST paid), which
  // is what is compared with a part's cost, put into stock and added up (lib/purchase-gst.ts).
  const supplierRates = importPreview ? withGstCosts(importPreview.lines, {...importPreview.gst, separateFreight: 0}) : [];
  const importCostedLines = importPreview ? withGstCosts(importPreview.lines, importPreview.gst) : [];
  const importGstTotals = billGstTotals(importPreview?.lines ?? [], importPreview?.gst ?? { percent: 0, pricesInclude: false });
  const importReviews = importPreview ? reviewImportedLines(importCostedLines, products, importLinks, rememberedNames) : [];
  /** "Pick from my parts" on a bill line: links it to the part chosen in the picker. */
  const pickImportPart = (index: number, label: string) => {
    const product = products.find((each) => labelOf(each) === label);
    if (product) setImportLinks((current) => ({ ...current, [index]: product.id }));
  };
  // Lines unticked on the review screen are left off the purchase: nothing below counts them.
  const includedReviews = importReviews.filter((_, index) => !importPreview?.lines[index]?.skip);
  const importIncludedCount = importPreview ? importPreview.lines.filter((line) => !line.skip).length : 0;
  const importWarningCount = includedReviews.reduce((count, review) => count + review.warnings.length + review.conflicts.length, 0);
  const importNewPartCount = includedReviews.filter((review) => !review.matchedProduct && !review.needsDecision).length;
  const importUndecidedCount = includedReviews.filter((review) => review.needsDecision).length;
  const importFillCount = includedReviews.reduce((count, review) => count + review.fills.length, 0);
  const importPriceChangeCount = includedReviews.filter((review) => review.costDifferencePercent !== null && Math.abs(review.costDifferencePercent) >= 5).length;
  const importHasInvalidLine = importPreview?.lines.some((line) => !line.skip && (!line.description.trim() || !Number.isFinite(line.quantity) || line.quantity <= 0 || !Number.isFinite(line.unit_price) || line.unit_price <= 0)) ?? false;
  const returnableItems = returningOrder ? poItems.filter((item) => item.po_id === returningOrder.id) : [];
  const selectedReturnLines = returnableItems
    .map((item) => ({ item, qty: Number(returnQuantities[item.id] ?? 0) }))
    .filter(({ qty }) => Number.isFinite(qty) && qty > 0);
  const returnTotal = selectedReturnLines.reduce((sum, { item, qty }) => sum + qty * Number(item.supplier_unit_cost ?? item.unit_cost), 0);
  const hasInvalidReturnQuantity = selectedReturnLines.some(({ item, qty }) => qty > Number(returnableQtyByPoItemId?.[item.id] ?? 0));

  const openPurchaseModal = () => {
    setSupplierName('');
    setPurchaseDate(todayIso());
    setBillDate('');
    setTaxIncluded('');
    // Cleared on purpose: carrying the last bill number into the next purchase would be refused as
    // a duplicate, and a stale number left in the box is worse than an empty one.
    setSupplierInvoiceNo('');
    setPaymentStatus('unpaid');
    setAmountPaid(0);
    setLines([]);
    setImportError('');
    setPurchaseError('');
    setShowPurchaseModal(true);
  };

  // Arriving from the Day Book's Record tiles opens the purchase form straight away, and saving
  // brings the owner back to the Day Book, where the new purchase is already listed.
  const { finishEntry } = useEntryIntent(PURCHASE_ENTRY_KINDS, () => {
    openPurchaseModal();
    // Arrived from Stock Planning's "Draft purchase": fill in the supplier and the parts to order.
    try {
      const saved = sessionStorage.getItem(PURCHASE_DRAFT_KEY);
      sessionStorage.removeItem(PURCHASE_DRAFT_KEY);
      const draft = saved ? (JSON.parse(saved) as PurchaseDraft) : null;
      if (draft && draft.companyId === activeCompany?.id && Array.isArray(draft.lines)) {
        setSupplierName(draft.supplier);
        setLines(draft.lines.map((line) => ({ description: String(line.description), quantity: Number(line.quantity) || 1, unit_price: Number(line.unit_price) || 0 })));
      }
    } catch {
      // Nothing to fill in: the purchase opens empty, as it always did.
    }
  });

  const openReturnModal = async (order: PurchaseOrder) => {
    const originalLines = poItems.filter((item) => item.po_id === order.id);
    setReturningOrder(order);
    setReturnQuantities(Object.fromEntries(originalLines.map((item) => [item.id, 0])));
    setReturnNote('');
    setReturnError(originalLines.length === 0 ? 'No item lines are available for this purchase, so it cannot be returned safely.' : '');
    setReturnableQtyByPoItemId(null);
    if (!activeCompany || originalLines.length === 0) return;
    setLoadingReturnAvailability(true);
    try {
      const availability = await getReturnablePurchaseItems(activeCompany.id, order.id);
      setReturnableQtyByPoItemId(Object.fromEntries(availability.map((line) => [line.po_item_id, Number(line.returnable_qty)])));
    } catch (error) {
      setReturnError(error instanceof Error ? error.message : 'Could not check return availability. Nothing can be returned until this is resolved.');
    } finally {
      setLoadingReturnAvailability(false);
    }
  };

  const updateReturnQuantity = (poItemId: string, value: string) => {
    const qty = value === '' ? 0 : Number(value);
    setReturnQuantities((current) => ({ ...current, [poItemId]: qty }));
  };

  const submitPurchaseReturn = async () => {
    if (!returningOrder || !activeCompany) return;
    if (selectedReturnLines.length === 0) {
      setReturnError('Choose a quantity to return for at least one item.');
      return;
    }
    if (hasInvalidReturnQuantity) {
      setReturnError('A return quantity cannot exceed the quantity still available from this purchase.');
      return;
    }
    const supplier = suppliers.find((row) => row.name.trim().toLowerCase() === returningOrder.supplier.trim().toLowerCase());
    if (!supplier) {
      setReturnError(`Cannot find ${returningOrder.supplier} in the supplier directory. Add or correct the supplier before returning stock.`);
      return;
    }
    if (!window.confirm(`Record this supplier return for ₹${returnTotal.toLocaleString()}? Stock will go down and the supplier payable will decrease in the same transaction.`)) return;

    setReturnError('');
    setSavingReturn(true);
    try {
      const result = await recordPurchaseReturn({
        companyId: activeCompany.id,
        poId: returningOrder.id,
        supplierId: supplier.id,
        lines: selectedReturnLines.map(({ item, qty }) => ({ poItemId: item.id, qty })),
        note: returnNote,
      });
      await Promise.all([reloadPurchaseOrders(), reloadPoItems(), reloadGrns(), reloadSuppliers(), reloadProducts(), reloadSupplierReturns()]);
      const returnNumber = typeof result.return_number === 'string' ? ` (${result.return_number})` : '';
      setFeedback(`${returningOrder.id}: supplier return of ₹${returnTotal.toLocaleString()} recorded${returnNumber}. Stock and supplier balance were updated together.`);
      setReturningOrder(null);
    } catch (error) {
      setReturnError(error instanceof Error ? error.message : 'Could not record this supplier return. Nothing was changed.');
    } finally {
      setSavingReturn(false);
    }
  };

  // What this supplier last charged for each part — the question actually being asked whenever a
  // cost is typed, and the only way a supplier quietly raising a rate is visible at this desk.
  // Built from orders already loaded for the list, so it costs no extra fetch.
  // Products by id, so what a supplier last charged for a part is still found after the part is
  // renamed or given its real number. See currentIdentity in lib/trade-history.ts.
  const productsById = useMemo(() => indexProductsById(products), [products]);
  const lastPaid = useMemo(
    () => buildLastPaidIndex(supplierName, purchaseOrders, poItems.map((item) => currentIdentity(item, productsById))),
    [supplierName, purchaseOrders, poItems, productsById]
  );


  const updateLine = (index: number, patch: Partial<POLine>) => {
    setLines((current) => current.map((line, i) => (i === index ? { ...line, ...patch } : line)));
  };

  const updateImportedLine = (index: number, patch: Partial<ImportedLine>) => {
    setImportPreview((current) => current
      ? { ...current, lines: current.lines.map((line, i) => (i === index ? { ...line, ...patch } : line)) }
      : null);
  };

  /** The supplier a purchase is for: the one already listed under that name, or a new one. A
   *  scanned bill's phone, email and GSTIN go on a new supplier, and fill in an existing one's
   *  blanks (lib/supplier-contact.ts); nothing already typed is replaced. */
  async function resolveSupplier(name: string, gstin?: string, contact: { phone?: string; email?: string } = {}): Promise<Supplier & { filled?: string[] }> {
    const existing = suppliers.find((s) => s.name.toLowerCase() === name.trim().toLowerCase());
    if (existing) {
      const fills = contactFills(existing, { ...contact, gstin });
      if (Object.keys(fills).length === 0) return existing;
      try {
        await updateSupplier(existing.id, fills, { reload: false });
        return { ...existing, ...fills, filled: Object.keys(fills) };
      } catch (error) {
        console.error(`Could not fill in ${existing.name}'s details:`, error);
        return existing;
      }
    }
    return createSupplier({ name: name.trim(), category: '', phone: contact.phone?.trim() ?? '', email: contact.email?.trim() ?? '', gstin: gstin?.trim() ?? '', terms: 30, balance: 0 }) as Promise<Supplier>;
  }

  /** Matches a typed line description against an existing part; if nothing matches, auto-creates
   *  a new Inventory item from it — same pattern as resolveSupplier above, so buying a brand-new
   *  part works the first time instead of silently doing nothing because nothing matched.
   *
   *  knownProducts is a local, caller-owned list (seeded from `products`, mutated in place as new
   *  parts get created) rather than reading `products` directly — two things this fixes at once:
   *  1. Speed: creating a part through the hook's own `create()` reloads the *entire* products
   *     table after every single call. A 14-line invoice import was doing that 14 times in a row —
   *     each one slower than the last as Inventory grows — which is what made recording a purchase
   *     feel painfully slow. This uses a direct, unwrapped POST instead; the caller reloads once,
   *     after the whole batch, not per item.
   *  2. Correctness: `products` from the hook is a React value captured once when this function
   *     started running — it never updates mid-loop no matter how many items get created before
   *     it. Multiple genuinely-new items in the *same* purchase could all compute the same
   *     `products.length`-based fallback part number and collide (this is what produced several
   *     real items all sharing "SP-235" after one multi-line invoice import). knownProducts is
   *     grown after every creation, so each subsequent item in the same batch sees the ones before it.
   *
   *  splitOnDash controls whether a " - " in the description is treated as an already-formatted
   *  "part number - name" pair (matching the po-part-options datalist's own `${part_number} -
   *  ${name}` convention, so typing/picking a new part in that same shape works as expected).
   *  Only safe for manually-typed descriptions — pass false for AI-scanned invoice text, which is
   *  plain natural-language and can contain " - " for unrelated reasons (e.g. "LOADER CUTTER KIT
   *  - JCB", where JCB is a brand, not a part number). Splitting there mangled real line items
   *  into a part "number" like "PIN" named "12400" instead of one part named "PIN - 12400". */
  async function resolveProduct(description: string, unitCost: number, knownProducts: Product[], splitOnDash = true, source?: ImportedLine, forceNew = false): Promise<Product | null> {
    const trimmed = description.trim();
    if (!trimmed) return null;
    const knownLabel = partLabeler(knownProducts);
    const existing = forceNew ? undefined : knownProducts.find((p) => knownLabel(p) === trimmed);
    if (existing) return existing;

    const separatorIndex = splitOnDash ? trimmed.indexOf(' - ') : -1;
    // A part number printed on the document beats the " - " convention: it is the real code, and
    // recording it now is what lets the next invoice recognise this part.
    const documentPartNumber = (source?.part_number ?? '').trim();
    const partNumber = documentPartNumber
      || (separatorIndex > 0 ? trimmed.slice(0, separatorIndex).trim() : '');
    const name = separatorIndex > 0 && !documentPartNumber ? trimmed.slice(separatorIndex + 3).trim() : trimmed;

    // A scanned bill that prints an item only as a supplier's code (KRISHNA HYDRAULICS' NOK seal kits:
    // "JCB-3DX-2021-22-STAB-400/03292-045-065-PR") would make a part named by that code. Read with the
    // JCB price list in Parts Lookup it becomes "Stabilizer Seal Kit (3DX 2021-22)", part number
    // 400/03292, with the code kept as an other number (lib/supplier-code-name.ts).
    const codeOnly = source && looksLikeCodeOnly(name) && (!documentPartNumber || partKey(documentPartNumber) === partKey(name))
      ? (documentPartNumber || name) : '';
    const jcbNumber = codeOnly ? jcbNumberIn(codeOnly) : null;
    const readable = codeOnly && jcbNumber
      ? nameFromSupplierCode(codeOnly, await referenceFor(activeCompany?.id ?? '', jcbNumber))
      : null;

    // A code already on the shelf means this IS that part, whatever the supplier called it on this
    // document. Reusing it is the whole point of a part number; creating a second part with the
    // same code is how five different things ended up sharing SP-239.
    // Its other numbers count as well. When one number is kept in several brands, the brand on the
    // document decides which; a brand not yet stocked under that number becomes a new item of its
    // own, because each brand keeps its own stock and cost.
    // Unless the owner said on the review screen that this is a part not on file yet, such as a new
    // brand of a number already stocked: then it is made, whatever shares its number.
    for (const number of partNumber && !forceNew ? [partNumber, readable?.partNumber ?? ''].filter(Boolean) : []) {
      const sameCode = knownProducts.filter((p) => hasNumber(p, number));
      const documentBrand = brandKey(source?.brand);
      const match = documentBrand
        // A part with no brand recorded is taken to be this one rather than made twice.
        ? sameCode.find((p) => brandKey(p.brand) === documentBrand) ?? sameCode.find((p) => !brandKey(p.brand))
        : sameCode[0];
      if (match) return match;
    }

    // Blank part number means "give it one": the database picks the next free code for this
    // company inside the same transaction. This used to be `SP-` + the length of the list the
    // browser had loaded, which collides with any code already in use.
    const created = await createPart({
      companyId: activeCompany?.id ?? '',
      product: {
        part_number: readable?.partNumber ?? partNumber,
        ...(readable && codeOnly !== readable.partNumber ? { other_numbers: [codeOnly] } : {}),
        oem_number: (source?.oem_number ?? '').trim(),
        hsn_code: (source?.hsn_code ?? '').trim(),
        name: readable?.name || name || trimmed,
        brand: (source?.brand ?? '').trim(),
        category: readable?.sealKit ? 'Seals' : '',
        compatibility: readable?.fits ?? '',
        // Sale price starts equal to cost (0% margin) rather than a guessed markup — an honest
        // placeholder that's obviously not final, editable in Inventory once a real price is set.
        mrp: unitCost,
        sale_price: unitCost,
        min_stock: 0,
        location: '',
      },
      // Nothing is on the shelf yet: the goods are booked in by the purchase itself, which opens
      // the batch at the price actually paid.
      openingQty: 0,
      openingCost: unitCost,
    }) as unknown as Product;
    knownProducts.push(created);
    return created;
  }

  const recordPurchase = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeCompany) return;
    setPurchaseError('');
    setSavingPurchase(true);
    try {
      const supplierRow = await resolveSupplier(supplierName);
      const paid = paidAmount;

      const knownProducts = [...products];
      const items = [];
      for (const line of lines) {
        if (!line.description.trim()) continue;
        const matchedProduct = await resolveProduct(line.description, line.unit_price, knownProducts);
        items.push({
          product_id: matchedProduct?.id ?? null,
          part_number: matchedProduct?.part_number ?? '',
          name: matchedProduct?.name ?? line.description,
          qty: line.quantity,
          unit_cost: line.unit_price,
          line_total: line.quantity * line.unit_price,
        });
      }

      // Atomic on the database side (jde_save_purchase): PO header, line items, GRN, FIFO stock
      // layers, and the supplier balance all land as one transaction — a failure partway through
      // leaves nothing half-done. Supplier/product auto-creation above stays a separate step (each
      // already a single atomic insert on its own). The PO/GRN id is generated inside the function
      // itself and read back from the result — not guessed client-side — since id is globally
      // unique across every company, not just the ones this browser has loaded.
      const po = await savePurchase({
        companyId: activeCompany.id,
        supplierId: supplierRow.id,
        supplierName: supplierRow.name,
        date: purchaseDate,
        receivedAt: new Date().toLocaleString('en-IN'),
        items,
        total,
        paid,
        status: 'received',
        supplierInvoiceNo,
        supplierInvoiceDate: billDate || null,
        gstAmount: taxIncluded ? Number(taxIncluded) : undefined,
        money: purchaseMoney,
      });

      await Promise.all([reloadPurchaseOrders(), reloadPoItems(), reloadGrns(), reloadSuppliers(), reloadProducts(), reloadSupplierReturns()]);

      setShowPurchaseModal(false);
      setFeedback(`${po.id} recorded — ${items.length} item(s) added to stock from ${supplierRow.name}.`);
      setActiveTab('purchases');
      finishEntry();
    } catch (error) {
      setPurchaseError(error instanceof Error ? error.message : 'Failed to record this purchase — please check Purchases and Stock before retrying.');
    } finally {
      setSavingPurchase(false);
    }
  };

  const markReceived = async (poId: string) => {
    const order = purchaseOrders.find((po) => po.id === poId);
    if (!order || !activeCompany || receivingPoId) return;
    setFeedback('');
    setImportError('');
    setReceivingPoId(poId);
    try {
      // This is a pre-existing pending order created before per-purchase stock tracking existed —
      // its amount is presumed already reflected in the supplier's balance, so only stock catches
      // up here (atomic on the database side via jde_receive_purchase_stock: GRN + FIFO stock
      // layers + status together). The GRN id is generated inside the function itself, same
      // reasoning as savePurchase above.
      await receivePurchaseStock({
        companyId: activeCompany.id,
        poId,
        supplierName: order.supplier,
        receivedAt: new Date().toLocaleString('en-IN'),
        items: poItems
          .filter((item) => item.po_id === poId)
          .map((item) => ({ product_id: item.product_id, qty: item.qty, unit_cost: item.unit_cost })),
      });
      await Promise.all([reloadPurchaseOrders(), reloadGrns(), reloadProducts()]);
      setFeedback(`${poId} marked received and added to stock.`);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : `Failed to mark ${poId} received.`);
    } finally {
      setReceivingPoId(null);
    }
  };

  const openPaymentModal = (po: PurchaseOrder) => {
    setPaymentRef(crypto.randomUUID());
    setPayMoney(null);
    setPayingOrder(po);
    // Defaults to settling it in full, which is what "mark this as paid" usually means — still
    // editable for a part payment.
    setPayAmount(purchaseDue(po));
    setPayError('');
  };

  const submitPayment = async (event: FormEvent) => {
    event.preventDefault();
    if (!payingOrder || !activeCompany || savingPayment) return;
    setPayError('');
    setSavingPayment(true);
    try {
      // The order's paid amount and the supplier's balance move together inside one database
      // transaction, and how much is still owing is decided there — this figure is only a
      // request. An over-payment or a double submit comes back as a message, not a wrong balance.
      await recordPurchasePayment({ companyId: activeCompany.id, poId: payingOrder.id, reference: paymentRef, amount: payAmount, money: payMoney });
      await Promise.all([reloadPurchaseOrders(), reloadSuppliers()]);
      setFeedback(`₹${money(payAmount)} payment recorded against ${payingOrder.id}.`);
      setPayingOrder(null);
    } catch (error) {
      setPayError(error instanceof Error ? error.message : 'Failed to record this payment.');
    } finally {
      setSavingPayment(false);
    }
  };

  const guessSupplierFromText = (text: string | undefined | null): string | undefined => {
    if (!text) return undefined;
    const guess = text.toLowerCase();
    const matched = supplierOptions.find((s) => s.toLowerCase().includes(guess) || guess.includes(s.toLowerCase()));
    return matched ?? cleanedGuess(text) ?? undefined;
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImportError('');
    setFeedback('');
    setImportPreview(null);
    setImportLinks({});
    setImportPaymentStatus('unpaid');
    setImportAmountPaid(0);
    setImporting(true);
    try {
      if (isSpreadsheetFile(file)) {
        const imported = await parseSpreadsheetFile(file);
        if (imported.length === 0) {
          throw new Error('No rows with a recognizable description, quantity, or price column were found in this file.');
        }
        setImportPreview({ fileName: file.name, lines: imported.map((line) => ({ ...line, hsn_code: cleanHsnCode(line.hsn_code) })), supplier: guessSupplierFromText(file.name) ?? '', supplierGstin: '', supplierPhone: '', supplierEmail: '', supplierInvoiceNo: '', fileHash: null, gst: { percent: 0, pricesInclude: false }, billTotal: null });
      } else if (isScannableFile(file)) {
        // Content-based, not filename-based, so the exact same invoice can't be scanned or
        // recorded twice even under a renamed/re-saved copy — checked server-side before this
        // spends an AI call, and again (as a hard guarantee) when the purchase is actually saved.
        // Hashed from the ORIGINAL file, before any resizing, so the identity of the document
        // does not change just because the browser shrank the copy it uploads.
        const fileHash = await hashFile(file);

        // A photo straight off a phone is 3-10MB, which becomes 4-13MB once base64-encoded into
        // this JSON body — past the platform's ~4.5MB request ceiling. Such a request is rejected
        // before it ever reaches the ERP, which is why this failed with nothing in the server
        // logs to explain it. Shrinking it in the browser is the only fix available; the limit is
        // not ours to raise. Confirmed against production: a 1MB body is accepted, a 6MB one is
        // refused outright.
        let base64: string;
        let mimeType: string;
        // A PDF is also sent as pictures of its pages, so the backup AIs can read it when Google
        // is busy (lib/scan-pages.ts). The PDF itself is what is kept as the bill.
        let pages: PageImage[] = [];
        if (file.type === 'application/pdf') {
          // A PDF can't be redrawn through a canvas the way an image can, so there is nothing to
          // shrink — say so plainly instead of letting it fail with an unexplained error.
          if (file.size > 4_000_000) {
            throw new Error(
              'This PDF is too large to scan (over 4MB). Save or export it at a smaller size, or take a photo of the invoice and scan that instead.'
            );
          }
          base64 = await fileToBase64(file);
          mimeType = file.type;
          pages = await pdfPageImages(file, base64.length);
        } else {
          ({ base64, mimeType } = await resizeImageForUpload(file, { maxDimension: DOCUMENT_SCAN_DIMENSION }));
        }

        const res = await fetch('/api/purchases/import-scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ base64, mimeType, pages, fileHash, fileName: file.name, companyId: activeCompany?.id }),
        });
        const data = (await parseJsonOrThrow(res, 'Failed to scan document.')) as { items?: unknown; supplier_name?: string; supplier_gstin?: string; supplier_phone?: string; supplier_email?: string; supplier_invoice_no?: string; buyer_name?: string; printed_gst?: number; po_date?: string; bill_gst_percent?: unknown; prices_include_gst?: unknown; bill_total?: unknown; bill_discount?: unknown; other_charges?: unknown };

        // HSN codes as digits only ("8431.49.90" → 84314990), so they are saved the way GST wants.
        const items: ImportedLine[] = Array.isArray(data.items) ? (data.items as ImportedLine[]).map((line) => ({ ...line, hsn_code: cleanHsnCode(line.hsn_code), gst_percent: cleanGstPercent(line.gst_percent), discount_percent: scannedLineDiscount(line) })) : [];
        const printedTotal = Number(data.bill_total);
        if (items.length === 0) {
          throw new Error('No line items could be read from this document.');
        }
        setImportPreview({
          fileName: file.name,
          lines: items,
          supplier: guessSupplierFromText(data.supplier_name) ?? '',
          supplierGstin: typeof data.supplier_gstin === 'string' ? data.supplier_gstin : '',
          supplierPhone: cleanScannedPhone(data.supplier_phone),
          supplierEmail: cleanScannedEmail(data.supplier_email),
          buyerName: data.buyer_name?.trim(),
          printedGst: typeof data.printed_gst === 'number' ? String(data.printed_gst) : '',
          supplierDate: data.po_date && isChequeDate(data.po_date) ? data.po_date : '',
          supplierInvoiceNo: typeof data.supplier_invoice_no === 'string' ? data.supplier_invoice_no.trim() : '',
          fileHash,
          // The GST the bill charges, and whether its rates include it (lib/purchase-gst.ts).
          gst: scannedBillGst({ ...data, items }),
          billTotal: Number.isFinite(printedTotal) && printedTotal > 0 ? printedTotal : null,
        });
      } else {
        throw new Error('Unsupported file type. Upload a CSV/Excel file, or a PDF/photo of a supplier document.');
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to read the file.');
    } finally {
      setImporting(false);
    }
  };

  const confirmImportedPO = async () => {
    if (!importPreview || !importPreview.supplier.trim() || !activeCompany) return;
    setImportError('');
    if (importHasInvalidLine) {
      setImportError('Fix every highlighted row before recording: each item needs a description, quantity, and unit cost greater than zero.');
      return;
    }
    if (importIncludedCount === 0) {
      setImportError('Tick at least one item to add.');
      return;
    }
    if (importPreview.buyerName && importPreview.buyerName.toLowerCase() !== activeCompany.name.trim().toLowerCase()
      && !window.confirm('The bill names ' + importPreview.buyerName + ' as buyer. Confirm this belongs to ' + activeCompany.name + '.')) return;
    if (Math.abs(Number(importPreview.adjustment || 0)) > 2 || importedPreviewTotal <= 0) {
      setImportError('Check the line amounts. Only rounding differences up to ₹2 can be adjusted.'); return;
    }
    if (importPreview.billTotal && Math.abs(importedPreviewTotal - importPreview.billTotal) >= .005 &&
      !window.confirm('The selected lines differ from the printed bill. Save only these lines for ₹' + money(importedPreviewTotal) + '?')) return;
    setConfirmingImport(true);
    try {
      const supplierRow = await resolveSupplier(importPreview.supplier, importPreview.supplierGstin, { phone: importPreview.supplierPhone, email: importPreview.supplierEmail });
      // The total with GST: what the bill asks for, and what is owed to the supplier.
      const importedTotal = importedPreviewTotal;

      const knownProducts = [...products];
      const items = [];
      // Field updates are collected here and applied only after the purchase itself is safely
      // recorded — enriching a part for a purchase that then failed to save would be a lie.
      const enrichments: { product: MatchableProduct; fills: Record<string, string | number | string[]> }[] = [];

      for (const [index, line] of importPreview.lines.entries()) {
        if (line.skip || !line.description.trim()) continue;

        // Whatever the review screen concluded — an identifier match, the owner's own Link
        // decision, or nothing — is what gets recorded. Only genuinely unmatched lines create a
        // new part, and that new part now carries the document's real identifiers.
        const review = importReviews[index];
        // This line at its cost with GST: what goes into stock and onto a new part.
        const costed = importCostedLines[index] ?? line;
        const matchedProduct = review?.matchedProduct
          // false: this description is raw AI-scanned invoice text, not a manually-typed
          // "part number - name" pair — see resolveProduct's own comment for why that matters.
          ?? await resolveProduct(line.description, costed.unit_price, knownProducts, false, costed, importLinks[index] === NEW_PART);

        if (review?.matchedProduct) {
          const plan = planFieldUpdates(costed, review.matchedProduct);
          if (Object.keys(plan.fills).length) enrichments.push({ product: review.matchedProduct, fills: plan.fills });
        }

        items.push({
          product_id: matchedProduct?.id ?? null,
          part_number: matchedProduct?.part_number ?? '',
          name: matchedProduct?.name ?? line.description,
          qty: line.quantity,
          supplier_unit_cost: supplierRates[index].unit_price,
          unit_cost: costed.unit_price,
          line_total: Math.round(line.quantity * costed.unit_price * 100) / 100,
        });
      }

      const po = await savePurchase({
        companyId: activeCompany.id,
        supplierId: supplierRow.id,
        supplierName: supplierRow.name,
        date: todayIso(),
        receivedAt: new Date().toLocaleString('en-IN'),
        items,
        total: importedTotal,
        paid: importPaidAmount,
        status: 'received',
        sourceFileHash: importPreview.fileHash,
        supplierInvoiceDate: importPreview.supplierDate || null,
        supplierInvoiceNo: importPreview.supplierInvoiceNo,
        money: importMoney,
        // Recorded on the purchase for the GST return, though the costs above already include it.
        gstRate: purchaseGstRate(importPreview.lines, importPreview.gst),
        gstAmount: importPreview.printedGst ? Number(importPreview.printedGst) : importGstTotals.gst,
      });

      // The purchase is now safely recorded, so fill in what this document taught us about parts
      // already on file. Deliberately not fatal: a part that keeps a blank brand is a cosmetic
      // loss, and undoing a recorded purchase over one would be far worse. Failures are counted
      // and reported rather than thrown.
      let enriched = 0;
      let enrichFailures = 0;
      for (const { product, fills } of enrichments) {
        try {
          const res = await fetch(`/api/local/products/${product.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(fills),
          });
          if (!res.ok) throw new Error(String(res.status));
          enriched += 1;
        } catch (error) {
          enrichFailures += 1;
          console.error(`Could not fill in details for part ${product.part_number}:`, error);
        }
      }

      // Lines linked by hand teach the ERP this supplier's name for the part, so their next bill
      // matches it by itself. Not fatal: the purchase is already recorded.
      let remembered = 0;
      for (const [index, line] of importPreview.lines.entries()) {
        if (line.skip) continue;
        const productId = importLinks[index];
        const key = supplierNameKey(line.description);
        if (!productId || productId === NEW_PART || !key) continue;
        const existing = supplierPartNames.find((row) => normalizeImportText(row.supplier) === normalizeImportText(supplierRow.name) && row.name_key === key);
        try {
          if (existing && existing.product_id !== productId) await updateSupplierPartName(existing.id, { product_id: productId, supplier_text: line.description.trim().slice(0, 300) });
          else if (!existing) await createSupplierPartName({ supplier: supplierRow.name, name_key: key, supplier_text: line.description.trim().slice(0, 300), product_id: productId });
          if (!existing || existing.product_id !== productId) remembered += 1;
        } catch (error) {
          console.error(`Could not remember ${supplierRow.name}'s name "${line.description}":`, error);
        }
      }

      await Promise.all([reloadPurchaseOrders(), reloadPoItems(), reloadGrns(), reloadSuppliers(), reloadProducts(), reloadSupplierReturns()]);

      const enrichedNote = enriched > 0 ? ` Filled in missing details on ${enriched} existing part${enriched === 1 ? '' : 's'}.` : '';
      const failureNote = enrichFailures > 0 ? ` ${enrichFailures} part${enrichFailures === 1 ? '' : 's'} could not be updated — check them in Stock.` : '';
      const contactLabels: Record<string, string> = { phone: 'phone', email: 'email', gstin: 'GSTIN' };
      const filledLabels = (supplierRow.filled ?? []).map((key) => contactLabels[key] ?? key);
      const filledText = filledLabels.length > 1 ? `${filledLabels.slice(0, -1).join(', ')} and ${filledLabels[filledLabels.length - 1]}` : filledLabels[0] ?? '';
      const contactNote = filledText ? ` Added ${filledText} to ${supplierRow.name} from the bill.` : '';
      const rememberedNote = remembered > 0 ? ` Remembered ${supplierRow.name}'s name for ${remembered} part${remembered === 1 ? '' : 's'}, so their next bill matches by itself.` : '';
      const leftOff = importPreview.lines.length - importIncludedCount;
      const leftOffNote = leftOff > 0 ? ` ${leftOff} item${leftOff === 1 ? '' : 's'} on the bill left off, as you chose.` : '';
      const shownTax = Number(importPreview.printedGst || importGstTotals.gst);
      const gstNote = shownTax > 0 ? ` (including ₹${shownTax.toLocaleString('en-IN')} GST)` : '';
      const freightNote = importGstTotals.separateFreight > 0 ? ` ₹${importGstTotals.separateFreight.toLocaleString('en-IN')} freight paid separately was added to the parts' cost, not to what you owe ${supplierRow.name}.` : '';
      setFeedback(`${po.id} recorded from ${importPreview.fileName} — ${items.length} item(s), ₹${importedTotal.toLocaleString('en-IN')}${gstNote} from ${supplierRow.name}.${freightNote}${leftOffNote}${enrichedNote}${contactNote}${rememberedNote}${failureNote}`);
      setImportPreview(null);
      setImportLinks({});
      setActiveTab('purchases');
      finishEntry();
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Failed to record this purchase — please check Purchases and Stock before retrying.');
    } finally {
      setConfirmingImport(false);
    }
  };

  /* ── Headline figures. Every one of them is summed from the purchase orders this page has
        already loaded; nothing here is estimated, projected or carried over from anywhere else.
        There is no month-on-month delta and no trend line because these records hold no
        comparable prior period — an invented one would be worse than none. ───────────────── */
  const orderBalanceOf = (po: PurchaseOrder) => purchaseDue(po);
  const isReceived = (po: PurchaseOrder) => po.status === 'received';

  const totalPurchased = purchaseOrders.reduce((sum, po) => sum + Number(po.total || 0), 0);
  const totalPaidToSuppliers = purchaseOrders.reduce((sum, po) => sum + Number(po.paid || 0), 0);
  // Only balances still owing are added up — netting an overpaid order against an unpaid one
  // would report less payable than the supplier is actually waiting on.
  const payable = purchaseOrders.reduce((sum, po) => sum + Math.max(0, orderBalanceOf(po)), 0);
  const unpaidOrders = purchaseOrders.filter((po) => orderBalanceOf(po) > 0);
  const pendingOrders = purchaseOrders.filter((po) => !isReceived(po));
  const pendingValue = pendingOrders.reduce((sum, po) => sum + Number(po.total || 0), 0);

  // "Late" is only claimed for orders that actually carry a readable expected date. Orders with
  // no expected date are simply not counted — the page never guesses one.
  const todayKey = todayIso();
  const overdueOrders = pendingOrders.filter((po) => typeof po.expected === 'string' && ISO_DATE.test(po.expected) && po.expected < todayKey);

  const supplierNames = new Set(purchaseOrders.map((po) => po.supplier).filter(Boolean));
  const spendBySupplier = new Map<string, number>();
  for (const po of purchaseOrders) {
    if (!po.supplier) continue;
    spendBySupplier.set(po.supplier, (spendBySupplier.get(po.supplier) ?? 0) + Number(po.total || 0));
  }
  const topSupplier = Array.from(spendBySupplier.entries()).sort((a, b) => b[1] - a[1])[0];

  // The span this screen covers isn't a setting — it is simply the first and last dated order on
  // file. Rows whose date isn't a plain ISO date are left out rather than reinterpreted.
  const orderDates = purchaseOrders.map((po) => po.date).filter((date) => typeof date === 'string' && ISO_DATE.test(date)).sort();
  const dateRangeLabel = orderDates.length > 0 ? `${formatDay(orderDates[0])} – ${formatDay(orderDates[orderDates.length - 1])}` : null;

  // The headline figures, as one line under the title where four number boxes and a warning strip
  // used to be. What each box explained in small print is kept as the figure's hint.
  const summaryFacts: SummaryFact[] = purchaseOrders.length === 0 ? [] : [
    {
      value: String(purchaseOrders.length),
      label: purchaseOrders.length === 1 ? 'purchase' : 'purchases',
      hint: [
        supplierNames.size > 0 ? `From ${supplierNames.size} ${supplierNames.size === 1 ? 'supplier' : 'suppliers'}` : '',
        topSupplier ? `most from ${topSupplier[0]} (₹${wholeMoney(topSupplier[1])})` : '',
        dateRangeLabel ?? '',
      ].filter(Boolean).join(', '),
    },
    { value: `₹${wholeMoney(totalPurchased)}`, label: 'bought' },
    {
      value: `₹${wholeMoney(payable)}`,
      label: 'to pay',
      tone: payable > 0 ? 'warn' : 'good',
      hint: payable > 0
        ? `Still owing on ${unpaidOrders.length} of ${purchaseOrders.length} ${purchaseOrders.length === 1 ? 'order' : 'orders'}`
        : `₹${wholeMoney(totalPaidToSuppliers)} paid across every order on file`,
    },
    ...(pendingOrders.length > 0
      ? [{
          value: String(pendingOrders.length),
          label: 'not yet arrived',
          tone: overdueOrders.length > 0 ? 'bad' as const : 'warn' as const,
          hint: `${pendingOrders.length} ${pendingOrders.length === 1 ? 'order' : 'orders'} worth ₹${wholeMoney(pendingValue)} not yet marked received${overdueOrders.length > 0 ? `; ${overdueOrders.length} past the expected date` : ''}`,
        }]
      : []),
  ];

  /* ── Table view: search, status tabs, paging. All of it filters rows already in memory. ── */
  const searchTerm = orderSearch.trim().toLowerCase();
  const searchedOrders = searchTerm
    ? purchaseOrders.filter((po) =>
      String(po.id ?? '').toLowerCase().includes(searchTerm) ||
      String(po.supplier ?? '').toLowerCase().includes(searchTerm) ||
      String(po.date ?? '').toLowerCase().includes(searchTerm))
    : purchaseOrders;

  // Tab counts come from the search result rather than the whole ledger, so the number on a tab
  // is always exactly how many rows clicking it will show.
  const orderTabs: Array<{ key: OrderFilter; label: string; title: string; rows: PurchaseOrder[] }> = [
    { key: 'all', label: 'All', title: 'Purchase orders', rows: searchedOrders },
    { key: 'awaiting', label: 'Awaiting', title: 'Orders awaiting delivery', rows: searchedOrders.filter((po) => !isReceived(po)) },
    { key: 'unpaid', label: 'Unpaid', title: 'Orders with a balance owing', rows: searchedOrders.filter((po) => orderBalanceOf(po) > 0) },
    { key: 'received', label: 'Received', title: 'Orders received into stock', rows: searchedOrders.filter(isReceived) },
  ];
  const activeOrderTab = orderTabs.find((tab) => tab.key === orderFilter) ?? orderTabs[0];
  const visibleOrders = activeOrderTab.rows;

  // Paging is clamped rather than reset by an effect: the view lands on the new last page instead
  // of showing an empty table when the row count shrinks.
  const totalPages = Math.max(1, Math.ceil(visibleOrders.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const pagedOrders = visibleOrders.slice(pageStart, pageStart + PAGE_SIZE);

  // Footer row under the table — the same rows that are on screen, added up. Nothing off-page.
  const pageItems = pagedOrders.reduce((sum, po) => sum + Number(po.items || 0), 0);
  const pageTotal = pagedOrders.reduce((sum, po) => sum + Number(po.total || 0), 0);
  const pagePaid = pagedOrders.reduce((sum, po) => sum + Number(po.paid || 0), 0);


  const importedPreviewTotal = Math.round((importGstTotals.total + Number(importPreview?.adjustment || 0)) * 100) / 100;
  const importPaidAmount = amountReceived(importPaymentStatus, importedPreviewTotal, importAmountPaid);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Purchases</h1>
          {summaryFacts.length > 0
            ? <SummaryLine facts={summaryFacts} />
            : <p className="page-subtitle">Stock you bought. Stock and what you owe the supplier change as soon as it is saved.</p>}
        </div>
        <div className="flex gap-2">
          <label className="btn btn-secondary" style={{ cursor: importing ? 'not-allowed' : 'pointer' }} title="Read a supplier's bill from a photo, PDF or spreadsheet">
            <Upload size={16} /> {importing ? 'Reading the bill…' : 'Scan a bill'}
            <input type="file" accept={`${SPREADSHEET_ACCEPT},.pdf,image/*`} hidden disabled={importing} onChange={handleImportFile} />
          </label>
          <button className="btn btn-primary" onClick={openPurchaseModal}><Plus size={16} /> Buy stock</button>
        </div>
      </div>

      {feedback && <div className="alert alert-success mb-4" role="status">{feedback}</div>}
      {importError && <div className="alert alert-danger mb-4" role="alert">{importError}</div>}

      <div className="flex justify-between items-center gap-3 mb-6">
        <div className="tabs">
          <button className={`tab ${activeTab === 'purchases' ? 'active' : ''}`} onClick={() => setActiveTab('purchases')}>
            Purchases<span className="tab-count">{purchaseOrders.length}</span>
          </button>
          <button className={`tab ${activeTab === 'invoices' ? 'active' : ''}`} onClick={() => setActiveTab('invoices')}>Supplier Bills</button>
        </div>
        {dateRangeLabel && <span className="pager-info">Records on file: <strong>{dateRangeLabel}</strong></span>}
      </div>

      {activeTab === 'purchases' && <div className="table-wrap">
        <div className="tbl-toolbar">
          <div className="tbl-toolbar-title">
            <strong>{activeOrderTab.title}</strong>
            <small>Balance is what is still owed to the supplier on that order</small>
          </div>

          <div className="tabs" role="group" aria-label="Filter purchase orders">
            {orderTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                aria-pressed={orderFilter === tab.key}
                className={`tab${orderFilter === tab.key ? ' active' : ''}`}
                onClick={() => { setOrderFilter(tab.key); setPage(1); }}
              >
                {tab.label}<span className="tab-count">{tab.rows.length}</span>
              </button>
            ))}
          </div>

          <div className="tbl-tools">
            <div className="search-bar" style={{ minWidth: '220px' }}>
              <Search className="search-bar-icon" size={16} />
              <input
                type="text"
                placeholder="Search by purchase #, supplier or date..."
                value={orderSearch}
                onChange={(event) => { setOrderSearch(event.target.value); setPage(1); }}
              />
            </div>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
        <table className="erp-table">
          <thead><tr><th>Purchase #</th><th>Supplier</th><th>Date</th><th className="text-right">Items</th><th className="text-right">Total (₹)</th><th className="text-right">Paid (₹)</th><th className="text-right">Balance (₹)</th><th>Payment</th><th>Status</th><th className="text-center">Actions</th></tr></thead>
          <tbody>{pagedOrders.map((po) => {
            const balance = purchaseDue(po);
            const paymentBadge = balance === 0 && po.status === 'received' ? 'badge-success' : Number(po.paid) > 0 ? 'badge-warning' : 'badge-danger';
            const paymentLabel = balance === 0 && po.status === 'received' ? (Number(po.return_credit) > 0 ? 'SETTLED' : 'PAID') : Number(po.paid) > 0 ? 'PARTIAL' : 'UNPAID';
            // Share of this order that has actually been paid. An order with no total has no
            // meaningful share, so it gets the figure alone and no bar.
            const paidPercent = Number(po.total) > 0
              ? Math.max(0, Math.min(100, Math.round((Number(po.paid) / Number(po.total)) * 100)))
              : null;
            return <tr key={po.id}>
              <td><span className="pn-chip">{po.id}</span></td>
              <td style={{ fontWeight: 600 }}>{po.supplier}</td>
              <td className="text-muted">{formatDay(po.date)}</td>
              <td className="text-right">{po.items}</td>
              <td className="text-right font-semibold">₹{money(po.total)}</td>
              <td>
                <div className="qty-cell">
                  <strong className="text-success">₹{money(po.paid)}</strong>
                  {Number(po.return_credit) > 0 && <small>Returned ₹{money(Number(po.return_credit))}</small>}
                  {Number(po.return_credit) + Number(po.paid) > Number(po.total) &&
                    <small>Supplier credit ₹{money(Number(po.return_credit) + Number(po.paid) - Number(po.total))}</small>}
                  {paidPercent !== null && (
                    <div className={`meter${paidPercent === 0 ? ' meter--out' : paidPercent < 100 ? ' meter--low' : ''}`} aria-hidden="true">
                      <i style={{ width: `${paidPercent}%` }} />
                    </div>
                  )}
                </div>
              </td>
              <td className={`text-right ${balance > 0 ? 'text-danger font-semibold' : 'text-muted'}`}>₹{money(balance)}</td>
              <td><span className={`badge ${paymentBadge}`}>{paymentLabel}</span></td>
              <td>
                <span className={`badge ${po.status === 'received' ? 'badge-success' : 'badge-warning'}`}>
                  {po.status === 'received' ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                  {po.status.toUpperCase()}
                </span>
              </td>
              <td className="text-center">
                <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  {po.status !== 'received'
                    ? <button className="btn btn-secondary btn-sm" disabled={receivingPoId === po.id} onClick={() => markReceived(po.id)}><PackageCheck size={14} /> {receivingPoId === po.id ? 'Marking…' : 'Mark Received'}</button>
                    : <button className="btn btn-secondary btn-sm" onClick={() => openReturnModal(po)} title="Return some or all received items to this supplier"><Undo2 size={14} /> Return Items</button>}
                  {balance > 0 && (
                    <button className="btn btn-secondary btn-sm" onClick={() => openPaymentModal(po)} title={`Record a payment against ${po.id}`}><Wallet size={14} /> Record Payment</button>
                  )}
                  {activeCompanyId && (
                    <BillButton companyId={activeCompanyId} purchaseId={po.id} bill={bills[po.id]}
                      onAttached={(message) => { setFeedback(message); setBillsKey((key) => key + 1); }} />
                  )}
                </div>
              </td>
            </tr>;
          })}
          {pagedOrders.length === 0 && (
            <tr><td colSpan={10}><div className="empty-state"><div className="empty-state-icon"><Receipt size={22} /></div><p className="empty-state-title">{poLoading ? 'Loading purchases…' : purchaseOrders.length === 0 ? 'No purchases yet' : 'No purchases match this view'}</p><p className="empty-state-desc">{poLoading ? 'Fetching records for the active company.' : purchaseOrders.length === 0 ? 'Record your first purchase to get started.' : 'Try another search term or filter tab.'}</p></div></td></tr>
          )}
          </tbody>
          {pagedOrders.length > 0 && (
            <tfoot>
              <tr style={{ background: 'var(--panel)', borderTop: '1px solid var(--line-2)' }}>
                <td colSpan={3} className="text-muted">Total on this page</td>
                <td className="text-right font-semibold">{pageItems}</td>
                <td className="text-right font-semibold">₹{money(pageTotal)}</td>
                <td className="text-right font-semibold text-success">₹{money(pagePaid)}</td>
                <td className={`text-right font-semibold ${pageTotal - pagePaid > 0 ? 'text-danger' : 'text-muted'}`}>₹{money(pageTotal - pagePaid)}</td>
                <td colSpan={3} />
              </tr>
            </tfoot>
          )}
        </table>
        </div>

        {visibleOrders.length > 0 && (
          <div className="pager">
            <div className="pager-info">
              Showing <strong>{pageStart + 1}–{pageStart + pagedOrders.length}</strong> of <strong>{visibleOrders.length}</strong> {visibleOrders.length === 1 ? 'order' : 'orders'}
            </div>
            {totalPages > 1 && (
              <div className="pager-controls">
                <button type="button" className="pager-btn" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>
                  <ChevronLeft size={14} />
                </button>
                {pageWindow(currentPage, totalPages).map((entry, index) => (
                  entry === 'gap'
                    ? <span key={`gap-${index}`} className="pager-info">…</span>
                    : (
                      <button
                        key={entry}
                        type="button"
                        className={`pager-btn${entry === currentPage ? ' active' : ''}`}
                        aria-current={entry === currentPage ? 'page' : undefined}
                        aria-label={`Page ${entry}`}
                        onClick={() => setPage(entry)}
                      >
                        {entry}
                      </button>
                    )
                ))}
                <button type="button" className="pager-btn" aria-label="Next page" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>}

      {activeTab === 'invoices' && <SupplierBillsPanel
        purchases={purchaseOrders}
        lines={poItems.map((item) => ({ po_id: item.po_id, qty: Number(item.qty) || 0, line_total: Number(item.line_total) || 0 }))}
        returns={supplierReturns.map((row) => ({ po_id: row.purchase_order_id, credit_total: Number(row.total) || 0 }))}
        loading={poLoading}
      />}

      {returningOrder && (
        <SupplierReturnModal
          returningOrder={returningOrder} returnError={returnError}
          returnableItems={returnableItems} returnQuantities={returnQuantities}
          returnableQtyByPoItemId={returnableQtyByPoItemId}
          loadingReturnAvailability={loadingReturnAvailability}
          updateReturnQuantity={updateReturnQuantity}
          returnNote={returnNote} setReturnNote={setReturnNote}
          selectedReturnLines={selectedReturnLines} returnTotal={returnTotal}
          hasInvalidReturnQuantity={hasInvalidReturnQuantity}
          savingReturn={savingReturn} setReturningOrder={setReturningOrder}
          submitPurchaseReturn={submitPurchaseReturn} formatDay={formatDay}
        />
      )}

      {payingOrder && (
        <RecordPaymentModal
          payingOrder={payingOrder} payAmount={payAmount} setPayAmount={setPayAmount}
          payError={payError} savingPayment={savingPayment} setPayingOrder={setPayingOrder}
          submitPayment={submitPayment}
          moneySlot={activeCompany ? <MoneyPicker companyId={activeCompany.id} direction="out" value={payMoney} onChange={setPayMoney} disabled={savingPayment} /> : null}
        />
      )}

      {importPreview && (
        <ImportReviewModal
          importPreview={importPreview} setImportPreview={setImportPreview}
          importedPreviewTotal={importedPreviewTotal} importReviews={importReviews}
          updateImportedLine={updateImportedLine}
          importLinks={importLinks} setImportLinks={setImportLinks} onPickPart={pickImportPart}
          importNewPartCount={importNewPartCount} importIncludedCount={importIncludedCount} importPriceChangeCount={importPriceChangeCount}
          importWarningCount={importWarningCount} importUndecidedCount={importUndecidedCount}
          importFillCount={importFillCount} importHasInvalidLine={importHasInvalidLine}
          importPaymentStatus={importPaymentStatus} setImportPaymentStatus={setImportPaymentStatus}
          moneySlot={activeCompany ? <MoneyPicker companyId={activeCompany.id} direction="out" value={importMoney} onChange={setImportMoney} disabled={confirmingImport} /> : null}
          importAmountPaid={importAmountPaid} setImportAmountPaid={setImportAmountPaid}
          importPaidAmount={importPaidAmount}
          partOptions={partOptions} supplierOptions={supplierOptions} suppliers={suppliers}
          importError={importError} confirmingImport={confirmingImport}
          confirmImportedPO={confirmImportedPO}
        />
      )}

      {showPurchaseModal && (
        <PurchaseFormModal
          supplierName={supplierName} setSupplierName={setSupplierName}
          supplierOptions={supplierOptions}
          billDate={billDate} setBillDate={setBillDate} taxIncluded={taxIncluded} setTaxIncluded={setTaxIncluded}
          purchaseDate={purchaseDate} setPurchaseDate={setPurchaseDate}
          supplierInvoiceNo={supplierInvoiceNo} setSupplierInvoiceNo={setSupplierInvoiceNo}
          partOptions={partOptions} lines={lines} setLines={setLines} updateLine={updateLine} lastPaid={lastPaid}
          paymentStatus={paymentStatus} setPaymentStatus={setPaymentStatus}
          moneySlot={activeCompany ? <MoneyPicker companyId={activeCompany.id} direction="out" value={purchaseMoney} onChange={setPurchaseMoney} disabled={savingPurchase} /> : null}
          amountPaid={amountPaid} setAmountPaid={setAmountPaid}
          total={total} paidAmount={paidAmount}
          purchaseError={purchaseError} savingPurchase={savingPurchase}
          setShowPurchaseModal={setShowPurchaseModal} recordPurchase={recordPurchase}
        />
      )}
    </div>
  );
}
