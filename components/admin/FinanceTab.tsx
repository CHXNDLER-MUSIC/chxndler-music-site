"use client";

import { cloneElement, isValidElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, Paperclip, Plus } from "lucide-react";
import FinanceTrendChart from "@/components/admin/FinanceTrendChart";
import { financeTrend } from "@/lib/financeTrend";

const categories = ["Software", "Merch", "Performance", "Advertising"] as const;
type Category = typeof categories[number];
type FinanceRecord = {
  id: string; category: Category; name: string; vendor: string; amount: number | null;
  amount_kind: "recurring_rate" | "estimate" | "budget"; frequency: "monthly" | "annual" | "one_time" | null;
  quantity: number | null; status: string; payment_status: "unknown" | "unpaid" | "paid";
  actual_amount: number | null; paid_on: string | null; renewal_date: string | null;
  campaign_start: string | null; campaign_end: string | null; related_song_id: string | null;
  receipt_paths?: string[]; payment_instances?: PaymentInstance[];
  website: string; purchase_url: string; thumbnail_url: string; description: string; notes: string;
};
type Draft = Omit<FinanceRecord, "id">;
type PaymentInstance = { id: string; finance_record_id: string; amount: number; purchased_on: string | null; quantity: number | null; notes: string };
const paymentReceiptCount = (record: FinanceRecord, paymentId: string) => (record.receipt_paths || []).filter(path => path.startsWith(`${record.id}/payments/${paymentId}/`)).length;
// Stored names start with a random id; show only the original file name.
const receiptFileName = (path: string) => (path.split("/").at(-1) || "receipt").replace(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}-/i, "");
const emptyDraft = (): Draft => ({ category: "Software", name: "", vendor: "", amount: null, amount_kind: "recurring_rate", frequency: "monthly", quantity: null, status: "active", payment_status: "unknown", actual_amount: null, paid_on: null, renewal_date: null, campaign_start: null, campaign_end: null, related_song_id: null, website: "", purchase_url: "", thumbnail_url: "", description: "", notes: "" });
const cash = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Math.ceil(value));
const dateLabel = (date: string | null) => date ? new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";
// Local calendar date, so an evening entry is not saved as tomorrow.
const localToday = () => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const actual = (r: FinanceRecord) => r.payment_status === "paid" && r.paid_on && r.actual_amount !== null ? r.actual_amount : null;
const isUpcoming = (payment: PaymentInstance) => Boolean(payment.purchased_on && payment.purchased_on > localToday());
const exactCash = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
// What a subscription really costs per billing period: the latest payment made, or the listed price if none is recorded.
// Vendors that bill for several items name each one in the payment notes: "BE MY BEE · Album Extras · Yearly | Receipt: …".
const paymentItem = (payment: PaymentInstance) => {
  const [label, ...rest] = (payment.notes || "").split(" | ");
  if (!rest.length) return null;
  const [title, ...details] = label.split(" · ");
  return { key: label.toLowerCase(), title, detail: details.join(" · "), yearly: details.includes("Yearly") };
};
const currentRate = (r: FinanceRecord) => {
  // Several yearly items under one vendor: add up the latest charge for each. An item not renewed within 13 months has lapsed.
  const cutoff = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(Date.now() - 396 * 86_400_000);
  const items = new Map<string, PaymentInstance>();
  for (const payment of r.payment_instances || []) {
    const item = paymentItem(payment);
    if (!item?.yearly || !payment.purchased_on || isUpcoming(payment) || payment.purchased_on < cutoff) continue;
    const latest = items.get(item.key);
    if (!latest || payment.purchased_on > latest.purchased_on!) items.set(item.key, payment);
  }
  if (r.frequency === "annual" && items.size) return [...items.values()].reduce((sum, payment) => sum + payment.amount, 0);
  const paid = (r.payment_instances || []).filter(payment => payment.purchased_on && !isUpcoming(payment));
  return paid.length ? paid.reduce((latest, payment) => payment.purchased_on! > latest.purchased_on! ? payment : latest).amount : r.amount ?? 0;
};
const hasPaid = (r: FinanceRecord) => Boolean(r.payment_instances?.some(payment => payment.purchased_on && !isUpcoming(payment)));
// The single rule for what counts in the MONTHLY / ANNUAL tile, shared by its total and its breakdown list.
// A subscription with no listed price still counts once it has a payment, since currentRate uses the latest one.
const isRecurring = (r: FinanceRecord) => r.category === "Software" && r.status !== "cancelled" && r.amount_kind === "recurring_rate" && (r.amount !== null || hasPaid(r)) && (r.frequency === "monthly" || r.frequency === "annual");
const recurringCost = (r: FinanceRecord, view: "monthly" | "annual") => view === "monthly" ? (r.frequency === "annual" ? currentRate(r) / 12 : currentRate(r)) : (r.frequency === "monthly" ? currentRate(r) * 12 : currentRate(r));
// Upcoming payments are planned, not spent, so they stay out of totals until their date arrives.
const trackedAmount = (r: FinanceRecord) => r.payment_instances?.some(payment => !isUpcoming(payment)) ? r.payment_instances.reduce((sum, payment) => isUpcoming(payment) ? sum : sum + payment.amount, 0) : actual(r) ?? r.amount ?? 0;
// Vendors shown as one section holding each of their items. The items stay separate records, with their own payments and receipts.
const groupedVendors: Record<string, string> = { godaddy: "Go Daddy" };
const vendorGroup = (r: FinanceRecord) => r.category === "Software" ? groupedVendors[r.vendor.toLowerCase().replace(/[^a-z]/g, "")] || null : null;
// Ads record their spend on the expense itself; everything else keeps a list of dated payments.
const hasPayments = (r: FinanceRecord) => r.category !== "Advertising";
// An expense's name says what it's for, so it is the subcategory: "Website" and "Website (The After Party)" count together.
const subcategoryOf = (r: FinanceRecord) => r.name.replace(/\s*\([^)]*\)\s*$/, "").trim() || r.name;
const categoryColors: Record<Category, string> = { Software: "#7dd3fc", Merch: "#fcd34d", Performance: "#6ee7b7", Advertising: "#c4b5fd" };
const subcategoryColors = ["#38BDF8", "#F59E0B", "#FD52AF", "#22C55E", "#A855F7", "#FDE047", "#F43F5E", "#14B8A6", "#EA580C", "#818CF8", "#A3E635", "#E879F9", "#FDA4AF", "#D4A373"];
const categoryTone: Record<Category, string> = { Software: "text-sky-300 bg-sky-300/10", Merch: "text-amber-300 bg-amber-300/10", Performance: "text-emerald-300 bg-emerald-300/10", Advertising: "text-violet-300 bg-violet-300/10" };
const statusTone: Record<string, string> = { active: "text-emerald-300", running: "text-emerald-300", received: "text-emerald-300", paid: "text-emerald-300", ordered: "text-sky-300", planned: "text-amber-200", needs_review: "text-amber-200", unknown: "text-white/50", unpaid: "text-white/60", cancelled: "text-white/35", completed: "text-white/60" };

// Who charged and what for, such as "Distrokid · BE MY BEE" or "Supabase · Website".
const chargeName = (r: FinanceRecord, notes?: string) => [r.vendor, (notes && paymentItem({ notes } as PaymentInstance)?.title) || r.name].filter(Boolean).join(" · ");

export default function FinanceTab() {
  const [records, setRecords] = useState<FinanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [recurringView, setRecurringView] = useState<"monthly" | "annual">("monthly");
  const [filter, setFilterValue] = useState<Category | "All" | "Recurring">("All");
  const [subcategory, setSubcategory] = useState<string | null>(null);
  const setFilter = (next: Category | "All" | "Recurring") => { setFilterValue(next); setSubcategory(null); };
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [receiptBusyId, setReceiptBusyId] = useState("");
  const [addingPaymentId, setAddingPaymentId] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState("");
  const [removingId, setRemovingId] = useState("");
  const [receiptViewer, setReceiptViewer] = useState<{ title: string; receipts: Array<{ path: string; url: string }> } | null>(null);
  const [expandedId, setExpandedId] = useState("");
  const [openVendor, setOpenVendor] = useState("");
  const [paymentRows, setPaymentRows] = useState<Record<string, PaymentInstance[]>>({});
  const [paymentDrafts, setPaymentDrafts] = useState<Record<string, { amount: string; date: string; quantity: string }>>({});
  const [paymentSaving, setPaymentSaving] = useState("");
  // The chart bars and the summary cards share one filter so they can never conflict.
  const chartCategory = filter === "All" || filter === "Recurring" ? null : filter;
  const receiptInputs = useRef<Record<string, HTMLInputElement | null>>({});

  const load = useCallback(async () => {
    setLoading(true); setLoadError("");
    try {
      const response = await fetch("/api/admin/finance", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not load finance records.");
      setRecords(payload.records || []);
    } catch (error) { setLoadError(error instanceof Error ? error.message : "Could not load finance records."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  // The finance list contains estimates, budgets, and recurring rates as well
  // as confirmed payments. Use the recorded amount so the overview reflects
  // the costs users can see and edit below, even before a payment is logged.
  const totals = useMemo(() => {
    const software = records.filter(isRecurring);
    const monthly = software.reduce((sum, r) => sum + recurringCost(r, "monthly"), 0);
    const annual = software.reduce((sum, r) => sum + recurringCost(r, "annual"), 0);
    const byCategory = (category: Category) => records.filter(r => r.category === category).reduce((sum, r) => sum + trackedAmount(r), 0);
    return { monthly, annual, byCategory: categories.map(category => ({ category, value: byCategory(category) })), total: records.reduce((sum, r) => sum + trackedAmount(r), 0) };
  }, [records]);
  const breakdown = totals.byCategory;
  const maxBreakdown = Math.max(...breakdown.map(x => x.value), 0);
  // The chosen category split into what it was spent on, largest first. Colors go by name, so they don't move when costs change.
  const subcategories = useMemo(() => {
    const sums = new Map<string, number>();
    for (const record of records) if (record.category === chartCategory) sums.set(subcategoryOf(record), (sums.get(subcategoryOf(record)) || 0) + trackedAmount(record));
    return [...sums].sort(([a], [b]) => a.localeCompare(b)).map(([name, value], index) => ({ name, value, color: subcategoryColors[index % subcategoryColors.length] })).sort((a, b) => b.value - a.value);
  }, [records, chartCategory]);
  const maxSubcategory = Math.max(...subcategories.map(x => x.value), 0);
  const [runningTotal, setRunningTotal] = useState(false);
  // Remembered on this device, so the chart stays closed once it's closed.
  const [trendOpen, setTrendOpen] = useState(true);
  useEffect(() => { try { if (localStorage.getItem("finance-trend-open") === "false") setTrendOpen(false); } catch {} }, []);
  const toggleTrend = () => { setTrendOpen(!trendOpen); try { localStorage.setItem("finance-trend-open", String(!trendOpen)); } catch {} };
  const trend = useMemo(() => financeTrend(records.filter(r => (!chartCategory || r.category === chartCategory) && (!subcategory || subcategoryOf(r) === subcategory)), { today: localToday(), rateOf: currentRate, nameOf: chargeName, runningTotal }), [records, chartCategory, subcategory, runningTotal]);
  const filtered = useMemo(() => records.filter(r => {
    const emptyAdPlaceholder = r.category === "Advertising" && r.amount === null && r.actual_amount === null && !r.campaign_start && !r.campaign_end && !r.notes && !r.description;
    return (!emptyAdPlaceholder || filter !== "All") && (filter === "All" || (filter === "Recurring" ? isRecurring(r) : r.category === filter)) && (!subcategory || subcategoryOf(r) === subcategory) && `${r.name} ${r.vendor} ${r.description} ${r.notes}`.toLowerCase().includes(query.toLowerCase());
  }).sort((a, b) => (filter === "Recurring" ? recurringCost(b, recurringView) - recurringCost(a, recurringView) : 0) || a.name.localeCompare(b.name)), [records, filter, subcategory, query, recurringView]);
  // Each entry is one expense, or a vendor section with its items. Sections sort among the other rows by vendor name or combined cost.
  const entries = useMemo(() => {
    const list: Array<{ vendor: string | null; records: FinanceRecord[] }> = [];
    for (const record of filtered) {
      const vendor = vendorGroup(record);
      const section = vendor ? list.find(entry => entry.vendor === vendor) : undefined;
      if (section) section.records.push(record); else list.push({ vendor, records: [record] });
    }
    const cost = (entry: typeof list[number]) => filter === "Recurring" ? entry.records.reduce((sum, record) => sum + recurringCost(record, recurringView), 0) : 0;
    const label = (entry: typeof list[number]) => entry.vendor || entry.records[0].name;
    return list.sort((a, b) => cost(b) - cost(a) || label(a).localeCompare(label(b)));
  }, [filtered, filter, recurringView]);
  const pastPayments = (recordId: string) => (paymentRows[recordId] || []).filter(payment => !isUpcoming(payment));
  // Soonest first, so the next charge is at the top of the dropdown.
  const upcomingPayments = (recordId: string) => (paymentRows[recordId] || []).filter(isUpcoming).sort((a, b) => a.purchased_on!.localeCompare(b.purchased_on!));
  const renderPayment = (record: FinanceRecord, payment: PaymentInstance) => confirmRemoveId === payment.id ? <div key={payment.id} role="group" aria-label="Confirm removing payment" className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-lg border border-[#FF4D5E] bg-[#FF4D5E]/[.12] px-3 py-2 text-xs"><span className="font-semibold text-white">Remove {paymentItem(payment) ? `${paymentItem(payment)!.title} ` : ""}{payment.purchased_on ? dateLabel(payment.purchased_on) : "this"} payment{paymentReceiptCount(record, payment.id) ? " and its receipt" : ""}?</span><span className="flex items-center gap-2"><button type="button" autoFocus disabled={removingId === payment.id} onClick={() => setConfirmRemoveId("")} className="rounded-md border border-white/15 px-3 py-1.5 font-semibold text-white/75 hover:text-white disabled:opacity-50">Cancel</button><button type="button" disabled={removingId === payment.id} onClick={() => void removePayment(record, payment)} className="rounded-md bg-[#FF4D5E] px-3 py-1.5 font-semibold text-black disabled:opacity-50">{removingId === payment.id ? "Removing…" : "Remove"}</button></span></div> : <div key={payment.id} title={paymentReceiptCount(record, payment.id) ? "Receipt attached" : isUpcoming(payment) ? "Upcoming payment" : "No receipt yet"} className={`grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-lg border px-3 py-2 text-xs transition ${paymentReceiptCount(record, payment.id) ? "border-[#4ADE80]/60 bg-[#4ADE80]/[.07] shadow-[0_0_.75rem_rgba(74,222,128,.3)]" : isUpcoming(payment) ? "border-dashed border-white/20 bg-white/[.02] opacity-70" : "border-[#FF4D5E]/60 bg-[#FF4D5E]/[.07] shadow-[0_0_.75rem_rgba(255,77,94,.3)]"}`}><span className="flex min-w-0 items-center gap-1.5"><button type="button" title="Remove payment" aria-label={`Remove payment on ${dateLabel(payment.purchased_on)}`} onClick={() => setConfirmRemoveId(payment.id)} className="-ml-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-base leading-none text-white/45 transition hover:bg-[#FF4D5E]/15 hover:text-[#FF4D5E]">×</button>{paymentItem(payment) ? <span title={payment.notes} className="min-w-0"><span className="block break-words font-semibold uppercase text-white">{paymentItem(payment)!.title}</span><span className="block text-[10px] text-white/45">{paymentItem(payment)!.detail}</span></span> : <span title={payment.notes || undefined} className="min-w-0 truncate font-semibold uppercase text-white">{record.vendor || record.name}</span>}</span><span className="whitespace-nowrap text-center tabular-nums text-white/55">{payment.purchased_on ? dateLabel(payment.purchased_on) : "Date not set"}{payment.quantity ? ` · ${payment.quantity} units` : ""}</span><span className="flex items-center justify-end gap-3"><span className="font-semibold tabular-nums">{paymentItem(payment) ? exactCash(payment.amount) : cash(payment.amount)}</span><span className="flex shrink-0 items-center gap-1"><input ref={node => { receiptInputs.current[payment.id] = node; }} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" aria-label={`Choose receipt for ${record.name} payment on ${dateLabel(payment.purchased_on)}`} onChange={event => void uploadReceipt(record, event.currentTarget.files?.[0], payment)}/>{paymentReceiptCount(record, payment.id) > 0 && <button type="button" onClick={() => void showReceipts(record, payment)} aria-label={`View ${paymentReceiptCount(record, payment.id)} receipts for payment on ${dateLabel(payment.purchased_on)}`} className="rounded-md px-2 py-1.5 font-semibold text-[#4ADE80] hover:bg-white/[.08]">View{paymentReceiptCount(record, payment.id) > 1 ? ` ${paymentReceiptCount(record, payment.id)}` : ""}</button>}<button type="button" title="Attach receipt" aria-label={`Attach receipt to payment on ${dateLabel(payment.purchased_on)}`} disabled={Boolean(receiptBusyId)} onClick={() => receiptInputs.current[payment.id]?.click()} className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-[#ff9dcd] transition hover:border-[#FD52AF]/50 hover:bg-[#FD52AF]/10 disabled:opacity-40">{receiptBusyId === payment.id ? "…" : <Paperclip size={14}/>}</button></span></span></div>;
  const openNew = () => setEditor({ id: null, draft: emptyDraft() });
  const openEdit = (record: FinanceRecord) => { const { id, ...draft } = record; setEditor({ id, draft }); };

  async function uploadReceipt(record: FinanceRecord, file?: File, payment?: PaymentInstance) {
    if (!file) return;
    const targetId = payment?.id || record.id;
    setReceiptBusyId(targetId); setNotice("");
    try {
      const form = new FormData(); form.set("file", file); if (payment) form.set("paymentId", payment.id);
      const response = await fetch(`/api/admin/finance/${record.id}/receipts`, { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to upload the receipt.");
      setRecords(rows => rows.map(row => row.id === record.id ? { ...row, ...result.record } : row));
      setNotice(`Receipt added to ${record.name}${payment?.purchased_on ? ` · ${dateLabel(payment.purchased_on)}` : ""}.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to upload the receipt."); }
    finally { setReceiptBusyId(""); const input = receiptInputs.current[targetId]; if (input) input.value = ""; }
  }

  async function showReceipts(record: FinanceRecord, payment?: PaymentInstance) {
    try {
      const response = await fetch(`/api/admin/finance/${record.id}/receipts${payment ? `?paymentId=${payment.id}` : ""}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load receipts.");
      setReceiptViewer({ title: payment?.purchased_on ? `${paymentItem(payment)?.title || record.name} · ${dateLabel(payment.purchased_on)}` : record.name, receipts: result.receipts || [] });
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to load receipts."); }
  }

  async function togglePayments(record: FinanceRecord) {
    if (expandedId === record.id) { setExpandedId(""); return; }
    setExpandedId(record.id);
    if (paymentRows[record.id]) return;
    try {
      const response = await fetch(`/api/admin/finance/${record.id}/payments`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load payment history.");
      setPaymentRows(rows => ({ ...rows, [record.id]: result.payments || [] }));
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to load payment history."); }
  }

  async function addPayment(record: FinanceRecord) {
    const draft = paymentDrafts[record.id];
    if (!draft?.amount || !Number.isFinite(Number(draft.amount))) return;
    setPaymentSaving(record.id); setNotice("");
    try {
      const response = await fetch(`/api/admin/finance/${record.id}/payments`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount: Number(draft.amount), purchased_on: draft.date || null, quantity: draft.quantity || null }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save this payment.");
      setPaymentRows(rows => ({ ...rows, [record.id]: [result.payment, ...(rows[record.id] || [])] }));
      setRecords(rows => rows.map(row => row.id === record.id ? { ...row, payment_instances: [result.payment, ...(row.payment_instances || [])] } : row));
      setPaymentDrafts(rows => ({ ...rows, [record.id]: { amount: "", date: localToday(), quantity: "" } }));
      setAddingPaymentId("");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to save this payment."); }
    finally { setPaymentSaving(""); }
  }

  async function removePayment(record: FinanceRecord, payment: PaymentInstance) {
    setRemovingId(payment.id); setNotice("");
    try {
      const response = await fetch(`/api/admin/finance/${record.id}/payments`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentId: payment.id }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to remove this payment.");
      setPaymentRows(rows => ({ ...rows, [record.id]: (rows[record.id] || []).filter(row => row.id !== payment.id) }));
      setRecords(rows => rows.map(row => row.id === record.id ? { ...row, payment_instances: (row.payment_instances || []).filter(item => item.id !== payment.id), receipt_paths: (row.receipt_paths || []).filter(path => !path.startsWith(`${record.id}/payments/${payment.id}/`)) } : row));
      setConfirmRemoveId("");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to remove this payment."); }
    finally { setRemovingId(""); }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editor) return;
    setSaving(true); setNotice("");
    const payload = { ...editor.draft, amount: editor.draft.amount === null || String(editor.draft.amount) === "" ? null : Number(editor.draft.amount), actual_amount: editor.draft.actual_amount === null || String(editor.draft.actual_amount) === "" ? null : Number(editor.draft.actual_amount), quantity: editor.draft.quantity === null || String(editor.draft.quantity) === "" ? null : Number(editor.draft.quantity) };
    try {
      const response = await fetch("/api/admin/finance", { method: editor.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(editor.id ? { id: editor.id, ...payload } : payload) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || "Unable to save.");
      setEditor(null); setNotice("Expense saved."); await load();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to save."); }
    finally { setSaving(false); }
  }
  async function remove() {
    if (!editor?.id || !window.confirm("Delete this expense? This cannot be undone.")) return;
    setSaving(true);
    try { const response = await fetch("/api/admin/finance", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: editor.id }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error || "Unable to delete."); setEditor(null); setNotice("Expense deleted."); await load(); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Unable to delete."); }
    finally { setSaving(false); }
  }

  async function removeRecord(record: FinanceRecord) {
    setRemovingId(record.id); setNotice("");
    try {
      const response = await fetch("/api/admin/finance", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: record.id }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to remove this expense.");
      setRecords(rows => rows.filter(row => row.id !== record.id));
      setConfirmRemoveId("");
      setNotice(`${record.name} removed.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to remove this expense."); }
    finally { setRemovingId(""); }
  }
  // Each row is filled with its category color up to its share of the largest row showing.
  const rowAmount = (record: FinanceRecord) => filter === "Recurring" ? recurringCost(record, recurringView) : trackedAmount(record);
  const largestRow = Math.max(0, ...entries.map(entry => entry.records.reduce((sum, record) => sum + rowAmount(record), 0)));
  const amountBar = (amount: number, category: Category) => {
    if (!amount || !largestRow) return undefined;
    const end = `max(.35rem, ${(amount / largestRow * 100).toFixed(2)}%)`, color = categoryColors[category];
    return { backgroundImage: `linear-gradient(90deg, ${color}26, ${color}4d calc(${end} - 2px), ${color} calc(${end} - 2px), ${color} ${end}, transparent ${end})` };
  };
  // Says what goes with the expense, since its payments and receipts are deleted too.
  const removalDetails = (record: FinanceRecord) => {
    const payments = record.payment_instances?.length || 0, receipts = record.receipt_paths?.length || 0;
    return [payments && `${payments} ${payments === 1 ? "payment" : "payments"}`, receipts && `${receipts} ${receipts === 1 ? "receipt" : "receipts"}`].filter(Boolean).join(" and ");
  };

  const renderRecord = (record: FinanceRecord, inSection = false) => <div key={record.id} className="border-b border-white/[.06] last:border-0">
        {confirmRemoveId === record.id ? <div role="group" aria-label={`Confirm removing ${record.name}`} className="flex min-h-14 flex-wrap items-center justify-between gap-2 border border-[#FF4D5E] bg-[#FF4D5E]/[.12] px-3 py-2 text-xs sm:px-5"><span className="min-w-0 break-words font-semibold text-white">Remove {record.name}{record.vendor ? ` (${record.vendor})` : ""}{removalDetails(record) ? ` with its ${removalDetails(record)}` : ""}? This can&apos;t be undone.</span><span className="flex items-center gap-2"><button type="button" autoFocus disabled={removingId === record.id} onClick={() => setConfirmRemoveId("")} className="rounded-md border border-white/15 px-3 py-1.5 font-semibold text-white/75 hover:text-white disabled:opacity-50">Cancel</button><button type="button" disabled={removingId === record.id} onClick={() => void removeRecord(record)} className="rounded-md bg-[#FF4D5E] px-3 py-1.5 font-semibold text-black disabled:opacity-50">{removingId === record.id ? "Removing…" : "Remove"}</button></span></div> :
        <div style={amountBar(rowAmount(record), record.category)} className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 px-3 py-3 transition hover:bg-white/[.025] sm:grid-cols-[minmax(0,1fr)_9rem_8rem_auto] sm:gap-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-1"><button type="button" title="Remove expense" aria-label={`Remove ${record.name}${record.vendor ? ` from ${record.vendor}` : ""}`} onClick={() => setConfirmRemoveId(record.id)} className="-ml-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-base leading-none text-white/45 transition hover:bg-[#FF4D5E]/15 hover:text-[#FF4D5E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF]">×</button>
          <button type="button" onClick={() => hasPayments(record) ? void togglePayments(record) : openEdit(record)} aria-expanded={hasPayments(record) ? expandedId === record.id : undefined} className="flex min-w-0 items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FD52AF]">
          <span className="flex min-w-0 items-center gap-2.5">{record.thumbnail_url && <img src={record.thumbnail_url} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" loading="lazy" />}<span className="min-w-0"><span className="block truncate text-sm font-semibold">{record.name}</span>{!inSection && <span className="block truncate text-xs text-white/45">{record.vendor || "Vendor not set"}</span>}</span></span>
          {hasPayments(record) && <ChevronDown size={15} className={`shrink-0 text-white/40 transition-transform ${expandedId === record.id ? "rotate-180" : ""}`}/>}
          </button></div>
          <span className={`inline-flex justify-self-center rounded-full px-2.5 py-1 text-[10px] font-semibold ${categoryTone[record.category]}`}>{record.category}</span>
          <span className="min-w-16 text-right text-sm font-semibold tabular-nums">{filter === "Recurring" ? <>{exactCash(recurringCost(record, recurringView))}{recurringView === "monthly" && record.frequency === "annual" && <span className="block text-[10px] font-normal text-white/45">{exactCash(currentRate(record))}/yr</span>}</> : record.payment_instances?.some(payment => !isUpcoming(payment)) ? cash(trackedAmount(record)) : actual(record) !== null ? cash(actual(record)!) : record.amount !== null ? cash(record.amount) : "—"}</span>
          <span className="flex items-center gap-1"><input ref={node => { receiptInputs.current[record.id] = node; }} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" aria-label={`Choose receipt for ${record.name}`} onChange={event => void uploadReceipt(record, event.currentTarget.files?.[0])}/><button type="button" title="Add receipt" aria-label={`Add receipt to ${record.name}`} disabled={receiptBusyId === record.id} onClick={() => receiptInputs.current[record.id]?.click()} className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-[#ff9dcd] transition hover:border-[#FD52AF]/50 hover:bg-[#FD52AF]/10 disabled:opacity-40"><Plus size={16}/></button></span>
        </div>}
        {hasPayments(record) && expandedId === record.id && <div className="border-t border-white/[.06] bg-black/20 px-4 py-3 sm:px-6">
          <div className="mb-3 flex items-center justify-between gap-3"><p className="text-xs font-semibold text-white/70">{record.category === "Software" ? "Payment history" : "Purchase history"}<span className="ml-2 font-normal text-white/40">{pastPayments(record.id).length} {pastPayments(record.id).length === 1 ? "entry" : "entries"}</span></p><span className="flex shrink-0 items-center gap-4"><button type="button" aria-expanded={addingPaymentId === record.id} onClick={() => setAddingPaymentId(current => current === record.id ? "" : record.id)} className="text-xs text-[#ff9dcd] hover:text-white">{addingPaymentId === record.id ? "Cancel" : "+ Add"}</button><button type="button" onClick={() => openEdit(record)} className="text-xs text-[#ff9dcd] hover:text-white">Edit item</button></span></div>
          {paymentRows[record.id] ? paymentRows[record.id].length ? <div className="mb-4 space-y-2.5">
            {upcomingPayments(record.id).length > 0 && <details className="group/upcoming rounded-lg border border-dashed border-white/20 bg-white/[.02]"><summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-3 text-xs font-semibold text-white/75 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF] [&::-webkit-details-marker]:hidden"><span>Upcoming</span><span className="font-normal text-white/40">{upcomingPayments(record.id).length}</span><span className="ml-auto whitespace-nowrap font-normal text-white/50">Next {dateLabel(upcomingPayments(record.id)[0].purchased_on)}</span><ChevronDown size={15} aria-hidden="true" className="shrink-0 text-white/40 transition-transform group-open/upcoming:rotate-180"/></summary><div className="space-y-2.5 px-2 pb-2">{upcomingPayments(record.id).map(payment => renderPayment(record, payment))}</div></details>}
            {pastPayments(record.id).map(payment => renderPayment(record, payment))}
          </div> : <p className="mb-3 text-xs text-white/40">No individual payments recorded yet.</p> : <p className="mb-3 text-xs text-white/40">Loading payment history…</p>}
          {addingPaymentId === record.id && <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]"><label className="text-[10px] text-white/45">Amount<input type="number" min="0" step="0.01" value={paymentDrafts[record.id]?.amount || ""} onChange={e => setPaymentDrafts(rows => ({ ...rows, [record.id]: { amount: e.target.value, date: rows[record.id]?.date ?? localToday(), quantity: rows[record.id]?.quantity || "" } }))} placeholder="$0.00" className="mt-1 w-full rounded-md border border-white/10 bg-[#111114] px-2.5 py-2 text-xs text-white"/></label><label className="text-[10px] text-white/45">{record.category === "Software" ? "Paid on" : "Purchased on"}<input type="date" value={paymentDrafts[record.id]?.date ?? localToday()} onChange={e => setPaymentDrafts(rows => ({ ...rows, [record.id]: { amount: rows[record.id]?.amount || "", date: e.target.value, quantity: rows[record.id]?.quantity || "" } }))} className="mt-1 w-full rounded-md border border-white/10 bg-[#111114] px-2.5 py-2 text-xs text-white"/></label>{record.category === "Merch" ? <label className="text-[10px] text-white/45">Quantity<input type="number" min="0" step="1" value={paymentDrafts[record.id]?.quantity || ""} onChange={e => setPaymentDrafts(rows => ({ ...rows, [record.id]: { amount: rows[record.id]?.amount || "", date: rows[record.id]?.date ?? localToday(), quantity: e.target.value } }))} className="mt-1 w-full rounded-md border border-white/10 bg-[#111114] px-2.5 py-2 text-xs text-white"/></label> : <div/>}<button type="button" disabled={paymentSaving === record.id || !paymentDrafts[record.id]?.amount} onClick={() => void addPayment(record)} className="self-end rounded-md bg-[#FD52AF] px-3 py-2 text-xs font-semibold text-black disabled:opacity-40">{paymentSaving === record.id ? "Saving…" : "Save"}</button></div>}
        </div>}
        </div>;
  const renderVendorSection = (vendor: string, items: FinanceRecord[]) => {
    // A search match inside the section should be visible without another click.
    const open = openVendor === vendor || Boolean(query.trim());
    const sum = (value: (record: FinanceRecord) => number) => items.reduce((total, record) => total + value(record), 0);
    const panelId = `finance-vendor-${vendor.toLowerCase().replace(/[^a-z]+/g, "-")}`;
    return <div key={vendor} className="border-b border-white/[.06] last:border-0">
      <button type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpenVendor(open ? "" : vendor)} style={amountBar(sum(rowAmount), items[0].category)} className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto_2rem] items-center gap-2 px-3 py-3 text-left transition hover:bg-white/[.025] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FD52AF] sm:grid-cols-[minmax(0,1fr)_9rem_8rem_2rem] sm:gap-4 sm:px-5">
        <span className="flex min-w-0 items-center gap-2.5 pl-[1.875rem]"><span className="min-w-0"><span className="block truncate text-sm font-semibold">{vendor}</span><span className="block truncate text-xs text-white/45">{items.map(record => record.name).join(" · ")}</span></span><ChevronDown size={15} className={`shrink-0 text-white/40 transition-transform ${open ? "rotate-180" : ""}`}/></span>
        <span className={`inline-flex justify-self-center rounded-full px-2.5 py-1 text-[10px] font-semibold ${categoryTone[items[0].category]}`}>{items[0].category}</span>
        <span className="min-w-16 text-right text-sm font-semibold tabular-nums">{filter === "Recurring" ? <>{exactCash(sum(record => recurringCost(record, recurringView)))}{recurringView === "monthly" && items.every(record => record.frequency === "annual") && <span className="block text-[10px] font-normal text-white/45">{exactCash(sum(currentRate))}/yr</span>}</> : cash(sum(trackedAmount))}</span>
      </button>
      {open && <div id={panelId} className="ml-3 border-l border-t border-white/[.08] sm:ml-5">{items.map(record => renderRecord(record, true))}</div>}
    </div>;
  };

  const activeRecurringCount = records.filter(isRecurring).length;
  const today = new Date().toISOString().slice(0, 10);
  const upcomingRenewals = records.filter(r => r.category === "Software" && r.status === "active" && r.renewal_date && r.renewal_date >= today).sort((a, b) => a.renewal_date!.localeCompare(b.renewal_date!));
  const recurringDisplay = recurringView === "monthly" ? totals.monthly : totals.annual;

  return <section className="space-y-4 text-white">
    <header className="flex items-center gap-1">
      <h2 className="text-2xl font-black tracking-tight sm:text-3xl">FINANCE</h2>
      <button type="button" onClick={openNew} aria-label="Add expense" title="Add expense" className="grid h-11 w-11 place-items-center rounded-xl text-3xl font-extrabold leading-none text-[#FD52AF] transition hover:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">+</button>
    </header>

    <section aria-label="Spending summary" className="overflow-hidden rounded-xl border border-white/[.08] bg-[#111114]/70">
      <div className="sm:flex sm:items-stretch"><div className="flex items-center justify-end px-2 pt-2 sm:order-last sm:py-2 sm:pr-3"><div role="group" className="flex rounded-lg bg-white/[.05] p-0.5" aria-label="Recurring cost view">{(["monthly", "annual"] as const).map(v => <button type="button" key={v} aria-pressed={recurringView === v} onClick={() => setRecurringView(v)} className={`rounded-md px-2.5 py-1 text-xs capitalize ${recurringView === v ? "bg-white/10 text-white" : "text-white/45 hover:text-white"}`}>{v}</button>)}</div></div>
      <div className="grid min-w-0 flex-1 grid-cols-2 divide-x divide-white/[.08]">
        <Kpi label={recurringView === "monthly" ? "MONTHLY" : "ANNUAL"} value={activeRecurringCount ? `${exactCash(recurringDisplay)} / ${recurringView === "monthly" ? "mo" : "yr"}` : "Not set up"} onClick={() => setFilter(filter === "Recurring" ? "All" : "Recurring")} selected={filter === "Recurring"} accent="pink" />
        <Kpi label="TOTAL" value={cash(totals.total)} onClick={() => setFilter("All")} accent="blue" />
      </div></div>
      <div className="border-t border-white/[.08] px-3 py-2 sm:px-5">{chartCategory ? <>
        <div className="-mt-1.5 mb-1 flex items-center gap-1">
          <button type="button" autoFocus aria-label="Back to all categories" title="Back to all categories" onClick={() => setFilter("All")} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-white/75 transition hover:bg-white/[.06] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF]"><ArrowLeft aria-hidden="true" className="h-5 w-5"/></button>
          <h3 className="text-sm font-bold uppercase tracking-[.1em]" style={{ color: categoryColors[chartCategory] }}>{chartCategory} <span className="tabular-nums text-white">{cash(breakdown.find(item => item.category === chartCategory)?.value || 0)}</span></h3>
        </div>
        {subcategories.length ? <div role="group" aria-label={`${chartCategory} costs by subcategory; select one to filter the expense tracker`} className="pb-1">{subcategories.map(({ name, value, color }) => {
          const selected = subcategory === name;
          return <button key={name} type="button" aria-pressed={selected} aria-label={`${name}: ${cash(value)}`} title={`${name}: ${cash(value)}`} onClick={() => setSubcategory(selected ? null : name)} className={`grid w-full grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_3.75rem] items-center gap-2 rounded-md py-1 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF] sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_4.5rem] sm:gap-3 ${selected ? "brightness-[1.35]" : subcategory ? "opacity-50 hover:opacity-100" : "hover:brightness-110"}`}>
            <span className="break-words text-xs font-semibold leading-tight sm:text-sm" style={{ color }}>{name}</span>
            <span className="h-5 rounded-r-md" style={{ width: value && maxSubcategory ? `max(.25rem, ${value / maxSubcategory * 100}%)` : 0, backgroundColor: color }}/>
            <span className="text-right text-xs font-semibold tabular-nums sm:text-sm" style={{ color }}>{cash(value)}</span>
          </button>;
        })}</div> : <p className="grid h-36 place-items-center text-sm text-white/45">No {chartCategory.toLowerCase()} expenses yet.</p>}
      </> : <div role="group" aria-label="Tracked costs by category; select a category to filter the expense tracker" className="grid grid-cols-4 gap-2 sm:gap-8 sm:px-8">{breakdown.map(({ category, value }) => { const color = categoryColors[category]; const height = maxBreakdown ? Math.max(value / maxBreakdown * 100, value ? 3 : 0) : 0; const selected = chartCategory === category; return <button type="button" key={category} aria-pressed={selected} onClick={() => setFilter(selected ? "All" : category)} className="group flex min-w-0 flex-col items-center justify-end gap-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-[#FD52AF]"><div className="flex h-20 w-full max-w-28 flex-col justify-end"><span className="mb-1 text-center text-xs font-semibold tabular-nums transition-[text-shadow] sm:text-sm" style={{ color, textShadow: selected ? `0 0 8px ${color}, 0 0 20px ${color}99` : undefined }}>{cash(value)}</span><div className="relative w-full overflow-hidden rounded-t-lg transition-[height,filter,box-shadow] group-hover:brightness-110" style={{ height: `${height}%`, minHeight: value ? 3 : 0, backgroundColor: color, boxShadow: value && selected ? "inset 0 0 1.25rem rgba(255,255,255,.65)" : undefined, filter: selected ? "brightness(1.15)" : undefined }}/></div><span className="text-center text-[.65rem] font-semibold transition-[text-shadow] sm:text-sm" style={{ color, textShadow: selected ? `0 0 8px ${color}, 0 0 20px ${color}99` : undefined }}>{category}</span></button>; })}</div>}</div>
    </section>

    {!loading && !loadError && records.length > 0 && <section aria-label="Spending over time" className="rounded-xl border border-white/[.08] bg-[#111114]/70 px-3 py-1 sm:px-5">
      <button type="button" aria-expanded={trendOpen} aria-controls="finance-trend" onClick={toggleTrend} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md text-left text-sm font-bold text-white/85 transition hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF]">Spending over time<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`h-5 w-5 shrink-0 text-[#FD52AF] transition-transform ${trendOpen ? "rotate-180" : ""}`}><path d="m5 7 5 5 5-5"/></svg></button>
      {trendOpen && <div id="finance-trend" className="pb-2">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Category to chart" className="flex flex-wrap gap-1">{(["All", ...categories] as const).map(item => { const on = item === "All" ? !chartCategory : chartCategory === item; return <button key={item} type="button" aria-pressed={on} onClick={() => setFilter(item)} className={`min-h-8 rounded-md px-2.5 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FD52AF] ${on ? "bg-white/10" : "opacity-60 hover:opacity-100"}`} style={{ color: item === "All" ? "#FFFFFF" : categoryColors[item] }}>{item === "All" ? "Total" : item}</button>; })}</div>
        <div role="group" aria-label="Spending over time view" className="flex rounded-lg bg-white/[.05] p-0.5">{([["Per month", false], ["Running total", true]] as const).map(([label, value]) => <button key={label} type="button" aria-pressed={runningTotal === value} onClick={() => setRunningTotal(value)} className={`rounded-md px-2.5 py-1 text-xs ${runningTotal === value ? "bg-white/10 text-white" : "text-white/45 hover:text-white"}`}>{label}</button>)}</div>
      </div>
      <FinanceTrendChart label={subcategory || chartCategory || "Total"} color={chartCategory ? categoryColors[chartCategory] : "#FD52AF"} points={trend.points} now={trend.now} undated={trend.undated} charges={trend.charges} colorOf={category => categoryColors[category as Category]}/>
      </div>}
    </section>}

    {upcomingRenewals.length > 0 && <details className="rounded-xl border border-white/[.08] bg-[#111114]/70 px-4 py-3"><summary className="cursor-pointer text-xs font-semibold text-white/75">Upcoming renewals <span className="ml-1 font-normal text-white/40">{upcomingRenewals.length}</span></summary><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{upcomingRenewals.map(r => <button key={r.id} onClick={() => openEdit(r)} className="flex items-center justify-between gap-3 rounded-lg bg-white/[.03] px-3 py-2 text-left text-xs hover:bg-white/[.06]"><span className="truncate">{r.vendor || r.name}</span><span className="shrink-0 text-white/50">{dateLabel(r.renewal_date)}</span></button>)}</div></details>}

    <section aria-label="Expense tracker">
      {filter !== "All" && <div className="mb-3 flex min-h-8 items-center justify-between gap-3"><h3 className="text-sm font-semibold">{filter === "Recurring" ? `${recurringView === "monthly" ? "Monthly" : "Annual"} breakdown` : subcategory ? `${chartCategory} · ${subcategory}` : chartCategory}</h3><button type="button" onClick={() => setFilter("All")} className="rounded-md px-2 py-1.5 text-xs font-semibold text-[#ff9dcd] hover:bg-white/[.08] hover:text-white">Show all</button></div>}
      <div className="mb-3">
        <label className="sr-only" htmlFor="finance-search">Search expenses</label><input id="finance-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search item or vendor" className="w-full rounded-lg border border-white/10 bg-[#111114] px-3 py-2.5 text-sm outline-none placeholder:text-white/35 focus:border-[#FD52AF]/60" />
      </div>
      {notice && <p role="status" className="mb-3 text-xs text-[#FD52AF]">{notice}</p>}
      {loadError ? <div role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/[.06] p-4 text-sm text-rose-100">{loadError}<button className="ml-3 underline" onClick={() => void load()}>Try again</button></div> : loading ? <div className="rounded-xl border border-white/[.08] bg-[#111114]/70 p-6 text-sm text-white/50">Loading expenses…</div> : filtered.length === 0 ? <div className="rounded-xl border border-white/[.08] bg-[#111114]/70 p-6 text-sm text-white/50">{records.length ? query.trim() || !chartCategory ? "No expenses match your search." : `No ${chartCategory.toLowerCase()} expenses yet.` : "No expenses yet. Add one to start tracking."}</div> : <div className="overflow-hidden rounded-xl border border-white/[.08] bg-[#111114]/70">
        <div>{entries.map(entry => entry.vendor ? renderVendorSection(entry.vendor, entry.records) : renderRecord(entry.records[0]))}</div>
      </div>}
    </section>

    {editor && <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget && !saving) setEditor(null); }}>
      <form onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="finance-editor-title" className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-white/10 bg-[#141417] p-5 shadow-2xl sm:rounded-2xl">
        <div className="mb-5 flex items-center justify-between"><div><p className="text-[10px] font-bold tracking-[.2em] text-[#FD52AF]">EXPENSE TRACKER</p><h3 id="finance-editor-title" className="mt-1 text-lg font-semibold">{editor.id ? "Edit expense" : "Add expense"}</h3></div><button type="button" disabled={saving} onClick={() => setEditor(null)} aria-label="Close" className="rounded-md px-2 py-1 text-xl text-white/50 hover:bg-white/5 hover:text-white">×</button></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Expense name" required><input required maxLength={180} value={editor.draft.name} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, name: e.target.value } })} /></Field>
          <Field label="Category"><select value={editor.draft.category} onChange={e => { const category = e.target.value as Category; const draft = { ...editor.draft, category, amount_kind: category === "Software" ? "recurring_rate" as const : category === "Advertising" ? "budget" as const : "estimate" as const, frequency: category === "Software" ? "monthly" as const : "one_time" as const, status: category === "Software" ? "active" : "planned" }; setEditor({ ...editor, draft }); }}>{categories.map(category => <option key={category}>{category}</option>)}</select></Field>
          <Field label={editor.draft.category === "Advertising" ? "Planned budget" : editor.draft.category === "Software" ? "Recurring amount" : "Estimated total cost"}><input type="number" min="0" step="0.01" value={editor.draft.amount ?? ""} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, amount: e.target.value === "" ? null : Number(e.target.value) } })} /></Field>
          <Field label="Status"><select value={editor.draft.status} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, status: e.target.value } })}>{statusOptions(editor.draft.category).map(([v, label]) => <option value={v} key={v}>{label}</option>)}</select></Field>
          {editor.draft.category === "Software" && <Field label="Billing frequency"><select value={editor.draft.frequency || "monthly"} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, frequency: e.target.value as Draft["frequency"] } })}><option value="monthly">Monthly</option><option value="annual">Annual</option></select></Field>}
          {editor.draft.category === "Merch" && <Field label="Quantity"><input type="number" min="0" step="1" value={editor.draft.quantity ?? ""} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, quantity: e.target.value === "" ? null : Number(e.target.value) } })} />{editor.draft.amount !== null && editor.draft.quantity && editor.draft.quantity > 0 && <span className="mt-1 block text-[11px] text-white/45">Unit cost {cash(editor.draft.amount / editor.draft.quantity)}</span>}</Field>}
          {editor.draft.category === "Advertising" && <><Field label="Actual spend"><input type="number" min="0" step="0.01" value={editor.draft.actual_amount ?? ""} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, actual_amount: e.target.value === "" ? null : Number(e.target.value), payment_status: e.target.value ? "paid" : editor.draft.payment_status } })} /></Field><Field label="Payment date"><input type="date" value={editor.draft.paid_on || ""} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, paid_on: e.target.value || null, payment_status: e.target.value ? "paid" : editor.draft.payment_status } })} /></Field><Field label="Payment status"><select value={editor.draft.payment_status} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, payment_status: e.target.value as Draft["payment_status"] } })}><option value="unknown">Unknown</option><option value="unpaid">Unpaid</option><option value="paid">Paid</option></select></Field></>}
        </div>
        {editor.draft.category !== "Advertising" && <div className="mt-4 rounded-lg border border-white/[.07] bg-white/[.02] p-3"><p className="mb-2 text-xs font-medium text-white/75">Payment record</p><div className="grid gap-3 sm:grid-cols-3"><Field label="Payment status"><select value={editor.draft.payment_status} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, payment_status: e.target.value as Draft["payment_status"] } })}><option value="unknown">Unknown</option><option value="unpaid">Unpaid</option><option value="paid">Paid</option></select></Field><Field label="Actual amount"><input type="number" min="0" step="0.01" value={editor.draft.actual_amount ?? ""} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, actual_amount: e.target.value === "" ? null : Number(e.target.value), payment_status: e.target.value ? "paid" : editor.draft.payment_status } })} /></Field><Field label="Paid date"><input type="date" value={editor.draft.paid_on || ""} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, paid_on: e.target.value || null, payment_status: e.target.value ? "paid" : editor.draft.payment_status } })} /></Field></div><p className="mt-2 text-[10px] text-white/40">Actual spending requires both a verified amount and payment date.</p></div>}
        <details className="mt-4 rounded-lg border border-white/[.07] px-3 py-2"><summary className="cursor-pointer text-xs font-medium text-white/65">More details</summary><div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Vendor / platform"><input value={editor.draft.vendor} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, vendor: e.target.value } })} /></Field>
          <Field label={editor.draft.category === "Merch" ? "Purchase link" : "Website"}><input type="url" value={editor.draft.category === "Merch" ? editor.draft.purchase_url : editor.draft.website} onChange={e => setEditor({ ...editor, draft: editor.draft.category === "Merch" ? { ...editor.draft, purchase_url: e.target.value } : { ...editor.draft, website: e.target.value } })} /></Field>
          {editor.draft.category === "Software" && <Field label="Renewal date"><input type="date" value={editor.draft.renewal_date || ""} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, renewal_date: e.target.value || null } })} /></Field>}
          {editor.draft.category === "Advertising" && <><Field label="Related song"><input value={editor.draft.related_song_id || ""} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, related_song_id: e.target.value || null } })} placeholder="Song ID (optional)" /></Field><Field label="Campaign start"><input type="date" value={editor.draft.campaign_start || ""} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, campaign_start: e.target.value || null } })} /></Field><Field label="Campaign end"><input type="date" value={editor.draft.campaign_end || ""} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, campaign_end: e.target.value || null } })} /></Field></>}
          <Field label="Description"><textarea rows={2} value={editor.draft.description} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, description: e.target.value } })} /></Field><Field label="Notes"><textarea rows={2} value={editor.draft.notes} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, notes: e.target.value } })} /></Field>
          {editor.draft.category === "Merch" && <><Field label="Order status"><select value={editor.draft.status} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, status: e.target.value } })}><option value="planned">Planned</option><option value="ordered">Ordered</option><option value="received">Received</option><option value="cancelled">Cancelled</option><option value="active">Idea</option></select></Field><Field label="Thumbnail URL"><input type="url" value={editor.draft.thumbnail_url} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, thumbnail_url: e.target.value } })} /></Field></>}
        </div></details>
        {notice && <p role="alert" className="mt-3 text-xs text-rose-200">{notice}</p>}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><div>{editor.id && <button type="button" disabled={saving} onClick={() => void remove()} className="text-xs text-rose-300 hover:text-rose-200 disabled:opacity-50">Delete expense</button>}</div><div className="flex gap-2"><button type="button" disabled={saving} onClick={() => setEditor(null)} className="rounded-lg border border-white/10 px-3 py-2 text-sm text-white/70 hover:bg-white/5">Cancel</button><button disabled={saving} className="rounded-lg bg-[#FD52AF] px-4 py-2 text-sm font-semibold text-black hover:bg-[#ff77c0] disabled:opacity-50">{saving ? "Saving…" : "Save expense"}</button></div></div>
      </form>
    </div>}
    {receiptViewer && <div className="fixed inset-0 z-[120] grid place-items-center bg-black/75 p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setReceiptViewer(null); }}><section role="dialog" aria-modal="true" aria-label={`Receipts for ${receiptViewer.title}`} className="w-full max-w-lg rounded-2xl border border-[#FD52AF]/30 bg-[#141417] p-5 shadow-2xl"><div className="mb-4 flex items-center"><h3 className="mr-auto truncate font-semibold text-white">Receipts · {receiptViewer.title}</h3><button type="button" aria-label="Close receipts" onClick={() => setReceiptViewer(null)} className="rounded-lg px-2 py-1 text-xl text-white/55 hover:bg-white/10">×</button></div>{receiptViewer.receipts.length ? <ul className="space-y-2">{receiptViewer.receipts.map((receipt, index) => <li key={receipt.path}><a href={receipt.url} target="_blank" rel="noreferrer" className="block rounded-lg border border-white/10 px-3 py-3 text-sm text-[#ff9dcd] hover:border-[#FD52AF]/40 hover:bg-white/[.04]">Receipt {index + 1} · {receiptFileName(receipt.path)}</a></li>)}</ul> : <p className="text-sm text-white/50">No receipts attached.</p>}</section></div>}
  </section>;
}

function statusOptions(category: Category): [string, string][] {
  if (category === "Software") return [["active", "Active"], ["needs_review", "Needs review"], ["planned", "Planned"], ["cancelled", "Cancelled"]];
  if (category === "Merch") return [["active", "Idea"], ["planned", "Planned"], ["ordered", "Ordered"], ["received", "Received"], ["cancelled", "Cancelled"]];
  if (category === "Performance") return [["planned", "Planned"], ["completed", "Completed"], ["cancelled", "Cancelled"]];
  return [["planned", "Planned"], ["running", "Running"], ["completed", "Completed"], ["cancelled", "Cancelled"]];
}
function Kpi({ label, value, accent, onClick, selected = false }: { label: string; value: string; accent: "pink" | "blue"; onClick: () => void; selected?: boolean }) {
  const tone = accent === "pink" ? "text-pink-300" : "text-sky-200";
  return <button type="button" aria-pressed={selected} onClick={onClick} className={`min-w-0 px-4 py-1.5 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white sm:px-5 ${tone} ${selected ? "bg-white/[.07]" : "hover:bg-white/[.04]"}`}><p className="truncate text-[11px] font-semibold sm:text-xs">{label}</p><p className="truncate text-lg font-semibold leading-tight tracking-tight tabular-nums sm:text-xl sm:leading-tight">{value}</p></button>;
}
function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  const style = "mt-1 w-full rounded-lg border border-white/10 bg-[#0c0c0f] px-3 py-2 text-sm text-white outline-none focus:border-[#FD52AF]/60";
  const styled = (child: React.ReactNode, key?: number) => {
    if (!isValidElement<{ className?: string }>(child)) return child;
    return cloneElement(child, { ...(key === undefined ? {} : { key }), className: `${style} ${child.props.className || ""}` });
  };
  return <label className="block text-xs text-white/55">{label}{required && <span className="text-[#FD52AF]"> *</span>}{Array.isArray(children) ? children.map(styled) : styled(children)}</label>;
}
