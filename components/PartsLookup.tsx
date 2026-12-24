'use client';

/**
 * Parts Lookup: search a supplier's price list (the JCB dealer price list) by part number or words,
 * as a reference only. Nothing here is added to Stock.
 *
 * The owner (December 2026): "can you make a lookup feature in which it's not added in the inventory
 * but it's added as the reference for me, just to find the product". The list is uploaded here once
 * (and again whenever a new one comes), and each result says whether the part is already in Stock.
 * Each part can be given the shop's own local names ("kamani"), which the search also finds it by
 * (components/LocalNamesDialog.tsx).
 * Rules: lib/reference-parts.ts and lib/part-types.ts. Server: app/api/reference.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, ChevronLeft, ChevronRight, ExternalLink, FileSearch, Languages, LayoutGrid, List, RefreshCw, Search, Upload } from 'lucide-react';
import { useCompanyTable } from '@/lib/useCompanyTable';
import { usePartPhotos } from '@/lib/usePartPhotos';
import PartPhoto from '@/components/PartPhoto';
import LocalNamesDialog from '@/components/LocalNamesDialog';
import { wholeMoney } from '@/lib/money';
import { MACHINES, PART_TYPES } from '@/lib/part-types';
import {
  DEFAULT_BRAND, IMPORT_CHUNK, listNameFromFile, partKey, photoSearchUrl, readReferenceSheet, type ReferencePart,
} from '@/lib/reference-parts';

type ReferenceList = { id: string; name: string; file_name: string; row_count: number; created_at: string; brand?: string };
type SearchResult = { list: ReferenceList | null; rows: ReferencePart[]; total: number; page: number; pageSize: number };
type Product = { id: string; part_number: string; name: string; current_stock: number | string; other_numbers?: string[] | null; oem_number?: string | null; image_url?: string | null };

const FITS_CHOICES = [
  { value: '', label: 'Any machine model' },
  { value: 'Yes', label: 'Fits the 3DX' },
  { value: 'Check (older 3D)', label: 'Older 3D (check)' },
];

async function readJson<T>(response: Response, fallback: string): Promise<T> {
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error((data && typeof data.error === 'string' && data.error) || fallback);
  return data as T;
}

/** Boxes or a plain list, remembered in this browser (a convenience only). */
const VIEW_KEY = 'jde-lookup-view';
type View = 'boxes' | 'list';

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function PartsLookup() {
  const { rows: products, activeCompany } = useCompanyTable<Product>('products');
  // Your own photo of a part you stock, shown in its box (lib/usePartPhotos.ts).
  const photoFor = usePartPhotos();
  const companyId = activeCompany?.id ?? '';
  const [query, setQuery] = useState('');
  const [partType, setPartType] = useState('');
  const [machine, setMachine] = useState('');
  const [fits, setFits] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [upload, setUpload] = useState<{ stage: string; done: number; total: number } | null>(null);
  const [refreshingCategories, setRefreshingCategories] = useState<{ scanned: number; changed: number } | null>(null);
  const [categoryRevision, setCategoryRevision] = useState(0);
  // The part whose local names are open for changing.
  const [naming, setNaming] = useState<ReferencePart | null>(null);
  // Each part in its own box by default, as the owner asked; the table is the List view.
  const [view, setView] = useState<View>('boxes');
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(VIEW_KEY); } catch { /* private window: boxes */ }
    if (saved === 'list') { const timer = setTimeout(() => setView('list'), 0); return () => clearTimeout(timer); }
  }, []);
  const chooseView = (next: View) => {
    setView(next);
    try { localStorage.setItem(VIEW_KEY, next); } catch { /* kept for this visit only */ }
  };
  const fileInput = useRef<HTMLInputElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  // Only the newest search may fill the table: an older one finishing late must not replace it.
  const latest = useRef(0);
  const categoryAbort = useRef<AbortController | null>(null);
  // Leaving the page or switching company must not keep sending category batches in the background.
  useEffect(() => () => { categoryAbort.current?.abort(); }, [companyId]);

  const runSearch = useCallback(async () => {
    if (!companyId) return;
    const ticket = ++latest.current;
    setSearching(true);
    try {
      const params = new URLSearchParams({ companyId, q: query, type: partType, machine, fits, page: String(page) });
      const data = await readJson<SearchResult>(await fetch(`/api/reference?${params}`), 'The price list could not be searched.');
      if (ticket === latest.current) { setResult(data); setError(''); }
    } catch (problem) {
      if (ticket === latest.current) setError(problem instanceof Error ? problem.message : 'The price list could not be searched.');
    } finally {
      if (ticket === latest.current) setSearching(false);
    }
  }, [companyId, query, partType, machine, fits, page]);

  // Searches as you type, once typing pauses.
  useEffect(() => {
    const timer = setTimeout(() => { void runSearch(); }, 300);
    return () => clearTimeout(timer);
  }, [runSearch, categoryRevision]);

  useEffect(() => { searchBox.current?.focus(); }, []);

  // Each result's part number (and every other number a Stock part answers to), to say whether you
  // already stock it.
  const inStock = useMemo(() => {
    const byKey = new Map<string, Product[]>();
    for (const product of products) {
      for (const number of [product.part_number, product.oem_number, ...(product.other_numbers ?? [])]) {
        const key = partKey(number);
        if (key.length < 4) continue;
        const group = byKey.get(key) ?? [];
        if (!group.some(row => row.id === product.id)) group.push(product);
        byKey.set(key, group);
      }
    }
    return byKey;
  }, [products]);

  const changeFilter = (apply: () => void) => { apply(); setPage(1); };

  // A part's names changed: show them on every result with that part number straight away.
  const namesChanged = (partNumber: string, names: string[]) => {
    const key = partKey(partNumber);
    setResult((current) => current && {
      ...current,
      rows: current.rows.map((part) => (partKey(part.part_number) === key ? { ...part, local_names: names } : part)),
    });
  };

  const refreshCategories = async () => {
    const list = result?.list;
    if (!companyId || !list || refreshingCategories || upload) return;
    setError('');
    setNotice('');
    let scanned = 0;
    let changed = 0;
    let afterId = 0;
    const controller = new AbortController();
    categoryAbort.current = controller;
    setRefreshingCategories({ scanned, changed });
    try {
      for (;;) {
        const batch = await readJson<{ scanned: number; changed: number; nextCursor: number | null }>(
          await fetch('/api/reference/categories', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ companyId, listId: list.id, afterId }), signal: controller.signal,
          }), 'Categories could not be refreshed. You can safely try again.');
        scanned += batch.scanned;
        changed += batch.changed;
        setRefreshingCategories({ scanned, changed });
        if (batch.nextCursor === null) break;
        if (batch.nextCursor <= afterId) throw new Error('The refresh stopped making progress. You can safely try again.');
        afterId = batch.nextCursor;
      }
      setNotice(`Checked ${scanned.toLocaleString('en-IN')} parts and corrected ${changed.toLocaleString('en-IN')} categories. Prices, local names and Stock are unchanged.`);
      setPage(1);
      setCategoryRevision((revision) => revision + 1);
    } catch (problem) {
      if (!controller.signal.aborted) {
        setError(`${problem instanceof Error ? problem.message : 'Categories could not be refreshed.'} Completed corrections are saved; run Refresh categories again to finish.`);
      }
    } finally {
      if (categoryAbort.current === controller) {
        categoryAbort.current = null;
        setRefreshingCategories(null);
      }
    }
  };

  const namesButton = (part: ReferencePart, label: string) => (
    <button type="button" className="lookup-names-btn" onClick={() => setNaming(part)}
      aria-label={`Local names for ${part.part_number}`}>
      <Languages size={13} aria-hidden="true" /> {label}
    </button>
  );

  const nameChips = (part: ReferencePart) => (part.local_names?.length ? (
    <div className="lookup-names" data-testid="lookup-local-names">
      <span className="text-muted text-sm">Also called:</span>
      {part.local_names.map((name) => <span key={name} className="lookup-name-chip">{name}</span>)}
    </div>
  ) : null);

  const uploadList = async (file: File) => {
    const current = result?.list;
    if (current && !window.confirm(`Replace "${current.name}" (${current.row_count.toLocaleString('en-IN')} parts) with ${file.name}?`)) return;
    setError('');
    setNotice('');
    setUpload({ stage: 'Reading the file…', done: 0, total: 0 });
    try {
      const XLSX = await import('xlsx');
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error('This file has no sheet to read.');
      const cells = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true, blankrows: false });
      const { inputs, error: problem } = readReferenceSheet(cells);
      if (problem) throw new Error(problem);

      const name = listNameFromFile(file.name);
      const post = (body: Record<string, unknown>) => fetch('/api/reference/import', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ companyId, ...body }),
      });
      const { listId } = await readJson<{ listId: string }>(await post({ action: 'start', name, fileName: file.name }), 'The upload could not start.');
      for (let at = 0; at < inputs.length; at += IMPORT_CHUNK) {
        setUpload({ stage: 'Loading parts…', done: at, total: inputs.length });
        await readJson(await post({ action: 'rows', listId, rows: inputs.slice(at, at + IMPORT_CHUNK) }), 'Part of the list could not be loaded. Upload it again.');
      }
      setUpload({ stage: 'Finishing…', done: inputs.length, total: inputs.length });
      const { count } = await readJson<{ count: number }>(await post({ action: 'finish', listId }), 'The list could not be finished. Upload it again.');
      setNotice(`Loaded ${count.toLocaleString('en-IN')} parts from "${name}". ${current ? 'It replaces the old list. ' : ''}Nothing was added to Stock.`);
      setPage(1);
      await runSearch();
    } catch (problem) {
      setError(`${problem instanceof Error ? problem.message : 'The price list could not be loaded.'}${current ? ' The old list is still in use.' : ''}`);
    } finally {
      setUpload(null);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const list = result?.list ?? null;
  // Whose price list it is, as a tag on every part (scripts/reference-list-brand.sql). The owner
  // (December 2026): "in the parts lookup you have to add the tag of JCB to every part".
  const brand = list?.brand || DEFAULT_BRAND;
  const changeBrand = async () => {
    const typed = window.prompt('Whose price list is this? (for example JCB, CAT, HYVA)', brand);
    if (typed === null || !typed.trim()) return;
    setError('');
    try {
      const data = await readJson<{ list: ReferenceList }>(await fetch('/api/reference/list', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ companyId, brand: typed }),
      }), 'The brand could not be saved.');
      setResult((current) => current && { ...current, list: data.list });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'The brand could not be saved.');
    }
  };
  const totalPages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;
  const filtered = Boolean(query.trim() || partType || machine || fits);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Parts Lookup</h1>
          <p className="page-subtitle">
            Find any part in the supplier&apos;s price list by part number or name. A reference only: nothing here is added to your Stock.
          </p>
        </div>
        <div className="flex gap-2">
          <input ref={fileInput} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadList(file); }} />
          <button type="button" className="btn btn-secondary" disabled={!companyId || !list || Boolean(upload) || Boolean(refreshingCategories)} onClick={() => void refreshCategories()}>
            <RefreshCw size={16} /> {refreshingCategories ? 'Refreshing categories...' : 'Refresh categories'}
          </button>
          <button type="button" className={`btn ${list ? 'btn-secondary' : 'btn-primary'}`} disabled={!companyId || Boolean(upload) || Boolean(refreshingCategories)} onClick={() => fileInput.current?.click()}>
            <Upload size={16} /> {list ? 'Upload a new list' : 'Upload a price list'}
          </button>
        </div>
      </div>

      {error && <div className="alert alert-danger mb-4" role="alert">{error}</div>}
      {notice && <div className="alert alert-success mb-4" role="status">{notice}</div>}
      {refreshingCategories && <div className="alert alert-info mb-4" role="status">
        Checking the full price list: {refreshingCategories.scanned.toLocaleString('en-IN')} parts checked,
        {' '}{refreshingCategories.changed.toLocaleString('en-IN')} categories corrected. Keep this page open until it finishes.
      </div>}
      {upload && (
        <div className="card mb-4" style={{ padding: '14px 16px' }} role="status" data-testid="lookup-upload">
          <div className="flex justify-between text-sm" style={{ marginBottom: 6 }}>
            <strong>{upload.stage}</strong>
            {upload.total > 0 && <span className="text-muted">{upload.done.toLocaleString('en-IN')} of {upload.total.toLocaleString('en-IN')} parts</span>}
          </div>
          <div className="progress-track"><div style={{ width: `${upload.total ? Math.round((upload.done / upload.total) * 100) : 5}%` }} /></div>
        </div>
      )}

      {result && !list ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon"><FileSearch size={22} /></div>
            <p className="empty-state-title">No price list loaded yet</p>
            <p className="empty-state-desc">
              Upload the supplier&apos;s price list (an Excel file such as the JCB Dealer Price List, with a part number and a description column).
              You can then search every part in it here. It is kept only as a reference: none of it goes into Stock.
            </p>
          </div>
        </div>
      ) : (
        <div className="table-wrap">
          <div className="tbl-toolbar" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div className="tbl-toolbar-title">
              <strong className="flex items-center gap-2" style={{ flexWrap: 'wrap' }}>
                {list && <span className="lookup-brand" data-testid="lookup-list-brand">{brand}</span>}
                {list ? list.name : 'Price list'}
                {list && (
                  <button type="button" className="btn btn-ghost btn-sm" style={{ padding: '1px 6px', fontWeight: 500 }} onClick={() => void changeBrand()}>
                    Change brand
                  </button>
                )}
              </strong>
              {list && <small>{list.row_count.toLocaleString('en-IN')} parts · loaded {shortDate(list.created_at)}</small>}
            </div>
            <div className="tabs" role="group" aria-label="Show results as">
              <button type="button" aria-pressed={view === 'boxes'} className={`tab ${view === 'boxes' ? 'active' : ''}`} onClick={() => chooseView('boxes')}>
                <LayoutGrid size={14} /> Boxes
              </button>
              <button type="button" aria-pressed={view === 'list'} className={`tab ${view === 'list' ? 'active' : ''}`} onClick={() => chooseView('list')}>
                <List size={14} /> List
              </button>
            </div>
          </div>
          <div className="flex gap-2" style={{ flexWrap: 'wrap', padding: '0 16px 12px' }}>
            <button type="button" className={`btn ${!machine && fits === 'Yes' ? 'btn-primary' : 'btn-secondary'}`}
              aria-pressed={!machine && fits === 'Yes'}
              onClick={() => changeFilter(() => { setMachine(''); setFits('Yes'); })}>
              JCB 3DX parts
            </button>
            <div className="part-picker-field" style={{ flex: '1 1 280px' }}>
              <Search size={15} aria-hidden="true" className="text-muted" />
              <input ref={searchBox} className="form-input" type="search" aria-label="Search the price list" autoComplete="off"
                placeholder="Part number, words or local name, e.g. 332/Y7055 or boom seal kit" value={query}
                onChange={(event) => changeFilter(() => setQuery(event.target.value))} />
            </div>
            <select className="form-input form-select" style={{ width: 'auto' }} aria-label="Part type" value={partType} onChange={(event) => changeFilter(() => setPartType(event.target.value))}>
              <option value="">All part types</option>
              {PART_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
            <select className="form-input form-select" style={{ width: 'auto' }} aria-label="Machine" value={machine} onChange={(event) => changeFilter(() => setMachine(event.target.value))}>
              <option value="">All machines</option>
              {MACHINES.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <select className="form-input form-select" style={{ width: 'auto' }} aria-label="Fits the 3DX" value={fits} onChange={(event) => changeFilter(() => setFits(event.target.value))}>
              {FITS_CHOICES.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}
            </select>
          </div>
          <p className="text-muted text-sm" style={{ padding: '0 16px 12px', margin: 0 }}>
            Categories follow the component: a bucket pin is in Pins &amp; Bushes, a hydraulic hose in Hoses &amp; Pipes.
            {' '}Use Refresh categories once to correct an existing list. 3DX results use the supplier&apos;s model tags; confirm exact fitment by serial number.
          </p>

          {view === 'boxes' ? (
            <div className="lookup-grid">
              {(result?.rows ?? []).map((part) => {
                const matches = inStock.get(partKey(part.part_number)) ?? [];
                const stocked = matches.length === 1 ? matches[0] : undefined;
                const qty = stocked ? Number(stocked.current_stock) || 0 : 0;
                return (
                  <div key={`${part.part_number}-${part.description}`} className={`lookup-card ${stocked && qty > 0 ? 'is-stocked' : ''}`}
                    data-testid="lookup-row" data-fits={part.fits_3dx} data-type={part.part_type} data-machine={part.machine}>
                    <div className="lookup-card-top">
                      <span className="lookup-card-ids">
                        <span className="lookup-brand" data-testid="lookup-brand">{brand}</span>
                        <span className="pn-chip" title={part.part_number}>{part.part_number}</span>
                      </span>
                      {part.fits_3dx === 'Yes' && <span className="badge badge-success">Fits 3DX</span>}
                      {part.fits_3dx === 'Check (older 3D)' && <span className="badge badge-warning" title="Tagged for the older JCB 3D: check before selling it for a 3DX">Older 3D</span>}
                    </div>
                    <div className="flex gap-2" style={{ alignItems: 'flex-start' }}>
                      {stocked && photoFor(stocked)?.url && <PartPhoto url={photoFor(stocked)?.url} name={stocked.name} size={44} />}
                      <div style={{ minWidth: 0 }}>
                        <div className="lookup-card-name" title={part.description}>{part.description || 'No description'}</div>
                        <div className="lookup-card-meta">{part.part_type} · {part.machine}</div>
                      </div>
                    </div>
                    {nameChips(part)}
                    <div className="flex gap-2" style={{ flexWrap: 'wrap' }}>
                      {/* Pictures of the part, to know it on sight: an image search on its JCB number. */}
                      <a className="lookup-photo-link" href={photoSearchUrl(part, brand)} target="_blank" rel="noopener noreferrer"
                        aria-label={`See photos of ${part.part_number}`}>
                        <Camera size={13} aria-hidden="true" /> See photos <ExternalLink size={11} aria-hidden="true" />
                      </a>
                      {namesButton(part, part.local_names?.length ? 'Local names' : 'Add local name')}
                    </div>
                    <div className="lookup-card-price">
                      <span className="lookup-card-mrp">{part.mrp === null ? '—' : `₹${wholeMoney(Number(part.mrp))}`}</span>
                      <span className="text-muted text-sm">MRP</span>
                      {part.dealer_price !== null && <span className="text-muted text-sm">· Dealer ₹{wholeMoney(Number(part.dealer_price))}</span>}
                    </div>
                    <div className="lookup-card-foot">
                      <span>{[part.gst_percent === null ? '' : `GST ${Number(part.gst_percent)}%`, part.hsn_code ? `HSN ${part.hsn_code}` : ''].filter(Boolean).join(' · ')}</span>
                      {matches.length > 1 ? <div>
                          <strong>Check {matches.length} matching records</strong>
                          {matches.map(row => <div key={row.id}>{row.part_number} · {row.name} · Qty {row.current_stock}</div>)}
                        </div> : stocked
                        ? (qty > 0
                          ? <span className="badge badge-success" title={stocked.name}>{qty} in stock</span>
                          : <span title={stocked.name}>{qty < 0 ? 'Short by ' + Math.abs(qty) : 'In your list, 0 left'}</span>)
                        : <span>Not stocked</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="erp-table" style={{ minWidth: 1060 }}>
              <thead>
                <tr>
                  <th>Part no</th><th>Description</th><th>Part type</th><th>Machine</th><th>3DX</th>
                  <th className="text-right">Dealer price (₹)</th><th className="text-right">MRP (₹)</th><th className="text-right">GST</th><th>HSN</th><th>In your Stock</th><th>Photos</th>
                </tr>
              </thead>
              <tbody>
                {(result?.rows ?? []).map((part) => {
                  const matches = inStock.get(partKey(part.part_number)) ?? [];
                const stocked = matches.length === 1 ? matches[0] : undefined;
                  const qty = stocked ? Number(stocked.current_stock) || 0 : 0;
                  return (
                    <tr key={`${part.part_number}-${part.description}`} data-testid="lookup-row" data-fits={part.fits_3dx} data-type={part.part_type} data-machine={part.machine}>
                      <td style={{ whiteSpace: 'nowrap' }}><span className="lookup-brand" data-testid="lookup-brand">{brand}</span> <span className="pn-chip">{part.part_number}</span></td>
                      <td style={{ minWidth: 220 }}>
                        <div>{part.description}</div>
                        {nameChips(part)}
                        <div style={{ marginTop: 4 }}>{namesButton(part, part.local_names?.length ? 'Local names' : 'Add local name')}</div>
                      </td>
                      <td className="text-sm">{part.part_type}</td>
                      <td className="text-sm text-muted">{part.machine}</td>
                      <td>
                        {part.fits_3dx === 'Yes' && <span className="badge badge-success">Fits 3DX</span>}
                        {part.fits_3dx === 'Check (older 3D)' && <span className="badge badge-warning" title="Tagged for the older JCB 3D: check before selling it for a 3DX">Older 3D</span>}
                      </td>
                      <td className="text-right">{part.dealer_price === null ? '' : wholeMoney(Number(part.dealer_price))}</td>
                      <td className="text-right font-semibold">{part.mrp === null ? '' : wholeMoney(Number(part.mrp))}</td>
                      <td className="text-right text-sm">{part.gst_percent === null ? '' : `${Number(part.gst_percent)}%`}</td>
                      <td className="text-sm text-muted">{part.hsn_code}</td>
                      <td className="text-sm">
                        {matches.length > 1 ? <div>
                          <strong>Check {matches.length} matching records</strong>
                          {matches.map(row => <div key={row.id}>{row.part_number} · {row.name} · Qty {row.current_stock}</div>)}
                        </div> : stocked
                          ? (qty > 0
                            ? <span className="badge badge-success" title={stocked.name}>{qty} in stock</span>
                            : <span className="text-muted" title={stocked.name}>{qty < 0 ? 'Short by ' + Math.abs(qty) : 'In your list, 0 left'}</span>)
                          : <span className="text-muted">Not stocked</span>}
                      </td>
                      <td>
                        <a className="lookup-photo-link" href={photoSearchUrl(part, brand)} target="_blank" rel="noopener noreferrer" aria-label={`See photos of ${part.part_number}`}>
                          <Camera size={13} aria-hidden="true" /> Photos
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          )}

          {result && result.rows.length === 0 && (
            <div className="empty-state">
              <p className="empty-state-title">{filtered ? 'Nothing in the list matches' : 'The list is empty'}</p>
              <p className="empty-state-desc">Try fewer words, part of the part number, or clear a filter.</p>
            </div>
          )}

          {result && result.total > 0 && (
            <div className="pager">
              <div className="pager-info" aria-live="polite">
                {searching ? 'Searching…' : <>
                  <strong>{result.total.toLocaleString('en-IN')}</strong> {result.total === 1 ? 'part' : 'parts'}
                  {totalPages > 1 && <> · page {result.page} of {totalPages.toLocaleString('en-IN')}</>}
                </>}
              </div>
              {totalPages > 1 && (
                <div className="pager-controls">
                  <button type="button" className="pager-btn" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={15} /></button>
                  <button type="button" className="pager-btn" aria-label="Next page" disabled={page >= totalPages} onClick={() => setPage(page + 1)}><ChevronRight size={15} /></button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {naming && (
        <LocalNamesDialog companyId={companyId} part={naming} onClose={() => setNaming(null)}
          onChange={(names) => namesChanged(naming.part_number, names)} />
      )}
    </div>
  );
}
