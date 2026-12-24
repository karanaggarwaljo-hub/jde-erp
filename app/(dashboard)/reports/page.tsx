'use client';
import { purchaseDue } from '@/lib/purchase-balance';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { CalendarRange, Download, Printer, TrendingUp, TrendingDown, ShoppingBag, Wallet, Receipt, IndianRupee, AlertCircle, PackageCheck, Percent } from 'lucide-react';
import { printCurrentPage } from '@/lib/client-export';
import { useCompanyTable } from '@/lib/useCompanyTable';
import AIReportSummary from '@/components/AIReportSummary';
import AIInsightsCard from '@/components/AIInsightsCard';
import ProfitReport from '@/components/reports/ProfitReport';
import { AGE_BUCKETS, agingFrom, type AgeBucket } from '@/lib/aging';
import { invoiceBalanceDue } from '@/lib/invoice-balance';
import { stockValueLookup, type StockLayerLike } from '@/lib/stock-value';
import {
  PRESET_LABELS, daysInPeriod, filterToPeriod, financialYearLabel, formatPeriod, isAllTime,
  periodFor, previousPeriod, todayIso, type Period, type PeriodPreset,
} from '@/lib/report-period';
import { periodWriteoffs, costOfSales, grossProfit, gstPosition, outputTaxSplit, type GstPosition, type OutputTaxSplit, type PeriodConsumption, type PeriodInvoiceItem } from '@/lib/period-accounts';
import { isCountedSale, type Customer as SalesCustomer, type Invoice as SalesInvoice, type InvoiceItem as SalesInvoiceItem } from '@/lib/sales-types';
import { invoicePrintDoc } from '@/lib/invoice-print-doc';
import { type SalesReturnRow } from '@/lib/client-sales-returns';
import { type TallyCompany } from '@/lib/tally-invoice';
import { gstSummary } from '@/lib/gst-summary';

type ReportType = 'pnl' | 'profit' | 'sales' | 'stock' | 'gst' | 'aging' | 'advice';

/** The tabs, in plain words. AI Advice is what the Analytics screen used to be: the owner chose to
 *  fold it in here rather than keep a screen that mostly repeated this one and What to Order. */
const REPORT_TABS: Array<{ key: ReportType; label: string }> = [
  { key: 'pnl', label: 'Profit & Loss' },
  { key: 'profit', label: 'Profit by Part' },
  { key: 'sales', label: 'Sales' },
  { key: 'stock', label: 'Stock Value' },
  { key: 'gst', label: 'GST' },
  { key: 'aging', label: 'Unpaid Bills' },
  { key: 'advice', label: 'AI Advice' },
];

type Invoice = { id: string; customer: string; date: string; total: number; paid: number; status: string; settlement_write_off: number; gst_amount: number | null; place_of_supply?: string | null };
type PurchaseOrder = { id: string; supplier: string; date: string; total: number; paid: number; status: string; gst_amount: number | null };
type Expense = { amount: number; date: string };
type Product = { id: string; name: string; part_number: string; brand: string; category: string; current_stock: number; cost_price: number; sale_price: number; hsn_code?: string | null };

/** How a bill's payment reads on the Sales tab. */
const STATUS_LABELS: Record<string, { label: string; badge: string }> = {
  paid: { label: 'Paid', badge: 'badge-success' },
  partial: { label: 'Part paid', badge: 'badge-warning' },
  unpaid: { label: 'Unpaid', badge: 'badge-danger' },
};
const SALES_ROWS_SHOWN = 25;

const BUCKET_COLORS: Record<AgeBucket, string> = { '0-30': 'var(--color-success)', '31-60': 'var(--chart-amber)', '61-90': 'var(--chart-orange)', '90+': 'var(--color-danger)' };
const BUCKET_BG: Record<AgeBucket, string> = { '0-30': 'var(--color-success-bg)', '31-60': 'var(--amber-tint)', '61-90': 'color-mix(in srgb, var(--chart-orange) 12%, var(--surface))', '90+': 'var(--color-danger-bg)' };
const CATEGORY_COLORS = ['var(--chart-amber)', 'var(--chart-blue)', 'var(--color-success)', 'var(--chart-violet)', 'var(--chart-pink)', 'var(--chart-teal)'];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-04-01" -> "1 Apr 2026". Parsed by hand rather than via toLocaleDateString so the string
 *  is identical on the server and in the browser (no locale/timezone hydration mismatch). */
function formatDay(iso: string) {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day || month > 12) return iso;
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

function Kpi({ title, value, icon: Icon, color, bg, note }: { title: string; value: string; icon: LucideIcon; color: string; bg: string; note?: string | null }) {
  return (
    <div className="kpi-card" style={{ '--kpi-color': color, '--kpi-color-bg': bg } as React.CSSProperties}>
      <div className="flex justify-between items-center">
        <span className="kpi-label">{title}</span>
        <div className="kpi-icon-wrap"><Icon size={18} /></div>
      </div>
      <div className="kpi-value">{value}</div>
      {/* Only ever rendered when there is a real like-for-like period to compare against. */}
      {note && <div className="kpi-change text-muted" style={{ fontSize: '12px' }}>{note}</div>}
    </div>
  );
}

function ValueBars({ rows }: { rows: Array<{ label: string; value: number; color: string }> }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return (
    <div className="category-bars">
      {rows.map((row) => (
        <div key={row.label}>
          <div className="flex justify-between mb-1"><strong>{row.label}</strong><span>₹{row.value.toLocaleString()}</span></div>
          <div className="progress-track"><div style={{ width: `${Math.min(100, (Math.abs(row.value) / max) * 100)}%`, background: row.color }} /></div>
        </div>
      ))}
    </div>
  );
}

/** GST panel. Every figure comes from what the documents themselves record — see
 *  lib/period-accounts.ts. It used to divide invoice and purchase totals by 1.18 and present the
 *  difference as tax collected, whatever the invoices actually said, which on real records meant
 *  reporting thousands of rupees of output tax that had never been charged to anybody.
 *
 *  The CGST/SGST rows are the payable split in half, which only holds for supply within the state.
 *  Place of supply is not recorded anywhere in the app, so that is stated as an assumption. */
function GstLiabilityPanel({ title, subtitle, position, split, carriedForward = 0 }: { title: string; subtitle: string; position: GstPosition; split: OutputTaxSplit; carriedForward?: number }) {
  const { outputTax, inputTax, netPayable, anyTaxRecorded, invoiceCount, invoicesWithTax, purchaseCount, purchasesWithTax } = position;
  return (
    <div className="card">
      <div className="card-header">
        <div>
          <h3 className="card-title">{title}</h3>
          <p className="text-muted text-sm">{subtitle}</p>
        </div>
      </div>

      {!anyTaxRecorded ? (
        <div className="empty-state">
          <p className="empty-state-title">No GST recorded on any document</p>
          <p className="empty-state-desc">
            None of the {invoiceCount} invoice{invoiceCount === 1 ? '' : 's'} or {purchaseCount} purchase
            order{purchaseCount === 1 ? '' : 's'} on file carries a GST amount, so there is nothing to
            summarise here. Set a GST rate when billing a sale or recording a purchase and this fills in
            from those documents.
          </p>
        </div>
      ) : (
        <>
          <div className="report-line">
            <span className="flex flex-col"><span>Output GST charged</span><small className="text-muted">Recorded on {invoicesWithTax} of {invoiceCount} invoice{invoiceCount === 1 ? '' : 's'}</small></span>
            <strong>₹{outputTax.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong>
          </div>
          <div className="report-line">
            <span className="flex flex-col"><span>Less: input tax credit</span><small className="text-muted">Recorded on {purchasesWithTax} of {purchaseCount} received purchase{purchaseCount === 1 ? '' : 's'}</small></span>
            <strong className="text-success">- ₹{inputTax.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong>
          </div>
          <div className="report-total mt-4">
            <div><strong>Net GST payable</strong><small>Output GST less input tax credit</small></div>
            <strong>₹{netPayable.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong>
          </div>
          {carriedForward > 0 && (
            <div className="report-line">
              <span className="flex flex-col"><span>Input credit left over</span><small className="text-muted">More GST was paid on purchases than charged on sales; it carries forward to the next return</small></span>
              <strong className="text-success">₹{carriedForward.toLocaleString(undefined, { maximumFractionDigits: 0 })}</strong>
            </div>
          )}
          <div className="mt-4">
            <p className="text-muted text-sm">Output GST by kind, from each bill&apos;s place of supply:</p>
            <div className="report-line"><span className="text-muted">IGST (sales to other states)</span><span className="font-semibold">₹{split.igst.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span></div>
            <div className="report-line"><span className="text-muted">CGST</span><span className="font-semibold">₹{split.cgst.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span></div>
            <div className="report-line"><span className="text-muted">{split.stateTaxName}</span><span className="font-semibold">₹{split.stateTax.toLocaleString(undefined, { maximumFractionDigits: 0 })}</span></div>
            <p className="text-muted text-sm mt-2">
              Input tax credit is set off against these as the GST rules allow when the return is filed.
              {(invoicesWithTax < invoiceCount || purchasesWithTax < purchaseCount) && ' Documents with no GST recorded contribute nothing above.'}
              {' '}Credit notes for returned goods are not adjusted here. Treat this as indicative, not as a filed return.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

export default function ReportsPage() {
  const [reportType, setReportType] = useState<ReportType>('pnl');
  // The old Analytics address sends people to ?tab=advice. Read once on arrival, straight from
  // window.location as lib/use-entry-intent.ts does, so the page needs no Suspense wrapper.
  useEffect(() => {
    const timer = setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      const tab = REPORT_TABS.find((each) => each.key === params.get('tab'));
      if (!tab) return;
      setReportType(tab.key);
      // Taken out of the address once used, so a refresh after choosing another tab keeps that one.
      params.delete('tab');
      const rest = params.toString();
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  const [feedback, setFeedback] = useState('');
  // Which stretch of time the figures below cover. Read once from the browser's own clock, so
  // "this month" means the month the person is standing in, not the month it is in UTC.
  const [preset, setPreset] = useState<PeriodPreset>('all');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const { rows: invoices, activeCompany, error: invoicesError } = useCompanyTable<Invoice>('invoices');
  const { rows: purchaseOrders, error: purchaseOrdersError } = useCompanyTable<PurchaseOrder>('purchase_orders');
  // Each buyer's GSTIN, which decides IGST against CGST + SGST/UTGST on their bills.
  const { rows: customers } = useCompanyTable<{ id: string; name: string; gstin?: string | null }>('customers');
  const { rows: expenses, error: expensesError } = useCompanyTable<Expense>('expenses');
  const { rows: products, error: productsError } = useCompanyTable<Product>('products');
  const { rows: stockLayers, error: stockLayersError } = useCompanyTable<StockLayerLike>('stock_layers');
  // What each sale actually cost is recorded line by line against the batches it drew on. Without
  // these two the screen can only guess at cost, which is what it used to do.
  const { rows: invoiceItems, error: invoiceItemsError } = useCompanyTable<PeriodInvoiceItem>('invoice_items');
  const { rows: consumptions, error: consumptionsError } = useCompanyTable<PeriodConsumption>('stock_consumptions');
  // For the GST tab's B2B / B2C split and HSN summary, worked out from each bill as it prints.
  const { rows: salesReturns } = useCompanyTable<SalesReturnRow>('sales_returns');
  const [showAllSales, setShowAllSales] = useState(false);

  // Every report here is summed from those five tables. A failed read would simply produce smaller
  // totals, which is indistinguishable from a quiet month — and these are the figures most likely
  // to be read as fact, printed, or handed to an accountant.
  const dataError = invoicesError ?? purchaseOrdersError ?? expensesError ?? productsError ?? stockLayersError
    ?? invoiceItemsError ?? consumptionsError;

  // The period, and everything dated that falls inside it. Every trading figure below is summed
  // from these filtered lists, never from the full tables — the screen used to total every record
  // ever recorded, so there was no way to ask what a month made.
  const period: Period = preset === 'custom'
    ? { start: customStart || null, end: customEnd || null }
    : periodFor(preset, todayIso(new Date()));
  // Sales that happened: parked drafts and cancelled bills are not sales (lib/sales-types.ts).
  const salesInvoices = invoices.filter(isCountedSale);
  const periodInvoices = filterToPeriod(salesInvoices, (row) => row.date, period);
  const periodPurchaseOrders = filterToPeriod(purchaseOrders, (row) => row.date, period);
  const periodExpenses = filterToPeriod(expenses, (row) => row.date, period);

  const totalRevenue = periodInvoices.reduce((t, i) => t + Number(i.total || 0), 0);
  // The GST inside those bills is collected for the government, not earned: profit is worked from
  // sales before it (lib/period-accounts.ts grossProfit).
  const gstCollected = Math.round(periodInvoices.reduce((t, i) => t + Number(i.gst_amount || 0), 0) * 100) / 100;
  const netSales = Math.round((totalRevenue - gstCollected) * 100) / 100;
  const totalPurchaseSpend = periodPurchaseOrders.reduce((t, p) => t + Number(p.total || 0), 0);
  const totalExpenses = periodExpenses.reduce((t, e) => t + Number(e.amount || 0), 0);
  // Sales less what those sales cost, from the batches the goods actually came out of. This used
  // to be sales less everything bought in the same window, which made buying stock look like a
  // loss and selling old stock look like pure profit. See lib/period-accounts.ts.
  // A part's cost price today, for sales drawn from stock that went in at ₹0 (lib/period-accounts.ts).
  const costById = new Map(products.map((product) => [product.id, Number(product.cost_price) || 0]));
  const costToday = (productId: string) => costById.get(productId) ?? 0;
  const cost = costOfSales(periodInvoices, invoiceItems, consumptions, costToday);
  // This period's sales against this period's cost. It used to be handed every invoice ever made,
  // so any period but "All time" set all-time sales against one period's cost.
  const profit = grossProfit(periodInvoices, cost);
  // Null when any line has no recorded cost: no figure at all beats a flattering one.
  const grossMargin = profit?.grossProfit ?? null;
  const writeoffs = periodWriteoffs(salesInvoices, period);
  const netResult = grossMargin === null ? null : grossMargin - totalExpenses - writeoffs;

  const allSalesRows = [...periodInvoices].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const salesRows = showAllSales ? allSalesRows : allSalesRows.slice(0, SALES_ROWS_SHOWN);
  // Who bought the most in the period, with what they still owe on those bills.
  const salesByCustomer = Array.from(periodInvoices.reduce((map, invoice) => {
    const name = invoice.customer?.trim() || 'Walk-in Customer';
    const entry = map.get(name) ?? { name, bills: 0, total: 0, due: 0 };
    entry.bills += 1;
    entry.total += Number(invoice.total || 0);
    entry.due += invoiceBalanceDue(invoice);
    map.set(name, entry);
    return map;
  }, new Map<string, { name: string; bills: number; total: number; due: number }>()).values()).sort((a, b) => b.total - a.total);
  const avgOrderValue = periodInvoices.length > 0 ? totalRevenue / periodInvoices.length : 0;
  const salesOutstandingDue = periodInvoices.reduce((t, i) => t + invoiceBalanceDue(i), 0);

  // Valued by the one shared rule, each batch at what that batch cost (lib/stock-value.ts). This
  // screen used to multiply by the cost_price field while Inventory and the Dashboard used the
  // batches, so the same stock was reported here as ₹31,53,256 and there as ₹31,08,287.
  const stockValueFor = stockValueLookup(stockLayers);
  const stockByCategory = new Map<string, { count: number; qty: number; cost: number; retail: number }>();
  for (const p of products) {
    const entry = stockByCategory.get(p.category) ?? { count: 0, qty: 0, cost: 0, retail: 0 };
    entry.count += 1;
    entry.qty += Number(p.current_stock || 0);
    entry.cost += stockValueFor(p);
    entry.retail += Number(p.current_stock || 0) * Number(p.sale_price || 0);
    stockByCategory.set(p.category, entry);
  }
  const stockRows = Array.from(stockByCategory.entries()).sort((a, b) => b[1].cost - a[1].cost);
  // Stock that went in with no cost or no sale price counts as ₹0 in those columns.
  const inStock = products.filter((p) => Number(p.current_stock || 0) > 0);
  const missingNumbers = inStock.filter(p => !p.part_number?.trim());
  const inStockNoCost = inStock.filter((p) => stockValueFor(p) <= 0).length;
  const inStockNoPrice = inStock.filter((p) => !(Number(p.sale_price) > 0)).length;
  const totalStockUnits = products.reduce((t, p) => t + Number(p.current_stock || 0), 0);
  const totalCostValue = stockRows.reduce((t, [, row]) => t + row.cost, 0);
  const totalRetailValue = stockRows.reduce((t, [, row]) => t + row.retail, 0);
  const stockCategoryMix = stockRows
    .map(([category, row], index) => ({ category, amount: row.cost, share: totalCostValue > 0 ? Math.round((row.cost / totalCostValue) * 100) : 0, color: CATEGORY_COLORS[index % CATEGORY_COLORS.length] }))
    .sort((a, b) => b.amount - a.amount);
  // AI Advice's list of the parts holding the most money, valued by the same batch rule.
  const topByStockValue = products
    .map((product) => ({ ...product, value: stockValueFor(product) }))
    .filter((product) => product.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);

  // Only what the invoices and purchase orders themselves record. This used to divide every total
  // by 1.18 and call the difference tax collected, whichever rate the documents actually carried —
  // and on this company's records, not one of them carries any GST at all.
  // Input tax is claimed on purchases actually received, not on orders still on their way.
  const gst = gstPosition(periodInvoices, periodPurchaseOrders.filter((po) => po.status === 'received'));
  const creditCarriedForward = Math.max(0, Math.round((gst.inputTax - gst.outputTax) * 100) / 100);
  // B2B / B2C and the HSN-wise summary, from each bill as it prints (lib/gst-summary.ts).
  const gstReturn = gstSummary(periodInvoices.map((invoice) => invoicePrintDoc(invoice as unknown as SalesInvoice, {
    items: invoiceItems as unknown as SalesInvoiceItem[],
    customers: customers as unknown as SalesCustomer[],
    returns: salesReturns,
    parts: products,
    company: activeCompany as TallyCompany | null,
  })));
  const buyerGstins = new Map(customers.map((customer) => [customer.name, customer.gstin ?? null]));
  const gstSplit = outputTaxSplit(periodInvoices, { gstin: activeCompany?.gstin, state_code: activeCompany?.state_code }, (name) => buyerGstins.get(name));

  // Deliberately NOT scoped to the period, and labelled as such on screen. What a customer owes is
  // owed today whatever window the rest of the page is showing; filtering it by report period would
  // quietly drop older debt from a figure whose whole purpose is to surface exactly that.
  const today = new Date();
  const receivablesAging = agingFrom(
    invoices.map((inv) => ({ key: inv.customer, date: inv.date, due: invoiceBalanceDue(inv) })),
    today
  );
  const payablesAging = agingFrom(
    purchaseOrders.filter((po) => po.status === 'received').map((po) => ({ key: po.supplier, date: po.date, due: purchaseDue(po) })),
    today
  );
  const totalReceivablesDue = AGE_BUCKETS.reduce((t, b) => t + receivablesAging.totals[b], 0);
  const totalPayablesDue = AGE_BUCKETS.reduce((t, b) => t + payablesAging.totals[b], 0);

  // How the chosen period reads at the top of the page.
  const periodRange = formatPeriod(period);
  const fyLabel = financialYearLabel(period);
  const periodDays = daysInPeriod(period);
  const periodLine = [
    periodRange,
    fyLabel ? `FY ${fyLabel}` : null,
    periodDays ? `${periodDays} day${periodDays === 1 ? '' : 's'}` : null,
    `${periodInvoices.length} sale${periodInvoices.length === 1 ? '' : 's'}`,
  ].filter(Boolean).join(' · ');
  const statementScope = [activeCompany?.name, periodRange].filter(Boolean).join(' · ');
  // The span of everything on file, so an empty period can say whether there is anything at all.
  const datedRecords = [...invoices, ...purchaseOrders].map((row) => row.date).filter((date) => typeof date === 'string' && ISO_DATE.test(date)).sort();
  const earliestRecord = datedRecords[0] ?? null;
  const latestRecord = datedRecords[datedRecords.length - 1] ?? null;

  // The same length of time immediately before, so a month can be read against the month before it
  // rather than against nothing. Equal-length on purpose: comparing 31 days with 28 and calling the
  // difference a trend is how a report misleads. Null for All time, which has no "before".
  const comparison = previousPeriod(period);
  const priorInvoices = comparison ? filterToPeriod(salesInvoices, (row) => row.date, comparison) : [];
  const priorRevenue = comparison ? priorInvoices.reduce((t, i) => t + Number(i.total || 0), 0) : null;
  const priorExpenses = comparison
    ? filterToPeriod(expenses, (row) => row.date, comparison).reduce((t, e) => t + Number(e.amount || 0), 0)
    : null;
  const priorCost = comparison ? costOfSales(priorInvoices, invoiceItems, consumptions, costToday) : null;
  const priorProfit = comparison && priorCost ? grossProfit(priorInvoices, priorCost) : null;
  const priorNetResult = priorProfit?.grossProfit !== undefined && priorProfit?.grossProfit !== null && priorExpenses !== null
    ? priorProfit.grossProfit - priorExpenses - (comparison ? periodWriteoffs(salesInvoices, comparison) : 0)
    : null;

  /** "+18% on the 30 days before" — or null when there is nothing honest to compare against. A
   *  change from zero is left unsaid rather than reported as an infinite rise. */
  const changeOn = (now: number | null, before: number | null): string | null => {
    if (comparison === null || now === null || before === null || before === 0) return null;
    const pct = Math.round(((now - before) / Math.abs(before)) * 100);
    return `${pct >= 0 ? '+' : ''}${pct}% on the ${periodDays} days before`;
  };

  /** Share of net sales (before GST). Left as an em dash when there are no sales to divide by. */
  const pctOfRevenue = (value: number) => (netSales > 0 ? `${((value / netSales) * 100).toFixed(1)}%` : '—');

  // What the AI is told about scope. Without it, a summary of the Stock tab can describe stock as
  // though it were a figure for the chosen month, and a summary of a month can be written as though
  // it covered the whole year.
  const periodFacts = {
    period_covers: periodRange,
    period_is_all_records: isAllTime(period),
    compared_against: comparison ? formatPeriod(comparison) : null,
  };
  const asOfTodayFacts = {
    ...periodFacts,
    // Deliberately loud: these two tabs do not follow the period at all.
    figures_are_as_of_today_not_for_the_period: true,
  };

  // The Profit tab loads and summarises its own figures (components/reports/ProfitReport.tsx), and
  // AI Advice is itself the AI's answer, so neither has a summary or a CSV export here.
  const summaryData: Record<Exclude<ReportType, 'profit' | 'advice'>, unknown> = {
    // The AI is handed exactly what is on screen, including what is NOT known. It used to be told a
    // gross margin derived from purchases and described it back as healthy trading.
    pnl: {
      ...periodFacts,
      previous_period_revenue: priorRevenue,
      total_revenue: totalRevenue, total_purchase_spend: totalPurchaseSpend, total_expenses: totalExpenses, writeoffs,
      cost_of_goods_sold: cost.complete ? cost.cost : null,
      gross_profit: grossMargin, net_result: netResult,
      cost_is_incomplete: !cost.complete,
      lines_without_recorded_cost: cost.linesWithoutCost,
    },
    sales: { ...periodFacts, invoice_count: periodInvoices.length, recent_invoices: salesRows.slice(0, 10).map((r) => ({ id: r.id, customer: r.customer, date: r.date, total: r.total, status: r.status })) },
    stock: { ...asOfTodayFacts, total_stock_units: totalStockUnits, by_category: stockRows.map(([category, row]) => ({ category, ...row })) },
    gst: {
      ...periodFacts,
      output_gst: gst.outputTax, input_tax_credit: gst.inputTax, net_gst_payable: gst.netPayable,
      invoices_recording_tax: gst.invoicesWithTax, invoice_count: gst.invoiceCount,
      purchases_recording_tax: gst.purchasesWithTax, purchase_count: gst.purchaseCount,
      no_tax_recorded_anywhere: !gst.anyTaxRecorded,
    },
    aging: { ...asOfTodayFacts, total_receivables_due: totalReceivablesDue, total_payables_due: totalPayablesDue, receivables_by_bucket: receivablesAging.totals, payables_by_bucket: payablesAging.totals },
  };

  return <div>
    <div className="page-header">
      <div>
        <h1 className="page-title">Reports</h1>
        <p className="page-subtitle">{periodLine}</p>
      </div>
      <div className="flex gap-2"><button className="btn btn-secondary" onClick={printCurrentPage}><Printer size={16} /> Print</button>{reportType !== 'profit' && reportType !== 'advice' && <a className="btn btn-primary" href={`/api/export?type=${reportType}${period.start ? `&from=${period.start}` : ''}${period.end ? `&to=${period.end}` : ''}`} download onClick={() => setFeedback('Report export started.')}><Download size={16} /> Export CSV</a>}</div>
    </div>
    {feedback && <div className="alert alert-success mb-4" role="status">{feedback}</div>}
    {dataError && (
      <div className="alert alert-danger mb-4" role="alert">
        Some of this company&apos;s records could not be loaded, so every figure below is of only
        part of the data. Reload before relying on, printing or exporting any of it — {dataError}
      </div>
    )}

    {/* Which period every trading figure below covers. Stock Value, Unpaid Bills and AI Advice
        ignore it: they answer "right now" or look at every record, and each says so on its own panel. */}
    <div className="flex items-center gap-2 mb-4" style={{ flexWrap: 'wrap' }}>
      <CalendarRange size={16} color="var(--text-muted)" />
      <div className="tabs report-tabs">
        {(['this-month', 'last-month', 'this-quarter', 'this-fy', 'all'] as PeriodPreset[]).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={preset === option}
            className={`tab ${preset === option ? 'active' : ''}`}
            onClick={() => setPreset(option)}
          >
            {PRESET_LABELS[option]}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={preset === 'custom'}
          className={`tab ${preset === 'custom' ? 'active' : ''}`}
          onClick={() => {
            // Seed the boxes from whatever period is on screen, so switching to Custom starts
            // from what is already being shown rather than emptying the page.
            const showing = periodFor(preset === 'custom' ? 'all' : preset, todayIso(new Date()));
            if (!customStart && showing.start) setCustomStart(showing.start);
            if (!customEnd && showing.end) setCustomEnd(showing.end);
            setPreset('custom');
          }}
        >
          {PRESET_LABELS.custom}
        </button>
      </div>
      {preset === 'custom' && (
        <div className="flex items-center gap-2">
          <label className="text-muted text-sm" htmlFor="period-from">From</label>
          <input id="period-from" type="date" className="form-input" style={{ width: 'auto' }} value={customStart} onChange={(event) => setCustomStart(event.target.value)} />
          <label className="text-muted text-sm" htmlFor="period-to">To</label>
          <input id="period-to" type="date" className="form-input" style={{ width: 'auto' }} value={customEnd} onChange={(event) => setCustomEnd(event.target.value)} />
        </div>
      )}
    </div>

    {/* An empty period is a real answer, not a broken screen — but it should never be mistaken for
        a quiet month when the truth is that nothing has been recorded yet at all. */}
    {periodInvoices.length === 0 && periodPurchaseOrders.length === 0 && !isAllTime(period) && (
      <div className="alert alert-info mb-4" role="status">
        No sales or purchases were recorded between {periodRange}.
        {earliestRecord && latestRecord
          ? ` Records on file run from ${formatDay(earliestRecord)} to ${formatDay(latestRecord)}.`
          : ' Nothing has been recorded for this company yet.'}
      </div>
    )}

    <div className="flex items-center justify-between gap-4 mb-6" style={{ flexWrap: 'wrap' }}>
      <div className="tabs report-tabs">
        {REPORT_TABS.map((tab) => (
          <button key={tab.key} type="button" className={`tab ${reportType === tab.key ? 'active' : ''}`} onClick={() => setReportType(tab.key)}>{tab.label}</button>
        ))}
      </div>
      <span className="text-muted text-sm">All figures in ₹, as billed — invoice and purchase totals as entered, not cash received</span>
    </div>

    {reportType !== 'profit' && reportType !== 'advice' && <AIReportSummary reportType={reportType} data={summaryData[reportType]} />}

    {reportType === 'advice' && <>
      <p className="text-muted text-sm mb-4">The AI looks at every record on file, not only the period chosen above. Stock figures are as of today.</p>
      <AIInsightsCard />
      <div className="grid-2 mb-6">
        <div className="card">
          <div className="card-header"><h3 className="card-title">Parts holding the most money</h3><span className="badge badge-success">At cost</span></div>
          <div className="ranked-list">
            {topByStockValue.length === 0 && <p className="text-muted text-sm">No stock on the shelf for this company yet.</p>}
            {topByStockValue.map((product, index) => (
              <div key={product.id} className="ranked-row">
                <span className="rank-number">#{index + 1}</span>
                <div className="ranked-copy"><strong>{product.name}</strong><small>{[product.part_number, product.brand].filter(Boolean).join(' · ')}</small></div>
                <div className="ranked-value"><strong>₹{Math.round(product.value).toLocaleString('en-IN')}</strong><small>{product.current_stock} in stock</small></div>
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <div className="card-header"><h3 className="card-title">Stock value by category</h3><span className="badge badge-info">At cost</span></div>
          <div className="category-bars">
            {stockCategoryMix.every((row) => row.amount === 0) && <p className="text-muted text-sm">No stock on the shelf for this company yet.</p>}
            {stockCategoryMix.filter((row) => row.amount > 0).map((row) => (
              <div key={row.category}>
                <div className="flex justify-between mb-1"><strong>{row.category || 'No category'}</strong><span>₹{Math.round(row.amount).toLocaleString('en-IN')} ({row.share}%)</span></div>
                <div className="progress-track"><div style={{ width: `${row.share}%`, background: row.color }} /></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>}

    {reportType === 'profit' && activeCompany && (
      <ProfitReport companyId={activeCompany.id} companyName={activeCompany.name} period={period} periodLabel={periodRange} />
    )}

    {reportType === 'pnl' && <>
      {receivablesAging.totals['90+'] > 0 && <div className="alert alert-warning mb-4">
        <AlertCircle size={16} />
        <span>₹{receivablesAging.totals['90+'].toLocaleString()} of this revenue was invoiced more than 90 days ago and is still unpaid.</span>
        <button type="button" className="alert-action" onClick={() => setReportType('aging')}>See unpaid bills</button>
      </div>}
      {!cost.complete && (
        <div className="alert alert-warning mb-4" role="status">
          <AlertCircle size={16} />
          <span>
            <strong>Profit can&apos;t be worked out yet.</strong> {cost.partsWithoutCost.length || cost.linesWithoutCost} part{(cost.partsWithoutCost.length || cost.linesWithoutCost) === 1 ? '' : 's'} sold
            in this period {(cost.partsWithoutCost.length || cost.linesWithoutCost) === 1 ? 'has' : 'have'} no cost price in the ERP, so what they cost you is not known
            {cost.partsWithoutCost.length > 0 && <> ({cost.partsWithoutCost.slice(0, 6).join(', ')}{cost.partsWithoutCost.length > 6 ? ` and ${cost.partsWithoutCost.length - 6} more` : ''})</>}.
            Add their cost prices and this fills in by itself.
          </span>
          <Link href="/inventory/prices" className="alert-action">Add cost prices</Link>
        </div>
      )}
      {cost.estimatedLines > 0 && (
        <p className="text-muted text-sm mb-4">
          {cost.estimatedLines} line{cost.estimatedLines === 1 ? '' : 's'} sold from stock that had no cost when it was sold {cost.estimatedLines === 1 ? 'is' : 'are'} costed at the part&apos;s cost price today.
        </p>
      )}
      <div className="kpi-grid">
        <Kpi title="Sales (incl. GST)" value={`₹${totalRevenue.toLocaleString()}`} note={changeOn(totalRevenue, priorRevenue)} icon={TrendingUp} color="var(--color-success)" bg="var(--color-success-bg)" />
        <Kpi title="Cost of goods sold" value={cost.complete ? `₹${cost.cost.toLocaleString()}` : 'Not known'} note={cost.complete && priorCost?.complete ? changeOn(cost.cost, priorCost.cost) : null} icon={ShoppingBag} color="var(--chart-blue)" bg="var(--color-info-bg)" />
        <Kpi title="Gross Profit" value={grossMargin === null ? 'Not known' : `₹${grossMargin.toLocaleString()}`} note={changeOn(grossMargin, priorProfit?.grossProfit ?? null)} icon={Wallet} color="var(--chart-amber)" bg="var(--amber-tint)" />
        <Kpi title="Net Result" value={netResult === null ? 'Not known' : `₹${netResult.toLocaleString()}`} note={changeOn(netResult, priorNetResult)} icon={(netResult ?? 0) >= 0 ? TrendingUp : TrendingDown} color={(netResult ?? 0) >= 0 ? 'var(--color-success)' : 'var(--color-danger)'} bg={(netResult ?? 0) >= 0 ? 'var(--color-success-bg)' : 'var(--color-danger-bg)'} />
      </div>

      <div className="dashboard-split">
        <div className="table-wrap">
          <div className="tbl-toolbar">
            <div className="tbl-toolbar-title">
              <strong>Profit &amp; loss statement</strong>
              <small>{statementScope}</small>
            </div>
            <div className="tbl-tools">
              <span className="badge badge-muted">Provisional · unaudited</span>
              {netResult !== null && <span className={`badge ${netResult >= 0 ? 'badge-success' : 'badge-danger'}`}>{netResult >= 0 ? 'Profitable' : 'Loss'}</span>}
            </div>
          </div>
          <table className="erp-table">
            <thead><tr><th>Particulars</th><th className="text-right">This period ₹</th><th className="text-right">% of revenue</th></tr></thead>
            <tbody>
              <tr><th colSpan={3} scope="colgroup">Revenue</th></tr>
              <tr>
                <td><span className="flex flex-col"><span>Sales, GST included</span><small className="text-muted">{periodInvoices.length} invoice{periodInvoices.length === 1 ? '' : 's'} in this period</small></span></td>
                <td className="text-right">₹{totalRevenue.toLocaleString()}</td>
                <td className="text-right text-muted" />
              </tr>
              <tr>
                <td><span className="flex flex-col"><span>Less: GST collected</span><small className="text-muted">Collected for the government, so not part of what you earned</small></span></td>
                <td className="text-right">- ₹{gstCollected.toLocaleString()}</td>
                <td className="text-right text-muted" />
              </tr>
              <tr>
                <td className="font-semibold">Net sales (before GST)</td>
                <td className="text-right font-semibold text-success">₹{netSales.toLocaleString()}</td>
                <td className="text-right text-muted">{pctOfRevenue(netSales)}</td>
              </tr>

              <tr><th colSpan={3} scope="colgroup">Less: cost of goods sold</th></tr>
              <tr>
                <td><span className="flex flex-col"><span>Cost of goods sold</span><small className="text-muted">What the goods on those invoices cost, from the batches they came out of</small></span></td>
                <td className="text-right">{cost.complete ? `- ₹${cost.cost.toLocaleString()}` : 'Not known'}</td>
                <td className="text-right text-muted">{cost.complete ? pctOfRevenue(cost.cost) : '—'}</td>
              </tr>
              <tr>
                <td className="font-semibold">Gross profit</td>
                <td className="text-right font-semibold text-brand">{grossMargin === null ? 'Not known' : `₹${grossMargin.toLocaleString()}`}</td>
                <td className="text-right font-semibold">{grossMargin === null ? '—' : pctOfRevenue(grossMargin)}</td>
              </tr>

              <tr><th colSpan={3} scope="colgroup">Less: operating expenses</th></tr>
              <tr>
                <td><span className="flex flex-col"><span>Operating expenses</span><small className="text-muted">{periodExpenses.length} expense entr{periodExpenses.length === 1 ? 'y' : 'ies'} in this period</small></span></td>
                <td className="text-right">- ₹{totalExpenses.toLocaleString()}</td>
                <td className="text-right text-muted">{pctOfRevenue(totalExpenses)}</td>
              </tr>
              <tr><td>Customer balances written off</td><td className="text-right">- ₹{writeoffs.toLocaleString('en-IN')}</td><td className="text-right">{pctOfRevenue(writeoffs)}</td></tr>
              <tr>
                <td><span className="flex flex-col"><strong>Net result</strong><small className="text-muted">After stock costs, operating expenses and write-offs</small></span></td>
                <td className="text-right">{netResult === null ? <span className="text-muted">Not known</span> : <strong className={netResult >= 0 ? 'text-success' : 'text-danger'} style={{ fontSize: '16px' }}>₹{netResult.toLocaleString()}</strong>}</td>
                <td className="text-right font-semibold">{netResult === null ? '—' : pctOfRevenue(netResult)}</td>
              </tr>
            </tbody>
          </table>
          <div className="pager">
            <span className="pager-info">{cost.complete
              ? 'Cost of goods sold is the real cost of the stock that left the shelf, batch by batch — not the amount spent on purchases in the same period.'
              : `${cost.linesWithoutCost} line${cost.linesWithoutCost === 1 ? '' : 's'} across ${cost.invoicesAffected} bill${cost.invoicesAffected === 1 ? '' : 's'} ${cost.linesWithoutCost === 1 ? 'has' : 'have'} no cost price, so profit cannot be worked out. (Purchases in this period came to ₹${totalPurchaseSpend.toLocaleString()}; that is what you spent on stock, not what the goods sold cost.)`}</span>
            <span className="pager-info">Percentages are of net sales, before GST.</span>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <GstLiabilityPanel
            title="GST summary"
            subtitle="From the GST recorded on the invoices and purchase orders themselves"
            position={gst} split={gstSplit} carriedForward={creditCarriedForward}
          />
          <div className="card">
            <div className="card-header"><h3 className="card-title">Revenue vs. Costs</h3></div>
            <ValueBars rows={[
              // Sales before GST, so they compare like for like with costs, which carry no GST.
              { label: 'Net sales (before GST)', value: netSales, color: 'var(--color-success)' },
              ...(cost.complete ? [{ label: 'Cost of goods sold', value: cost.cost, color: 'var(--chart-blue)' }] : []),
              { label: 'Operating Expenses', value: totalExpenses, color: 'var(--chart-orange)' },
              ...(netResult === null ? [] : [{ label: 'Net Result', value: netResult, color: netResult >= 0 ? 'var(--chart-amber)' : 'var(--color-danger)' }]),
            ]} />
          </div>
        </div>
      </div>
    </>}

    {reportType === 'sales' && <>
      <div className="kpi-grid">
        <Kpi title="Total Invoices" value={`${periodInvoices.length}`} icon={Receipt} color="var(--chart-blue)" bg="var(--color-info-bg)" />
        <Kpi title="Sales (incl. GST)" value={`₹${totalRevenue.toLocaleString()}`} icon={TrendingUp} color="var(--color-success)" bg="var(--color-success-bg)" />
        <Kpi title="Avg Order Value" value={`₹${avgOrderValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}`} icon={IndianRupee} color="var(--chart-amber)" bg="var(--amber-tint)" />
        <Kpi title="Outstanding Due" value={`₹${salesOutstandingDue.toLocaleString()}`} icon={AlertCircle} color="var(--color-danger)" bg="var(--color-danger-bg)" />
      </div>
      <div className="dashboard-split">
        <div className="table-wrap">
          <div className="tbl-toolbar">
            <div className="tbl-toolbar-title"><strong>Bills in this period</strong><small>Newest first · {periodRange}</small></div>
            <div className="tbl-tools"><span className="badge badge-info">{periodInvoices.length} bill{periodInvoices.length === 1 ? '' : 's'}</span></div>
          </div>
          <table className="erp-table">
            <thead><tr><th>Bill</th><th>Customer</th><th>Date</th><th className="text-right">Amount</th><th className="text-right">Still owed</th><th>Payment</th></tr></thead>
            <tbody>
              {salesRows.map((row) => {
                const due = invoiceBalanceDue(row);
                const status = due <= 0.005 ? STATUS_LABELS.paid : Number(row.paid || 0) > 0 ? STATUS_LABELS.partial : STATUS_LABELS.unpaid;
                return (
                  <tr key={row.id}>
                    <td><Link href={`/sales/invoice/${encodeURIComponent(row.id)}`} className="pn-chip" title="Open this bill">{row.id}</Link></td>
                    <td>{row.customer || 'Walk-in Customer'}</td>
                    <td className="text-muted">{formatDay(row.date)}</td>
                    <td className="text-right font-semibold">₹{Number(row.total).toLocaleString('en-IN')}</td>
                    <td className="text-right">{due > 0.005 ? <span className="text-danger">₹{Math.round(due).toLocaleString('en-IN')}</span> : <span className="text-muted">-</span>}</td>
                    <td><span className={`badge ${status.badge}`}>{status.label}</span></td>
                  </tr>
                );
              })}
              {salesRows.length === 0 && <tr><td colSpan={6}><div className="empty-state"><p className="empty-state-title">No bills in this period</p><p className="empty-state-desc">Choose another period above, or make a bill in Sales.</p></div></td></tr>}
            </tbody>
          </table>
          {periodInvoices.length > SALES_ROWS_SHOWN && (
            <div className="pager">
              <span className="pager-info">Showing <strong>{salesRows.length}</strong> of <strong>{periodInvoices.length}</strong> bills</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowAllSales(!showAllSales)}>{showAllSales ? 'Show fewer' : 'Show all'}</button>
            </div>
          )}
        </div>
        <div className="card">
          <div className="card-header"><h3 className="card-title">Top customers</h3><span className="badge badge-muted">{periodRange}</span></div>
          <div className="ranked-list">
            {salesByCustomer.length === 0 && <p className="text-muted text-sm">No sales in this period.</p>}
            {salesByCustomer.slice(0, 8).map((entry, index) => (
              <div key={entry.name} className="ranked-row">
                <span className="rank-number">#{index + 1}</span>
                <div className="ranked-copy"><strong>{entry.name}</strong><small>{entry.bills} bill{entry.bills === 1 ? '' : 's'}{entry.due > 0.005 ? ` · ₹${Math.round(entry.due).toLocaleString('en-IN')} still owed` : ''}</small></div>
                <div className="ranked-value"><strong>₹{Math.round(entry.total).toLocaleString('en-IN')}</strong><small>{totalRevenue > 0 ? `${Math.round((entry.total / totalRevenue) * 100)}% of sales` : ''}</small></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>}

    {reportType === 'stock' && <>
      {!isAllTime(period) && <div className="alert alert-info mb-4" role="status">This one is as of right now, not {periodRange} — stock is counted as it stands today.</div>}
      <div className="kpi-grid">
        <Kpi title="Total Stock Units" value={`${totalStockUnits}`} icon={PackageCheck} color="var(--chart-blue)" bg="var(--color-info-bg)" />
        <Kpi title="Total Cost Value" value={`₹${totalCostValue.toLocaleString()}`} icon={Wallet} color="var(--chart-amber)" bg="var(--amber-tint)" />
        <Kpi title="Total Retail Value" value={`₹${totalRetailValue.toLocaleString()}`} icon={TrendingUp} color="var(--color-success)" bg="var(--color-success-bg)" />
        <Kpi title="Profit if all sold" value={`₹${(totalRetailValue - totalCostValue).toLocaleString()}`} icon={Percent} color="var(--chart-violet)" bg="color-mix(in srgb, var(--chart-violet) 12%, var(--surface))" />
      </div>
      <div className="dashboard-split">
        <div className="table-wrap">
          <div className="tbl-toolbar">
            <div className="tbl-toolbar-title"><strong>Stock value by category</strong><small>Stock on hand right now, valued at cost and at sale price</small></div>
            <div className="tbl-tools"><span className="badge badge-info">{totalStockUnits} total units</span></div>
          </div>
          <table className="erp-table">
            <thead><tr><th>Category</th><th>Items</th><th>Qty</th><th className="text-right">Cost</th><th className="text-right">Retail</th></tr></thead>
            <tbody>{stockRows.map(([category, row]) => <tr key={category}><td>{category || <span className="text-muted">No category</span>}</td><td>{row.count}</td><td>{row.qty}</td><td className="text-right">₹{row.cost.toLocaleString()}</td><td className="text-right">₹{row.retail.toLocaleString()}</td></tr>)}
              {stockRows.length === 0 && <tr><td colSpan={5}><div className="empty-state"><p className="empty-state-title">No inventory yet</p><p className="empty-state-desc">This company has no parts on file.</p></div></td></tr>}
            </tbody>
            {stockRows.length > 0 && <tfoot><tr>
              <td className="font-semibold">All categories</td>
              <td className="font-semibold">{products.length}</td>
              <td className="font-semibold">{totalStockUnits}</td>
              <td className="text-right font-semibold">₹{totalCostValue.toLocaleString()}</td>
              <td className="text-right font-semibold">₹{totalRetailValue.toLocaleString()}</td>
            </tr></tfoot>}
          </table>
          <details style={{padding: '12px'}}>
            <summary>Stock to check · {inStockNoCost} without cost · {missingNumbers.length} without primary number</summary>
            <ul>{inStock.filter(p => stockValueFor(p) <= 0 || !p.part_number?.trim()).map(p =>
              <li key={p.id}>{p.part_number || 'No primary number'} · {p.name} · Qty {p.current_stock}
                {stockValueFor(p) <= 0 && ' · Check purchase cost'}</li>)}</ul>
            <Link href="/inventory">Check the part in Inventory</Link>
          </details>
          <div className="pager">
            <span className="pager-info">
              A snapshot of stock today, not tied to the period above.
              {inStockNoCost > 0 && ` ${inStockNoCost} part${inStockNoCost === 1 ? '' : 's'} in stock ${inStockNoCost === 1 ? 'has' : 'have'} no cost price, so ${inStockNoCost === 1 ? 'it counts' : 'they count'} as ₹0 at cost.`}
              {inStockNoPrice > 0 && ` ${inStockNoPrice} part${inStockNoPrice === 1 ? '' : 's'} in stock ${inStockNoPrice === 1 ? 'has' : 'have'} no sale price, so ${inStockNoPrice === 1 ? 'it counts' : 'they count'} as ₹0 at sale price.`}
            </span>
            {(inStockNoCost > 0 || inStockNoPrice > 0) && <Link href="/inventory/prices" className="btn btn-ghost btn-sm">Add prices</Link>}
          </div>
        </div>
        <div className="card">
          <div className="card-header"><h3 className="card-title">Category Value Mix</h3><span className="badge badge-info">At Cost</span></div>
          <div className="category-bars">
            {stockCategoryMix.length === 0 && <p className="text-muted text-sm">No inventory yet for this company.</p>}
            {stockCategoryMix.map((category) => <div key={category.category}><div className="flex justify-between mb-1"><strong>{category.category || 'No category'}</strong><span>₹{category.amount.toLocaleString()} ({category.share}%)</span></div><div className="progress-track"><div style={{ width: `${category.share}%`, background: category.color }} /></div></div>)}
          </div>
        </div>
      </div>
    </>}

    {reportType === 'gst' && <>
      <div className="kpi-grid">
        <Kpi title="Sales invoiced" value={`₹${totalRevenue.toLocaleString(undefined, { maximumFractionDigits: 0 })}`} icon={Receipt} color="var(--chart-blue)" bg="var(--color-info-bg)" />
        <Kpi title="Output GST charged" value={gst.anyTaxRecorded ? `₹${gst.outputTax.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : 'None recorded'} icon={TrendingUp} color="var(--chart-orange)" bg="color-mix(in srgb, var(--chart-orange) 12%, var(--surface))" />
        <Kpi title="Input Tax Credit" value={gst.anyTaxRecorded ? `₹${gst.inputTax.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : 'None recorded'} icon={TrendingDown} color="var(--color-success)" bg="var(--color-success-bg)" />
        <Kpi title="Net GST Payable" value={gst.anyTaxRecorded ? `₹${gst.netPayable.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : 'None recorded'} icon={IndianRupee} color="var(--color-danger)" bg="var(--color-danger-bg)" />
      </div>
      <div className="dashboard-split">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">GSTR-1 Sales Summary</h3>
              <p className="text-muted text-sm">For the CA: sales split B2B / B2C and by HSN code, worked out from the bills as printed</p>
            </div>
            {periodRange && <span className="badge badge-muted">{periodRange}</span>}
          </div>
          <div className="report-line"><span className="flex flex-col"><span>B2B: to buyers with a GSTIN</span><small className="text-muted">{gstReturn.b2b.bills} bill{gstReturn.b2b.bills === 1 ? '' : 's'}</small></span><span className="text-right"><strong>₹{gstReturn.b2b.taxable.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong><small className="text-muted" style={{ display: 'block' }}>GST ₹{gstReturn.b2b.tax.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</small></span></div>
          <div className="report-line"><span className="flex flex-col"><span>B2C: everyone else</span><small className="text-muted">{gstReturn.b2c.bills} bill{gstReturn.b2c.bills === 1 ? '' : 's'}</small></span><span className="text-right"><strong>₹{gstReturn.b2c.taxable.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</strong><small className="text-muted" style={{ display: 'block' }}>GST ₹{gstReturn.b2c.tax.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</small></span></div>
          <p className="text-muted text-sm mt-2">Values are before GST (taxable value), as the return asks.</p>
          <h4 className="mt-4 mb-2" style={{ fontSize: 14 }}>HSN-wise summary</h4>
          <div className="table-wrap" style={{ boxShadow: 'none' }}>
            <table className="erp-table">
              <thead><tr><th>HSN</th><th className="text-right">Qty</th><th className="text-right">Taxable value</th><th className="text-right">IGST</th><th className="text-right">CGST</th><th className="text-right">{gstSplit.stateTaxName}</th></tr></thead>
              <tbody>
                {gstReturn.hsn.map((row) => (
                  <tr key={row.hsn}>
                    <td>{row.hsn === 'No HSN' ? <span className="text-danger">No HSN</span> : <span className="hsn-code">{row.hsn}</span>}</td>
                    <td className="text-right">{row.qty}</td>
                    <td className="text-right">₹{row.taxable.toLocaleString('en-IN', { maximumFractionDigits: 2 })}</td>
                    <td className="text-right">{row.igst ? `₹${row.igst.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '-'}</td>
                    <td className="text-right">{row.cgst ? `₹${row.cgst.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '-'}</td>
                    <td className="text-right">{row.stateTax ? `₹${row.stateTax.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '-'}</td>
                  </tr>
                ))}
                {gstReturn.hsn.length === 0 && <tr><td colSpan={6}><p className="text-muted text-sm">No sales in this period.</p></td></tr>}
              </tbody>
            </table>
          </div>
          {gstReturn.withoutHsn > 0 && <p className="text-sm text-danger mt-2">₹{gstReturn.withoutHsn.toLocaleString('en-IN', { maximumFractionDigits: 0 })} of sales are on parts with no HSN code. Add HSN codes in Stock → Edit; the return needs one for every line.</p>}
        </div>
        <GstLiabilityPanel
          title="GSTR-3B Liability"
          subtitle="From the GST recorded on the invoices and purchase orders themselves"
          position={gst} split={gstSplit} carriedForward={creditCarriedForward}
        />
      </div>
    </>}

    {reportType === 'aging' && <>
      {!isAllTime(period) && <div className="alert alert-info mb-4" role="status">This one is as of right now, not {periodRange} — what is owed is owed today, however far back it was billed.</div>}
      <div className="grid-2">
        <div className="card">
          <div className="card-header"><h3 className="card-title">Customers who owe you</h3><span className="badge badge-danger">₹{totalReceivablesDue.toLocaleString()} outstanding</span></div>
          <div className="grid-4 mb-4">
            {AGE_BUCKETS.map((bucket) => <Kpi key={bucket} title={`${bucket} days`} value={`₹${receivablesAging.totals[bucket].toLocaleString()}`} icon={AlertCircle} color={BUCKET_COLORS[bucket]} bg={BUCKET_BG[bucket]} />)}
          </div>
          <div className="table-wrap"><table className="erp-table">
            <thead><tr><th>Customer</th><th className="text-right">0-30</th><th className="text-right">31-60</th><th className="text-right">61-90</th><th className="text-right">90+</th><th className="text-right">Total Due</th></tr></thead>
            <tbody>
              {Array.from(receivablesAging.byKey.entries())
                .sort(([, a], [, b]) => AGE_BUCKETS.reduce((t, k) => t + b[k], 0) - AGE_BUCKETS.reduce((t, k) => t + a[k], 0))
                .map(([customerName, buckets]) => {
                  const rowTotal = AGE_BUCKETS.reduce((t, k) => t + buckets[k], 0);
                  return <tr key={customerName}>
                    <td style={{ fontWeight: 600 }}>{customerName}</td>
                    {AGE_BUCKETS.map((bucket) => <td key={bucket} className="text-right">{buckets[bucket] > 0 ? `₹${buckets[bucket].toLocaleString()}` : '-'}</td>)}
                    <td className="text-right font-semibold text-danger">₹{rowTotal.toLocaleString()}</td>
                  </tr>;
                })}
              {receivablesAging.byKey.size === 0 && <tr><td colSpan={6}><div className="empty-state"><p className="empty-state-title">Nothing outstanding</p><p className="empty-state-desc">Every invoice is fully paid.</p></div></td></tr>}
            </tbody>
          </table></div>
        </div>
        <div className="card">
          <div className="card-header"><h3 className="card-title">Suppliers you owe</h3><span className="badge badge-warning">₹{totalPayablesDue.toLocaleString()} owed</span></div>
          <div className="grid-4 mb-4">
            {AGE_BUCKETS.map((bucket) => <Kpi key={bucket} title={`${bucket} days`} value={`₹${payablesAging.totals[bucket].toLocaleString()}`} icon={AlertCircle} color={BUCKET_COLORS[bucket]} bg={BUCKET_BG[bucket]} />)}
          </div>
          <div className="table-wrap"><table className="erp-table">
            <thead><tr><th>Supplier</th><th className="text-right">0-30</th><th className="text-right">31-60</th><th className="text-right">61-90</th><th className="text-right">90+</th><th className="text-right">Total Due</th></tr></thead>
            <tbody>
              {Array.from(payablesAging.byKey.entries())
                .sort(([, a], [, b]) => AGE_BUCKETS.reduce((t, k) => t + b[k], 0) - AGE_BUCKETS.reduce((t, k) => t + a[k], 0))
                .map(([supplierName, buckets]) => {
                  const rowTotal = AGE_BUCKETS.reduce((t, k) => t + buckets[k], 0);
                  return <tr key={supplierName}>
                    <td style={{ fontWeight: 600 }}>{supplierName}</td>
                    {AGE_BUCKETS.map((bucket) => <td key={bucket} className="text-right">{buckets[bucket] > 0 ? `₹${buckets[bucket].toLocaleString()}` : '-'}</td>)}
                    <td className="text-right font-semibold text-warning">₹{rowTotal.toLocaleString()}</td>
                  </tr>;
                })}
              {payablesAging.byKey.size === 0 && <tr><td colSpan={6}><div className="empty-state"><p className="empty-state-title">Nothing owed</p><p className="empty-state-desc">Every received purchase order is fully paid.</p></div></td></tr>}
            </tbody>
          </table></div>
        </div>
      </div>
    </>}
  </div>;
}
