'use client';

import Link from 'next/link';
import { ChangeEvent, DragEvent, useEffect, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Filter,
  Edit,
  Trash2,
  AlertTriangle,
  Upload,
  Download,
  CheckCircle2,
  XCircle,
  Merge,
  Camera,
  CopyPlus,
  Tags,
} from 'lucide-react';
import { useCompanyTable } from '@/lib/useCompanyTable';
import { money, wholeMoney } from '@/lib/money';
import { useCompany } from '@/components/CompanyProvider';
import { parseInventoryFile, readSheetForCostUpdate, extractCostRows, sheetFromScannedParts, fileToBase64, toNewPartRecord, SPREADSHEET_ACCEPT, SPREADSHEET_EXTENSIONS, SCANNABLE_IMPORT_ACCEPT, isSpreadsheetFileName, isScannableFileName, type SheetForCostUpdate, type ImportedProduct, type ScannedPart } from '@/lib/client-import';
import { fieldsInSheet, priceListCsv, priceListFileName, sheetSaveSteps, type SheetRowPlan } from '@/lib/stock-sheet';
import { planCostUpdates, findExistingProduct, type CostMatch } from '@/lib/cost-import';
import { planDetailUpdates, looksLikeAnInventedCode } from '@/lib/detail-import';
import { searchProducts, compatibilitySuggestions } from '@/lib/product-search';
import { cleanOtherNames, splitNameList } from '@/lib/part-names';
import { cleanOtherNumbers, partNumberUsers, partsAnsweringTo, sameBrand, splitNumberList } from '@/lib/part-numbers';
import { averageMarginPercent, marginPercent } from '@/lib/margin';
import { buildPartsWorksheet, countUnanswered, worksheetToCsv, worksheetFileName } from '@/lib/parts-worksheet';
import { correctOldestLayerCost, setProductStock } from '@/lib/client-fifo';
import { saveEach, IMPORT_SAVES_AT_ONCE } from '@/lib/bulk-save';
import { createPart } from '@/lib/client-inventory';
import { hsnToSave } from '@/lib/hsn-guess';
import { parseJsonOrThrow } from '@/lib/parseJsonOrThrow';
import { fifoCostLookup, totalStockValue } from '@/lib/stock-value';
import { resizeImageForUpload, DOCUMENT_SCAN_DIMENSION } from '@/lib/imageResize';
import { pdfPageImages } from '@/lib/pdf-pages';
import type { PageImage } from '@/lib/scan-pages';
import PartFormModal from '@/components/inventory/PartFormModal';
import PartPhotoEditor from '@/components/inventory/PartPhotoEditor';
import DeletePartModal from '@/components/inventory/DeletePartModal';
import MergePartModal from '@/components/inventory/MergePartModal';
import PartDetailModal from '@/components/inventory/PartDetailModal';
import PartPhoto from '@/components/PartPhoto';
import { usePartPhotos } from '@/lib/usePartPhotos';
import { savePartPhoto } from '@/lib/client-part-photo';
import type { MergePartsResult } from '@/lib/client-part-merge';
import ImportFromFileModal from '@/components/inventory/ImportFromFileModal';
import StockSheetModal from '@/components/inventory/StockSheetModal';
import UploadListModal from '@/components/inventory/UploadListModal';
import SummaryLine from '@/components/SummaryLine';
import MoreActions from '@/components/MoreActions';
import RowMenu from '@/components/RowMenu';
import type {
  CostSheetImport,
  ImportMode,
  PartDraftSummary,
  PartFormData,
  Product,
} from '@/lib/inventory-types';
import { shopDay } from '@/lib/logbook';

type StockLayer = { id: string; product_id: string; unit_cost: number; qty_remaining: number; created_at: string };

const DEFAULT_CATEGORIES = ['Engine', 'Brakes', 'Filters', 'Clutch', 'Suspension', 'Electrical'];

type StockFilter = 'all' | 'in' | 'low' | 'out';

// Categorical brand hues. Green / amber / rose are deliberately absent: on this screen those
// three mean in stock / low / out, and a brand dot must never borrow that meaning.
const BRAND_CHIP_COLORS = [
  'var(--chart-blue)',
  'var(--chart-teal)',
  'var(--chart-violet)',
  'var(--chart-orange)',
  'var(--chart-pink)',
];

// Same brand always gets the same dot, without storing anything — it is a reading aid, not data.
const brandChipColor = (brand: string) => {
  let hash = 0;
  for (let i = 0; i < brand.length; i += 1) hash = (hash * 31 + brand.charCodeAt(i)) % 100003;
  return BRAND_CHIP_COLORS[hash % BRAND_CHIP_COLORS.length];
};


// One definition of "low" and "out" for the whole screen, so the KPI cards, the reorder alert,
// the filter tabs and the row badges can never disagree with each other.
const isOutOfStock = (p: Product) => Number(p.current_stock) <= 0;
const isLowStock = (p: Product) => Number(p.min_stock) > 0 && Number(p.current_stock) <= Number(p.min_stock);
const isHealthyStock = (p: Product) => !isOutOfStock(p) && !isLowStock(p);

// The stock bar is scaled against this part's OWN reorder level — half full is exactly at the
// reorder line — because 42 of a fast mover and 3 of a slow one are not comparable on a shared
// scale. A part with no reorder level set has no meaningful scale, so it gets no bar at all.
const meterPercent = (p: Product) => {
  const reorder = Number(p.min_stock);
  if (!(reorder > 0)) return null;
  return Math.max(0, Math.min(100, Math.round((Number(p.current_stock) / (reorder * 2)) * 100)));
};

// "SP-0018" -> "SP-0019", preserving the prefix and the zero padding. Falls back to returning
// the input untouched when there is no trailing number to advance, so an unusual part-number
// scheme is never mangled into something wrong — the user just types the next one themselves.
function nextPartNumber(current: string): string {
  const match = current.match(/^(.*?)(\d+)(\D*)$/);
  if (!match) return current;
  const [, prefix, digits, suffix] = match;
  return `${prefix}${String(Number(digits) + 1).padStart(digits.length, '0')}${suffix}`;
}

export default function InventoryPage() {
  const { configError } = useCompany();
  const { rows: products, loading, update, remove, reload, activeCompany } = useCompanyTable<Product>('products');
  const { rows: stockLayers, reload: reloadStockLayers } = useCompanyTable<StockLayer>('stock_layers');

  // The per-unit cost shown next to a part: its oldest still-open priced batch, i.e. what the next
  // sale of it will cost, which is also what its margin is worked out from. Deliberately NOT what
  // the headline Stock Value uses — a part bought ten at ₹100 and ten at ₹200 holds ₹3,000, and
  // one per-unit number cannot say that. See lib/stock-value.ts.
  const fifoCostFor = fifoCostLookup(stockLayers);
  const [search, setSearch] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<Product | null>(null);
  // A part entered twice, chosen from its row. The dialog finds the other entry and merges them.
  const [mergeCandidate, setMergeCandidate] = useState<Product | null>(null);
  // The part whose full picture is open: what it fits, what it has done, what replaces it.
  const [detailPartId, setDetailPartId] = useState<string | null>(null);
  // Adding a photo straight from a row: which part it is for, the one hidden file picker, and
  // the part whose photo is uploading right now.
  const [photoTarget, setPhotoTarget] = useState<string | null>(null);
  const [photoSaving, setPhotoSaving] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState('');
  const photoInputRef = useRef<HTMLInputElement>(null);
  const photoFor = usePartPhotos();

  // Home's "Find a part" button arrives with ?find=1: put the cursor in the search box, ready to
  // type, and take the request out of the address so a refresh does not repeat it. Read straight
  // from window.location, as lib/use-entry-intent.ts does, so the page needs no Suspense wrapper.
  // The "Upload a stock or price list" window: where the list to start from is downloaded and the
  // file is chosen.
  const [showUpload, setShowUpload] = useState(false);
  // Home's "Upload a stock list" button arrives with ?upload=1 and opens the upload window the same
  // way. A file picker cannot be opened without a click, so the window is what opens.
  useEffect(() => {
    const timer = setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const find = params.get('find') === '1';
      const upload = params.get('upload') === '1';
      if (!find && !upload) return;
      params.delete('find');
      params.delete('upload');
      const rest = params.toString();
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
      if (upload) setShowUpload(true);
      else searchInputRef.current?.focus();
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  const [feedback, setFeedback] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  // Cost-sheet import. Nothing is written until the owner has seen this plan and pressed
  // Apply — a bulk price overwrite is not something to do on a file-picker click.
  // The sheet is read once; which column means what stays the owner's choice, so changing it
  // re-plans instantly without touching the file again.
  const [costSheet, setCostSheet] = useState<CostSheetImport | null>(null);
  // One file can mean two different jobs. Which one is proposed from the file's own content —
  // rows that match parts already stocked are a price list; rows that don't are a parts list.
  const [importMode, setImportMode] = useState<ImportMode>('update');
  // Which of the three narrower jobs suits this file, for when the owner asks for something else.
  const [fallbackMode, setFallbackMode] = useState<ImportMode>('costs');
  // Individual field changes the owner has unticked, keyed "row:field". Storing exclusions
  // rather than selections means a change that appears after re-reading is offered by default
  // instead of being silently skipped.
  const [excludedDetails, setExcludedDetails] = useState<Set<string>>(new Set());
  const [excludedNew, setExcludedNew] = useState<Set<number>>(new Set());
  const [costColumn, setCostColumn] = useState('');
  const [idColumn, setIdColumn] = useState('');
  // Row numbers the owner has unticked. Storing exclusions rather than selections means a row
  // that appears after changing a column is included by default instead of silently skipped.
  const [excludedRows, setExcludedRows] = useState<Set<number>>(new Set());
  const [draggingFile, setDraggingFile] = useState(false);
  const dragDepth = useRef(0);
  const [applyingCosts, setApplyingCosts] = useState(false);
  // How far an Apply run has got. The total is fixed when Apply is pressed: working it out again
  // from the plan on screen counted down as saved parts stopped needing anything.
  const [costProgress, setCostProgress] = useState({ done: 0, total: 0 });
  // The parts list the import preview was worked out from, held still while Apply runs, so the
  // plan on screen is the one being saved rather than one re-worked from half-saved parts.
  const [plannedProducts, setPlannedProducts] = useState<Product[] | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestFailed, setSuggestFailed] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [deletingProduct, setDeletingProduct] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [saveError, setSaveError] = useState('');
  // How many parts this one trip through the dialog has already saved — drives the
  // running count and the footer wording, and resets whenever the dialog is reopened.
  const [savedThisSession, setSavedThisSession] = useState(0);

  // Set while "Add another brand" is open: the part whose details were copied into the form.
  const [addingBrandOf, setAddingBrandOf] = useState<Product | null>(null);

  const [formData, setFormData] = useState<PartFormData>({
    part_number: '',
    other_numbers: '',
    other_names: '',
    oem_number: '',
    hsn_code: '',
    name: '',
    brand: '',
    category: '',
    compatibility: '',
    cost_price: '',
    mrp: '',
    sale_price: '',
    current_stock: '',
    min_stock: '',
    location: '',
  });

  const categoryOptions = Array.from(new Set([...DEFAULT_CATEGORIES, ...products.map((p) => p.category).filter(Boolean)])).sort();

  // Warns before creating a likely-accidental duplicate (e.g. re-adding a part because a previous
  // save gave no visible confirmation) without blocking a genuinely intentional re-add — same name,
  // case-insensitive, only checked while adding a brand-new part, never while editing one. The same
  // name in another brand is how one part is kept in two brands, so only the same brand counts.
  const possibleDuplicate = !editingProduct && formData.name.trim()
    ? products.find((p) => p.name.trim().toLowerCase() === formData.name.trim().toLowerCase() && sameBrand(p.brand, formData.brand))
    : undefined;

  // The part number already on other parts: in the same brand that is a clash the database refuses
  // (one number per brand); in another brand it is the same part from another maker, and fine.
  // Worth its own note apart from the name check: a repeated number in one brand is what makes a
  // scan of it ambiguous.
  const numberUsers = partNumberUsers(formData.part_number, formData.brand, products, editingProduct?.id);
  // The other numbers typed, as they will be saved, and any other part that already answers to one.
  const typedOtherNumbers = cleanOtherNumbers(splitNumberList(formData.other_numbers), formData.part_number);
  // Other brands of this same part share its numbers by design and are already named above.
  const otherNumberUsers = partsAnsweringTo(
    typedOtherNumbers,
    products.filter((p) => !numberUsers.otherBrands.includes(p) && !numberUsers.sameBrand.includes(p)),
    editingProduct?.id,
  );

  // Margin implied by whatever cost and sale price are currently typed into the form. Null until
  // both are genuine positive numbers — a part priced at zero has no meaningful margin, and a
  // half-filled form should show nothing rather than a misleading 100%.
  const draftMargin = (() => {
    const cost = Number(formData.cost_price);
    const sale = Number(formData.sale_price);
    if (!(cost > 0) || !(sale > 0)) return null;
    return marginPercent(sale, cost);
  })();

  // Everything the summary panel shows, derived from what is currently typed. Nothing here is
  // stored or guessed — an empty field simply produces an empty readout, and each warning
  // describes a condition that is actually true of the numbers on screen right now.
  const draft: PartDraftSummary = (() => {
    const cost = Number(formData.cost_price) || 0;
    const sale = Number(formData.sale_price) || 0;
    const mrp = Number(formData.mrp) || 0;
    const stock = Number(formData.current_stock) || 0;
    const reorder = Number(formData.min_stock) || 0;
    const isLow = reorder > 0 && stock <= reorder;
    const isOut = stock <= 0;

    const warnings: Array<{ text: string; tone: string }> = [];
    if (cost > 0 && sale > 0 && sale < cost) {
      warnings.push({ text: `Sale price is below cost — you would lose ₹${money(cost - sale)} on every piece sold.`, tone: 'alert-danger' });
    }
    if (mrp > 0 && sale > mrp) {
      warnings.push({ text: 'Sale price is above MRP, which is the maximum a customer can legally be charged.', tone: 'alert-warning' });
    }
    if (reorder <= 0) {
      warnings.push({ text: 'No reorder level set, so this part will never appear in the low-stock list.', tone: 'alert-warning' });
    }

    return {
      name: formData.name.trim(),
      partNumber: formData.part_number.trim(),
      brand: formData.brand.trim(),
      category: formData.category.trim(),
      cost, sale, mrp, stock, isLow,
      stockValue: stock * cost,
      meterPercent: reorder > 0 ? Math.max(0, Math.min(100, Math.round((stock / (reorder * 2)) * 100))) : null,
      stockBadge: isOut
        ? { label: 'Out of stock', tone: 'badge-danger' }
        : isLow
          ? { label: `Low · ${stock} of ${reorder}`, tone: 'badge-warning' }
          : { label: `${stock} in stock`, tone: 'badge-success' },
      warnings,
    };
  })();

  // How much of the job is left, for the button and the confirmation to say honestly.
  const worksheetPending = countUnanswered(buildPartsWorksheet(products));

  // Also searches what a part FITS, and ignores punctuation in codes and models, so "BS4" reaches
  // "N/M bs4" and "331-34392" reaches "331/34392". When nothing matches as typed, it shows the
  // close matches instead: what customers call a part, shop words, slips of spelling. See
  // lib/product-search.ts and lib/part-names.ts.
  const inCategory = products.filter((p) => categoryFilter === 'all' || p.category === categoryFilter);
  const stockSearch = searchProducts(inCategory, search);
  const filteredProducts = stockSearch.rows;

  // Tab counts are taken from the search/category result rather than the whole catalogue, so the
  // number on a tab is always exactly how many rows clicking it will show.
  const stockTabs: Array<{ key: StockFilter; label: string; title: string; rows: Product[] }> = [
    { key: 'all', label: 'All', title: 'All parts', rows: filteredProducts },
    { key: 'in', label: 'In Stock', title: 'Parts in stock', rows: filteredProducts.filter(isHealthyStock) },
    { key: 'low', label: 'Low', title: 'Parts at or below reorder level', rows: filteredProducts.filter(isLowStock) },
    { key: 'out', label: 'Out of Stock', title: 'Parts out of stock', rows: filteredProducts.filter(isOutOfStock) },
  ];
  const activeStockTab = stockTabs.find((tab) => tab.key === stockFilter) ?? stockTabs[0];
  // Every matching part, in one scrolling list. It used to be cut into pages of 25, and the owner
  // asked to scroll the whole inventory instead. Everything is already in memory, so this adds no
  // request; the table scrolls inside a box the height of the window (.inventory-table-scroll).
  const visibleProducts = activeStockTab.rows;

  // Headline figures, every one of them summed from the parts this page has already loaded.
  const lowStockCount = products.filter(isLowStock).length;
  const outOfStockCount = products.filter(isOutOfStock).length;
  const stockValue = totalStockValue(products, stockLayers);
  const brandCount = new Set(products.map((p) => p.brand).filter(Boolean)).size;
  // Only parts that carry both a cost and a sale price have a margin at all — see lib/margin.ts,
  // which is now also what each row uses, so the average and the rows agree about the awkward ones.
  const marginParts = products.filter((p) => marginPercent(Number(p.sale_price), fifoCostFor(p)) !== null);
  const averageMargin = averageMarginPercent(products, (p) => Number(p.sale_price), fifoCostFor);

  const suggestPartDetails = async () => {
    // Adding another brand copies the details from that part; a guess would only undo the copy.
    if (!formData.name.trim() || addingBrandOf) return;
    setSuggesting(true);
    setSuggestFailed(false);
    try {
      const res = await fetch('/api/ai-suggest-part-details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: formData.name, oem_number: formData.oem_number, existingCategories: categoryOptions }),
      });
      const body = (await parseJsonOrThrow(res, 'Suggestion failed.')) as { category?: string; brand?: string };
      setFormData((current) => ({
        ...current,
        category: body.category || current.category,
        brand: !current.brand && body.brand ? body.brand : current.brand,
      }));
    } catch {
      // Suggestion is a convenience, not required — both fields stay freely editable either way.
      // Still worth a quiet heads-up though: silently doing nothing looks identical to "broken."
      setSuggestFailed(true);
    } finally {
      setSuggesting(false);
    }
  };

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setAddingBrandOf(null);
    setSaveError('');
    setSuggestFailed(false);
    setSavedThisSession(0);
    setFormData({
      // Left blank on purpose. The database gives a new part the next free code for this company
      // when this is empty — the browser only sees the parts it has loaded, and counting them was
      // how five different parts came to share SP-239. Typing a real supplier code here still
      // wins; it is only the stand-in that is no longer guessed here.
      part_number: '',
      other_numbers: '',
    other_names: '',
      oem_number: '',
      hsn_code: '',
      name: '',
      brand: '',
      category: 'Engine',
      compatibility: '',
      cost_price: '',
      mrp: '',
      sale_price: '',
      current_stock: '',
      min_stock: '10',
      location: 'A-01',
    });
    setShowModal(true);
  };

  // Set by the "Save & add another" button just before submit, so one handler covers both paths.
  // A ref rather than state: it must be readable inside this submit, not on the next render.
  const addAnotherRef = useRef(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const addAnother = addAnotherRef.current;
    addAnotherRef.current = false;
    setSaveError('');
    setSavingProduct(true);
    try {
      const newCostPrice = Number(formData.cost_price);
      const newStock = Number(formData.current_stock);
      // Another brand of a part is told apart from it only by its brand.
      if (addingBrandOf && !formData.brand.trim()) {
        throw new Error(`Type the brand of this one, so it is kept apart from ${addingBrandOf.name}${addingBrandOf.brand ? ` (${addingBrandOf.brand})` : ''}.`);
      }
      if (!editingProduct && newStock <= 0) {
        throw new Error('Initial stock must be greater than 0 for a new part — enter the quantity you actually have on hand.');
      }
      const companyId = activeCompany?.id;
      if (!editingProduct && !companyId) {
        throw new Error('No company is active — reload the page and try again.');
      }
      const payload = {
        ...formData,
        // Saved as a list; the database tidies it the same way (lib/part-numbers.ts).
        other_numbers: cleanOtherNumbers(splitNumberList(formData.other_numbers), formData.part_number),
        other_names: cleanOtherNames(splitNameList(formData.other_names), formData.name),
        // A blank HSN box saves the code the form showed in it (lib/hsn-guess.ts).
        hsn_code: hsnToSave(formData.hsn_code, { name: formData.name, category: formData.category }, products),
        cost_price: newCostPrice,
        mrp: Number(formData.mrp),
        sale_price: Number(formData.sale_price),
        current_stock: newStock,
        min_stock: Number(formData.min_stock),
      };
      if (editingProduct) {
        // current_stock is owned by the FIFO calls below, not this PATCH — writing it here too
        // would double-count. A stock-unchanged edit (e.g. fixing a typo'd sale price) correctly
        // touches only the static fields and opens no new batch.
        const patch: Record<string, unknown> = { ...payload };
        delete patch.current_stock;
        await update(editingProduct.id, patch);
        // A new count typed in is set as that count: the server works out the difference against
        // the stock as it is now, so a sale made elsewhere while this form was open is kept.
        if (newStock !== Number(editingProduct.current_stock)) {
          await setProductStock(editingProduct.id, newStock, newCostPrice);
        } else if (newCostPrice !== Number(editingProduct.cost_price)) {
          // Stock didn't change, only the cost figure did — correct the batch the display is
          // currently reading from instead of silently leaving it stale (the bug that made typing
          // a new cost price not actually change the shown cost/margin).
          await correctOldestLayerCost(editingProduct.id, newCostPrice);
        }
      } else {
        // One call, one transaction: the part and its opening batch land together, or neither
        // does (jde_create_product). These used to be two calls, and a failure between them left a
        // part whose stock count had no purchase history behind it.
        await createPart({
          companyId: companyId as string,
          product: { ...payload, current_stock: undefined },
          openingQty: newStock,
          openingCost: newCostPrice,
        });
      }
      // Same class of bug, two different tables: update()/create() above reload `products`, but
      // both run *before* addStockLayer/consumeStockFifo — which are what actually change
      // current_stock in the database (deliberately excluded from the plain PATCH above, see its
      // own comment) — so that first reload always captures the pre-change stock, and nothing
      // reloaded `products` again afterward. Changing Initial Stock on an existing part, or the
      // opening stock on a new one, genuinely saved every time; the Stock Level column just kept
      // showing the old number until a full page reload. Reloading both tables here, after
      // everything above has actually finished, is what makes the screen match the database.
      await Promise.all([reload(), reloadStockLayers()]);

      if (addAnother && !editingProduct) {
        // Stay in the dialog for the next part. Parts are almost never added one at a time at a
        // counter — a delivery arrives and five filters of the same brand go on the same rack —
        // so brand, category, rack and reorder level carry over and only the part-specific
        // fields reset. The part number advances from the one just saved.
        const added = savedThisSession + 1;
        setSavedThisSession(added);
        setAddingBrandOf(null);
        setFormData((current) => ({
          ...current,
          part_number: nextPartNumber(current.part_number),
          other_numbers: '',
    other_names: '',
          name: '',
          hsn_code: '',
          compatibility: '',
          cost_price: '',
          mrp: '',
          sale_price: '',
          current_stock: '',
          // brand, category, location and min_stock deliberately kept.
        }));
        setSuggestFailed(false);
        setFeedback(`${added} ${added === 1 ? 'part' : 'parts'} added — keep going, or Done when finished.`);
        return;
      }

      setShowModal(false);
      const addedBrandOf = addingBrandOf;
      setAddingBrandOf(null);
      setFeedback(
        editingProduct
          ? 'Part updated successfully.'
          : addedBrandOf
            ? `${formData.brand.trim() || 'The new brand'} of ${addedBrandOf.name} added. Both brands now show in the part's window.`
          : savedThisSession > 0
            ? `${savedThisSession + 1} parts added to inventory.`
            : 'New part added to inventory.',
      );
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Failed to save this part — please try again.');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleEdit = (product: Product) => {
    setEditingProduct(product);
    setAddingBrandOf(null);
    setSaveError('');
    setSuggestFailed(false);
    setSavedThisSession(0);
    setFormData({
      part_number: product.part_number,
      other_numbers: (product.other_numbers ?? []).join(', '),
      other_names: (product.other_names ?? []).join(', '),
      oem_number: product.oem_number,
      hsn_code: product.hsn_code || '',
      name: product.name,
      brand: product.brand,
      category: product.category,
      compatibility: product.compatibility,
      cost_price: String(product.cost_price),
      mrp: String(product.mrp),
      sale_price: String(product.sale_price),
      current_stock: String(product.current_stock),
      min_stock: String(product.min_stock),
      location: product.location,
    });
    setShowModal(true);
  };

  /** The same part in another brand: a new item with its own stock, cost and price, starting from a
   *  copy of this one's name, numbers, category, fitment, HSN, rack and reorder level. Only the brand,
   *  the prices and the stock are left for the owner to fill in. */
  const handleAddBrand = (product: Product) => {
    setEditingProduct(null);
    setAddingBrandOf(product);
    setSaveError('');
    setSuggestFailed(false);
    setSavedThisSession(0);
    setFormData({
      part_number: product.part_number,
      other_numbers: (product.other_numbers ?? []).join(', '),
      other_names: (product.other_names ?? []).join(', '),
      oem_number: product.oem_number || '',
      hsn_code: product.hsn_code || '',
      name: product.name,
      brand: '',
      category: product.category,
      compatibility: product.compatibility,
      cost_price: '',
      mrp: '',
      sale_price: '',
      current_stock: '',
      min_stock: String(product.min_stock ?? ''),
      location: product.location,
    });
    setShowModal(true);
  };

  const confirmDelete = async () => {
    if (!deleteCandidate || deletingProduct) return;
    setDeleteError('');
    setDeletingProduct(true);
    try {
      await remove(deleteCandidate.id);
      setFeedback(`${deleteCandidate.part_number} removed from inventory.`);
      setDeleteCandidate(null);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : `Failed to remove ${deleteCandidate.part_number}.`);
    } finally {
      setDeletingProduct(false);
    }
  };

  const pickPhotoFor = (productId: string) => {
    setPhotoError('');
    setPhotoTarget(productId);
    photoInputRef.current?.click();
  };

  const handlePhotoChosen = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const productId = photoTarget;
    setPhotoTarget(null);
    if (!file || !productId || !activeCompany) return;
    setPhotoSaving(productId);
    const hadPhoto = Boolean(products.find((product) => product.id === productId)?.image_url);
    try {
      const saved = await savePartPhoto(activeCompany.id, productId, file);
      await reload();
      setFeedback(hadPhoto ? `Photo of ${String(saved.name ?? 'the part')} changed.` : `Photo added to ${String(saved.name ?? 'the part')}.`);
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'The photo was not saved.');
    } finally {
      setPhotoSaving(null);
    }
  };

  const afterMerge = async (result: MergePartsResult, removed: Product) => {
    setMergeCandidate(null);
    // Batches moved and may have been drawn down, so the cost column needs them fresh too.
    await Promise.all([reload(), reloadStockLayers()]);
    const recosted = Number(result.recosted_units) || 0;
    setFeedback(
      `Merged ${removed.name} into ${result.name}. It now has ${result.current_stock} in stock` +
      (recosted > 0 ? `, and ${recosted} unit(s) sold earlier now carry the cost of the stock on the shelf.` : '.'),
    );
  };

  /** Everything a chosen file goes through, shared by the picker and by drag-and-drop so the two
   *  can never behave differently. */
  const beginImport = async (file: File) => {
    // A dropped file bypasses the picker's filter entirely, so the check has to happen here —
    // and say what IS accepted rather than just refusing.
    const scannable = isScannableFileName(file.name, file.type);
    if (!scannable && !isSpreadsheetFileName(file.name)) {
      setImportError(
        `"${file.name}" can't be read. Drop a spreadsheet (${SPREADSHEET_EXTENSIONS.join(', ')}), ` +
          'or a photo or PDF of a parts list.'
      );
      return;
    }
    setImportError('');
    setFeedback('');
    setImporting(true);
    try {
      // Read the file once, both ways. Neither reading writes anything, and having both up front
      // is what lets the dialog offer either job — and switch between them — without re-uploading.
      let sheet: SheetForCostUpdate;
      let newParts: ImportedProduct[];
      let guessedFields: string[] = [];

      if (scannable) {
        // Same size problem as the purchase-invoice scan: a phone photo is far past the platform's
        // request limit once encoded, and is rejected before it reaches the app. Shrink first.
        let base64: string;
        let mimeType: string;
        // A PDF also goes as pictures of its pages, which every photo-reading AI can read
        // (lib/scan-pages.ts).
        let pages: PageImage[] = [];
        if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
          if (file.size > 4_000_000) {
            throw new Error('This PDF is too large to read (over 4MB). Save it smaller, or photograph the page instead.');
          }
          base64 = await fileToBase64(file);
          mimeType = 'application/pdf';
          pages = await pdfPageImages(file, base64.length);
        } else {
          ({ base64, mimeType } = await resizeImageForUpload(file, { maxDimension: DOCUMENT_SCAN_DIMENSION }));
        }

        const res = await fetch('/api/inventory/scan-list', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ base64, mimeType, pages }),
        });
        const body = (await parseJsonOrThrow(res, 'Could not read this document.')) as { items?: ScannedPart[] };
        const items = Array.isArray(body.items) ? body.items : [];
        if (items.length === 0) {
          throw new Error('No parts could be read from this image. Make sure the list is in focus and the whole page is in frame.');
        }
        // Turned into the shapes a spreadsheet produces, so the preview, the column pickers, the
        // matching and the tick boxes all work on a photo exactly as they do on a file.
        ({ sheet, products: newParts } = sheetFromScannedParts(items));
      } else {
        sheet = await readSheetForCostUpdate(file);
        ({ products: newParts, guessedFields } = await parseInventoryFile(file).catch(() => ({
          products: [] as ImportedProduct[],
          guessedFields: [] as string[],
        })));
      }

      const costColumnGuess = sheet.suggestedCostColumn ?? '';
      const idColumnGuess = sheet.suggestedIdColumn ?? sheet.columns[0] ?? '';

      // Propose the job that fits the file. A sheet whose rows are mostly parts already stocked is
      // a price list; one whose rows are mostly unknown is a list of parts to add. Getting this
      // wrong is harmless — it is a preview either way — but getting it right saves a step.
      let mode: ImportMode = 'new';
      if (costColumnGuess && idColumnGuess) {
        const rows = extractCostRows(sheet, costColumnGuess, idColumnGuess).rows;
        const known = planCostUpdates(rows, products).filter((m) => m.product).length;
        if (rows.length > 0 && known >= rows.length / 2) mode = 'costs';
      }
      if (newParts.length === 0) mode = 'costs';

      // A supplier document with no price column, whose rows are parts already stocked, is
      // almost always being used to fill in the real part numbers — propose that job rather than
      // opening on a cost screen with nothing to show.
      const detailUpdates = planDetailUpdates(newParts, products).filter((m) => m.outcome === 'update').length;
      if (!costColumnGuess && detailUpdates > 0) mode = 'details';

      // A file with any stock or price in it opens on the one everyday job: update what is here,
      // add what is not. The three narrower jobs above stay one click away, on the mode worked out
      // for them, behind "Do something else with this file".
      setFallbackMode(mode);
      if (fieldsInSheet(newParts).length > 0) mode = 'update';

      setExcludedDetails(new Set());
      setCostColumn(costColumnGuess);
      setIdColumn(idColumnGuess);
      setExcludedRows(new Set());
      // Anything already stocked starts unticked in "add new parts" mode: re-adding it would
      // create a second copy, which is the single most likely way to damage inventory here.
      // It can still be ticked deliberately — the duplicate is named on the row.
      setExcludedNew(
        new Set(
          newParts
            .map((part, index) => (findExistingProduct(products, { partNumber: part.part_number, name: part.name, brand: part.brand }) ? index : -1))
            .filter((index) => index >= 0)
        )
      );
      setImportMode(mode);
      setCostSheet({ fileName: file.name, sheet, newParts, guessedFields });
      setShowUpload(false);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to read the file.');
    } finally {
      setImporting(false);
    }
  };

  /** A spreadsheet of every part in this company, for correcting part numbers away from the
   *  desk. Its columns are named so the answers import straight back through the existing
   *  "Fill in part numbers & details" mode — see lib/parts-worksheet.ts for why the read-only
   *  heading is worded the way it is. Built in the browser from rows already on screen: no
   *  server round trip, and it can only ever contain the active company's parts. */
  const downloadWorksheet = () => {
    const csv = worksheetToCsv(buildPartsWorksheet(products));
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = worksheetFileName(activeCompany?.name ?? '', shopDay(new Date()));
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setFeedback(
      worksheetPending > 0
        ? `Worksheet downloaded — ${worksheetPending} of ${products.length} parts still need a real part number. Fill in the "Part No" column, then bring it back through Import from File.`
        : `Worksheet downloaded — all ${products.length} parts already have a part number.`
    );
  };

  // Only react to an actual file being dragged in — dragging selected text or a link across the
  // page should not put the screen into a drop state.
  const dragCarriesFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');

  const onDragEnter = (event: DragEvent<HTMLDivElement>) => {
    if (!dragCarriesFiles(event)) return;
    event.preventDefault();
    dragDepth.current += 1;
    setDraggingFile(true);
  };

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    // Without preventDefault here the browser refuses the drop and opens the file instead.
    if (dragCarriesFiles(event)) event.preventDefault();
  };

  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!dragCarriesFiles(event)) return;
    dragDepth.current -= 1;
    if (dragDepth.current <= 0) {
      dragDepth.current = 0;
      setDraggingFile(false);
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!dragCarriesFiles(event)) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDraggingFile(false);
    if (importing) return;
    const file = event.dataTransfer?.files?.[0];
    if (file) void beginImport(file);
  };

  // A file dropped just outside the zone — on the sidebar, or the margin beside it — would
  // otherwise make the browser navigate away to that file, losing whatever was on screen. Swallow
  // those so a near miss simply does nothing. The zone's own handlers still run first and are
  // unaffected, because they stop the event before it reaches the window.
  useEffect(() => {
    const swallow = (event: globalThis.DragEvent) => {
      if (!Array.from(event.dataTransfer?.types ?? []).includes('Files')) return;
      event.preventDefault();
    };
    const clear = () => {
      dragDepth.current = 0;
      setDraggingFile(false);
    };
    window.addEventListener('dragover', swallow);
    window.addEventListener('drop', swallow);
    window.addEventListener('drop', clear);
    window.addEventListener('dragend', clear);
    return () => {
      window.removeEventListener('dragover', swallow);
      window.removeEventListener('drop', swallow);
      window.removeEventListener('drop', clear);
      window.removeEventListener('dragend', clear);
    };
  }, []);

  /** Saves an uploaded stock and price list: the parts already here are updated, then the rows
   *  that matched nothing are added as new parts. Each updated part is saved by the same steps its
   *  own Edit form uses (lib/stock-sheet.ts sheetSaveSteps). Updates go first, so that if adding
   *  the new parts is refused the message can say plainly which half happened. */
  const applySheetPlan = async (updates: SheetRowPlan[], additions: ImportedProduct[]) => {
    if (!costSheet) return;
    const fileName = costSheet.fileName;
    const parts = (count: number) => `${count} ${count === 1 ? 'part' : 'parts'}`;
    setApplyingCosts(true);
    setPlannedProducts(products);
    setCostProgress({ done: 0, total: updates.length + additions.length });
    setImportError('');
    try {
      const result = await saveEach(
        updates,
        async (plan) => {
          const steps = sheetSaveSteps(plan);
          if (!steps) return;
          if (steps.patch) await update(steps.partId, steps.patch, { reload: false });
          if (steps.setStock) await setProductStock(steps.partId, steps.setStock.target, steps.setStock.unitCost);
          else if (steps.correctCost !== undefined) await correctOldestLayerCost(steps.partId, steps.correctCost);
        },
        { concurrency: IMPORT_SAVES_AT_ONCE, onSaved: (done) => setCostProgress({ done, total: updates.length + additions.length }) }
      );
      if (result.failed) {
        await Promise.all([reload(), reloadStockLayers()]);
        setImportError(
          `${result.error instanceof Error ? result.error.message : 'Saving stopped.'} `
          + `${result.done} of ${parts(updates.length)} were updated before this stopped${additions.length > 0 ? ', and no new parts were added' : ''}. `
          + 'Upload the same file again to do the rest: the parts already updated will show as already the same.'
        );
        return;
      }
      if (additions.length > 0) {
        try {
          const res = await fetch('/api/local/products?bulk=1', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rows: additions.map((product) => ({ ...toNewPartRecord(product), company_id: activeCompany?.id })) }),
          });
          await parseJsonOrThrow(res, 'Failed to add the new parts.');
        } catch (err) {
          await Promise.all([reload(), reloadStockLayers()]);
          setImportError(
            `${updates.length > 0 ? `${parts(updates.length)} were updated. ` : ''}The ${additions.length} new ${additions.length === 1 ? 'part was' : 'parts were'} not added: `
            + (err instanceof Error ? err.message : 'the new parts could not be saved.')
          );
          return;
        }
      }
      await Promise.all([reload(), reloadStockLayers()]);
      const done = [
        updates.length > 0 ? `updated ${parts(updates.length)}` : '',
        additions.length > 0 ? `added ${additions.length} new ${additions.length === 1 ? 'part' : 'parts'}` : '',
      ].filter(Boolean).join(' and ');
      setFeedback(`${done.charAt(0).toUpperCase()}${done.slice(1)} from ${fileName}.`);
      setCostSheet(null);
    } finally {
      setApplyingCosts(false);
      setPlannedProducts(null);
    }
  };

  /** Every part with its stock and prices, as a spreadsheet to change and upload straight back.
   *  Built in the browser from the rows already on screen, so it can only ever hold the active
   *  company's parts. */
  const downloadPriceList = () => {
    const url = URL.createObjectURL(new Blob([priceListCsv(products)], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = priceListFileName(activeCompany?.name ?? '', shopDay(new Date()));
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const applyNewParts = async (chosen: ImportedProduct[]) => {
    if (!costSheet) return;
    setApplyingCosts(true);
    setImportError('');
    try {
      const res = await fetch('/api/local/products?bulk=1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows: chosen.map((product) => ({ ...toNewPartRecord(product), company_id: activeCompany?.id })) }),
      });
      await parseJsonOrThrow(res, 'Failed to import parts.');
      await Promise.all([reload(), reloadStockLayers()]);
      const guessNote = costSheet.guessedFields.length > 0
        ? ` Your file's column titles didn't clearly label ${costSheet.guessedFields.join(', ')}, so those were guessed from the numbers — please spot-check a few rows.`
        : '';
      setFeedback(`Added ${chosen.length} new part(s) from ${costSheet.fileName}.${guessNote}`);
      setCostSheet(null);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import parts.');
    } finally {
      setApplyingCosts(false);
    }
  };

  /** Writes only the identifying details the owner left ticked. Nothing here touches stock,
   *  cost, selling price or any batch — this changes what a part is CALLED, never how many
   *  there are or what they are worth. */
  const applyDetailPlan = async (pending: { productId: string; patch: Record<string, string>; name: string }[]) => {
    if (!costSheet) return;
    setApplyingCosts(true);
    setPlannedProducts(products);
    setCostProgress({ done: 0, total: pending.length });
    setImportError('');
    try {
      // A few parts at a time, and without re-reading every part after each one — the list is read
      // once, below. The plan never lets two rows touch one part, so the saves can overlap.
      const result = await saveEach(pending, (item) => update(item.productId, item.patch, { reload: false }), {
        concurrency: IMPORT_SAVES_AT_ONCE,
        onSaved: (done) => setCostProgress({ done, total: pending.length }),
      });
      await reload();
      if (result.failed) {
        // Say exactly how far it got — a half-applied run whose shape the owner knows is
        // recoverable; a silent one is not.
        setImportError(
          `${result.error instanceof Error ? result.error.message : 'Failed to update part details.'} ` +
            `${result.done} of ${pending.length} part(s) were updated before this stopped.`
        );
        return;
      }
      const fields = pending.reduce((total, item) => total + Object.keys(item.patch).length, 0);
      setFeedback(`Filled in ${fields} detail(s) across ${result.done} part(s) from ${costSheet.fileName}. Stock and prices were not touched.`);
      setCostSheet(null);
    } finally {
      setApplyingCosts(false);
      setPlannedProducts(null);
    }
  };

  const applyCostPlan = async (pending: CostMatch[]) => {
    if (!costSheet) return;
    setApplyingCosts(true);
    setPlannedProducts(products);
    setCostProgress({ done: 0, total: pending.length });
    setImportError('');
    try {
      const result = await saveEach(
        pending,
        async (match) => {
          // Same two steps the edit form performs for a cost change: the part's own field, and the
          // purchase batch the displayed cost and margin actually read from. Updating only the
          // first is the bug that made a typed-in cost price appear not to take effect. The two
          // stay in this order for each part — only different parts overlap — and neither re-reads
          // a whole list; both lists are read once, below.
          await update(match.product!.id, { cost_price: match.row.cost }, { reload: false });
          await correctOldestLayerCost(match.product!.id, match.row.cost);
        },
        { concurrency: IMPORT_SAVES_AT_ONCE, onSaved: (done) => setCostProgress({ done, total: pending.length }) }
      );
      await Promise.all([reload(), reloadStockLayers()]);
      if (result.failed) {
        // Say exactly how far it got — a half-applied run the owner knows the shape of is
        // recoverable; a silent one is not.
        setImportError(
          `${result.error instanceof Error ? result.error.message : 'Failed to update costs.'} ${result.done} of ${pending.length} part(s) were updated before this stopped; re-uploading the same file will retry the rest.`
        );
        return;
      }
      setFeedback(`Updated the cost price of ${result.done} part(s) from ${costSheet.fileName}.`);
      setCostSheet(null);
    } finally {
      setApplyingCosts(false);
      setPlannedProducts(null);
    }
  };

  // The headline figures, as one line under the title where four number boxes and a warning strip
  // used to be. Every one counts real rows; a figure that would only ever say zero is left out.
  const summaryFacts = [
    { value: String(products.length), label: products.length === 1 ? 'part' : 'parts', hint: brandCount > 0 ? `Across ${brandCount} ${brandCount === 1 ? 'brand' : 'brands'}` : undefined },
    { value: `₹${wholeMoney(stockValue)}`, label: 'stock value', hint: "Stock on hand, valued at each part's oldest purchase batch still on the shelf" },
    ...(lowStockCount > 0 ? [{ value: String(lowStockCount), label: 'running low', tone: 'warn' as const, hint: 'At or below their own reorder level' }] : []),
    ...(outOfStockCount > 0 ? [{ value: String(outOfStockCount), label: 'out of stock', tone: 'bad' as const }] : []),
    ...(averageMargin !== null
      ? [{ value: `${averageMargin.toFixed(1)}%`, label: 'average margin', hint: `Profit on cost, across ${marginParts.length} ${marginParts.length === 1 ? 'part' : 'parts'} that have both a cost and a sale price` }]
      : []),
  ];

  return (
    <div
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      style={{ position: 'relative', minHeight: '60vh' }}
    >
      {draggingFile && (
        <div className="dropzone-overlay" role="status" aria-live="polite">
          <div className="dropzone-card">
            <Upload size={28} />
            <p className="dropzone-title">Drop the file to import</p>
            <p className="dropzone-hint">
              A spreadsheet ({SPREADSHEET_EXTENSIONS.slice(0, 4).join(', ')}…), or a photo or PDF of a parts list.
              You choose what it does next; nothing is saved yet.
            </p>
          </div>
        </div>
      )}

      {/* Header: the one button people come here for, with the occasional ones under More. */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Stock</h1>
          <SummaryLine facts={summaryFacts} />
        </div>
        {/* Kept against the right edge even when the row wraps under the title, so the More list,
            which opens leftwards from its button, always has room. */}
        <div className="flex gap-2" style={{ marginLeft: 'auto', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <MoreActions>
            <Link href="/inventory/photos" prefetch={false}>
              <Camera size={16} /> <span>Part photos<small>Add or change the photos of your parts</small></span>
            </Link>
            <button type="button" onClick={() => { setImportError(''); setShowUpload(true); }}>
              <Upload size={16} /> <span>Upload a stock or price list<small>Update stock and prices from an Excel file, a photo or a PDF. You can also drop the file anywhere on this page.</small></span>
            </button>
            <button type="button" onClick={downloadWorksheet} disabled={products.length === 0}>
              <Download size={16} />
              <span>
                Download parts worksheet
                <small>{worksheetPending > 0
                  ? `A spreadsheet of all ${products.length} parts. ${worksheetPending} still need a real part number.`
                  : 'A spreadsheet of all your parts'}</small>
              </span>
            </button>
          </MoreActions>
          <Link href="/inventory/prices" prefetch={false} className="btn btn-secondary">
            <Tags size={16} /> Change prices &amp; stock
          </Link>
          <button className="btn btn-primary" onClick={handleOpenAdd}>
            <Plus size={16} /> Add a part
          </button>
        </div>
      </div>

      {configError && (
        <div className="alert alert-danger mb-4" role="alert">
          Can&apos;t reach the database right now — {configError}
        </div>
      )}

      {!configError && (
      <>
      {feedback && <div className="alert alert-success mb-4" role="status">{feedback}</div>}
      {importError && <div className="alert alert-danger mb-4" role="alert">{importError}</div>}
      {photoError && <div className="alert alert-danger mb-4" role="alert">{photoError}</div>}

      {/* Product Table */}
      <div className="table-wrap">
        <div className="tbl-toolbar">
          <div className="tbl-toolbar-title">
            <strong>{activeStockTab.title}</strong>
            <small>Cost is the oldest purchase batch still in stock</small>
          </div>

          <div className="tabs" role="group" aria-label="Filter by stock level">
            {stockTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                aria-pressed={stockFilter === tab.key}
                className={`tab${stockFilter === tab.key ? ' active' : ''}`}
                onClick={() => setStockFilter(tab.key)}
              >
                {tab.label}<span className="tab-count">{tab.rows.length}</span>
              </button>
            ))}
          </div>

          <div className="tbl-tools">
            <div className="search-bar" style={{ minWidth: '220px' }}>
              <Search className="search-bar-icon" size={16} />
              <input
                ref={searchInputRef}
                type="text"
                aria-label="Find a part"
                placeholder="Find a part: its number, name, brand or what it fits (e.g. 3DX)"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {stockSearch.loose && (
              <span className="text-sm text-muted" role="status">Nothing is called “{search.trim()}”. Showing close matches.</span>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Filter size={16} color="var(--text-muted)" />
              <select
                className="form-input form-select"
                style={{ width: '160px' }}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="all">All Categories</option>
                {categoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </div>
          </div>
        </div>

        <div className="inventory-table-scroll">
        <table className="erp-table">
          <thead>
            <tr>
              <th>Part Number</th>
              <th>HSN Code</th>
              <th>Item Name</th>
              <th>Brand</th>
              <th>Category</th>
              <th className="text-right">Stock (Pcs)</th>
              <th className="text-right">Cost</th>
              <th className="text-right">Sale Price</th>
              <th className="text-right" title="Profit on cost: (sale price − cost) ÷ cost">Margin</th>
              <th>Status</th>
              <th className="text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visibleProducts.map((p) => {
              const isLow = isLowStock(p);
              const isOut = isOutOfStock(p);
              const fifoCost = fifoCostFor(p);
              const margin = marginPercent(Number(p.sale_price), fifoCost);
              const status = isOut ? 'Out of Stock' : isLow ? 'Low Stock' : 'In Stock';
              const statusBadge = isOut ? 'badge-danger' : isLow ? 'badge-warning' : 'badge-success';
              const meter = meterPercent(p);
              const photo = photoFor(p);
              return (
                <tr key={p.id}>
                  <td>
                    {p.part_number
                      ? <span className="pn-cell">
                          <span className="pn-chip">{p.part_number}</span>
                          {looksLikeAnInventedCode(p.part_number) && (
                            <span className="pn-tag" title={'This is a code this app generated, not the manufacturer’s part number — don’t quote it to a customer or supplier'}>Internal</span>
                          )}
                        </span>
                      : <span className="text-muted" style={{ fontSize: '12px' }}>no part number</span>}
                    {(p.other_numbers ?? []).length > 0 && (
                      <div className="pn-also" title={`Also known as ${(p.other_numbers ?? []).join(', ')}`}>
                        also {(p.other_numbers ?? []).slice(0, 2).join(', ')}{(p.other_numbers ?? []).length > 2 ? ` +${(p.other_numbers ?? []).length - 2}` : ''}
                      </div>
                    )}
                  </td>
                  <td className="hsn-code">{p.hsn_code || '-'}</td>
                  <td style={{ maxWidth: '230px' }}>
                    <div className="part-name-cell">
                      {photo
                        ? <PartPhoto url={photo.url} name={p.name} onClick={() => setDetailPartId(p.id)} title={`Open ${p.name}`} />
                        : <PartPhoto name={p.name} addable busy={photoSaving === p.id} onClick={() => pickPhotoFor(p.id)} title={`Add a photo of ${p.name}`} />}
                      <div style={{ minWidth: 0 }}>
                        <button className="part-name-btn"
                          title="See everything about this part" onClick={() => setDetailPartId(p.id)}>{p.name}</button>
                        {(p.other_names ?? []).length > 0 && (
                          <div className="pn-also" title={`Customers also call it ${(p.other_names ?? []).join(', ')}`}>
                            also called {(p.other_names ?? []).slice(0, 2).join(', ')}{(p.other_names ?? []).length > 2 ? ` +${(p.other_names ?? []).length - 2}` : ''}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>
                    {p.brand
                      ? <span className="brand-chip" style={{ '--brand-chip-color': brandChipColor(p.brand) } as React.CSSProperties}>{p.brand}</span>
                      : <span className="text-muted">-</span>}
                  </td>
                  <td><span className="badge badge-info">{p.category}</span></td>
                  <td>
                    {/* The bar is scaled to this part's own reorder level, so half full always
                        means "sitting exactly on the reorder line" no matter how fast it moves.
                        Parts with no reorder level set show the number alone. */}
                    <div className={`qty-cell${isOut ? ' is-out' : ''}`}>
                      <strong>{p.current_stock}</strong>
                      {meter !== null && (
                        <div className={`meter${isOut ? ' meter--out' : isLow ? ' meter--low' : ''}`} aria-hidden="true">
                          <i style={{ width: `${meter}%` }} />
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="text-right">₹{money(fifoCost)}</td>
                  <td className="text-right font-semibold">₹{money(p.sale_price)}</td>
                  <td className="text-right">
                    {margin === null
                      ? <span className="text-muted" title="No cost recorded for this part yet, so there is no margin to show">—</span>
                      : <span className={margin >= 0 ? 'text-success font-semibold' : 'text-danger font-semibold'}>{margin.toFixed(1)}%</span>}
                  </td>
                  <td>
                    <span className={`badge ${statusBadge}`}>
                      {isOut ? <XCircle size={12} /> : isLow ? <AlertTriangle size={12} /> : <CheckCircle2 size={12} />}
                      {status}
                    </span>
                  </td>
                  <td className="text-center">
                    {/* Edit and the photo are the everyday two; merging and deleting are in words behind "⋯". */}
                    <div className="flex gap-1 items-center" style={{ justifyContent: 'flex-end' }}>
                      <button className="btn btn-ghost btn-sm" aria-label={`Edit ${p.name}`} title="Edit" onClick={() => handleEdit(p)}>
                        <Edit size={14} />
                      </button>
                      {/* Change (or add) the photo straight from the row; the owner could not find how. */}
                      <button className="btn btn-ghost btn-sm" aria-label={`${p.image_url ? 'Change' : 'Add'} the photo of ${p.name}`}
                        title="New photos also update published website listings" disabled={photoSaving === p.id} onClick={() => pickPhotoFor(p.id)}>
                        <Camera size={14} />
                      </button>
                      <RowMenu
                        label={`More for ${p.name}`}
                        items={[
                          { label: 'Add another brand', icon: <CopyPlus size={15} />, onSelect: () => handleAddBrand(p) },
                          { label: 'Merge with a duplicate', icon: <Merge size={15} />, onSelect: () => setMergeCandidate(p) },
                          { label: 'Delete', icon: <Trash2 size={15} />, danger: true, onSelect: () => { setDeleteError(''); setDeleteCandidate(p); } },
                        ]}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
            {visibleProducts.length === 0 && (
              <tr><td colSpan={11}><div className="empty-state"><AlertTriangle size={24} /><p className="empty-state-title">{loading ? 'Loading inventory…' : 'No parts found'}</p><p className="empty-state-desc">{loading ? 'Fetching parts for the active company.' : 'Try another search term, category or stock filter, or this company simply has no parts yet.'}</p></div></td></tr>
            )}
          </tbody>
        </table>
        </div>

        {visibleProducts.length > 0 && (
          <div className="pager">
            <div className="pager-info">
              {visibleProducts.length === products.length
                ? <>All <strong>{products.length}</strong> parts</>
                : <><strong>{visibleProducts.length}</strong> of <strong>{products.length}</strong> parts</>}
            </div>
          </div>
        )}
      </div>
      </>
      )}

      {/* Add / Edit Product Modal */}
      {showModal && (
        <PartFormModal
          formData={formData} setFormData={setFormData}
          editingProduct={editingProduct} products={products}
          categoryOptions={categoryOptions} possibleDuplicate={possibleDuplicate} numberUsers={numberUsers} otherNumberUsers={otherNumberUsers} addingBrandOf={addingBrandOf}
          draft={draft} draftMargin={draftMargin}
          saveError={saveError} savingProduct={savingProduct} savedThisSession={savedThisSession}
          suggesting={suggesting} suggestFailed={suggestFailed} suggestPartDetails={suggestPartDetails}
          addAnotherRef={addAnotherRef} handleSave={handleSave} setShowModal={setShowModal}
          brandChipColor={brandChipColor}
          photoEditor={editingProduct && activeCompany ? (() => {
            // The part as it is now, so a photo changed here shows at once.
            const current = products.find((product) => product.id === editingProduct.id) ?? editingProduct;
            return (
              <PartPhotoEditor companyId={activeCompany.id} productId={current.id} name={current.name} photo={photoFor(current)}
                onChanged={(message) => { void reload(); setFeedback(message); }} />
            );
          })() : undefined}
        />
      )}

      {deleteCandidate && (
        <DeletePartModal
          deleteCandidate={deleteCandidate} setDeleteCandidate={setDeleteCandidate}
          deleteError={deleteError} deletingProduct={deletingProduct} confirmDelete={confirmDelete}
        />
      )}

      {/* One picker for every row's "add a photo". On a phone it offers the camera. */}
      <input ref={photoInputRef} type="file" accept="image/*" hidden onChange={handlePhotoChosen} />

      {detailPartId && activeCompany && (
        <PartDetailModal
          companyId={activeCompany.id} productId={detailPartId}
          onOpenPart={setDetailPartId}
          onClose={() => setDetailPartId(null)}
          onChanged={() => { void reload(); }}
          fitmentSuggestions={compatibilitySuggestions(products)}
          onEdit={(productId) => {
            const product = products.find((row) => row.id === productId);
            setDetailPartId(null);
            if (product) handleEdit(product);
          }}
          onAddBrand={(productId) => {
            const product = products.find((row) => row.id === productId);
            setDetailPartId(null);
            if (product) handleAddBrand(product);
          }}
        />
      )}

      {mergeCandidate && activeCompany && (
        <MergePartModal
          duplicate={mergeCandidate} products={products} companyId={activeCompany.id}
          onClose={() => setMergeCandidate(null)} onMerged={afterMerge}
        />
      )}

      {showUpload && (
        <UploadListModal
          partCount={products.length} reading={importing} error={importError}
          accept={`${SPREADSHEET_ACCEPT},${SCANNABLE_IMPORT_ACCEPT}`}
          onFile={(file) => { void beginImport(file); }}
          onDownload={downloadPriceList}
          onClose={() => setShowUpload(false)}
        />
      )}

      {costSheet && importMode === 'update' && (
        <StockSheetModal
          fileName={costSheet.fileName} rows={costSheet.newParts} guessedFields={costSheet.guessedFields}
          products={plannedProducts ?? products} companyName={activeCompany?.name ?? ''}
          saving={applyingCosts} progress={costProgress} error={importError}
          onCancel={() => setCostSheet(null)}
          onSomethingElse={() => { setImportError(''); setImportMode(fallbackMode); }}
          onSave={applySheetPlan}
        />
      )}

      {costSheet && importMode !== 'update' && (
        <ImportFromFileModal
          costSheet={costSheet} setCostSheet={setCostSheet}
          products={plannedProducts ?? products} activeCompany={activeCompany}
          importMode={importMode} setImportMode={setImportMode}
          costColumn={costColumn} setCostColumn={setCostColumn}
          idColumn={idColumn} setIdColumn={setIdColumn}
          excludedRows={excludedRows} setExcludedRows={setExcludedRows}
          excludedNew={excludedNew} setExcludedNew={setExcludedNew}
          excludedDetails={excludedDetails} setExcludedDetails={setExcludedDetails}
          applyingCosts={applyingCosts} costProgress={costProgress} importError={importError}
          applyCostPlan={applyCostPlan} applyNewParts={applyNewParts} applyDetailPlan={applyDetailPlan}
        />
      )}
    </div>
  );
}
