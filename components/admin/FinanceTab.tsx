"use client";

import { cloneElement, isValidElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Paperclip, Plus } from "lucide-react";

type Category = "Software" | "Merch" | "Advertising";
type FinanceRecord = {
  id: string; category: Category; name: string; vendor: string; amount: number | null;
  amount_kind: "recurring_rate" | "estimate" | "budget"; frequency: "monthly" | "annual" | "one_time" | null;
  quantity: number | null; status: string; payment_status: "unknown" | "unpaid" | "paid";
  actual_amount: number | null; paid_on: string | null; renewal_date: string | null;
  campaign_start: string | null; campaign_end: string | null; related_song_id: string | null;
  receipt_paths?: string[];
  website: string; purchase_url: string; thumbnail_url: string; description: string; notes: string;
};
type Draft = Omit<FinanceRecord, "id">;
const categories: (Category | "All")[] = ["All", "Software", "Merch", "Advertising"];
const emptyDraft = (): Draft => ({ category: "Software", name: "", vendor: "", amount: null, amount_kind: "recurring_rate", frequency: "monthly", quantity: null, status: "active", payment_status: "unknown", actual_amount: null, paid_on: null, renewal_date: null, campaign_start: null, campaign_end: null, related_song_id: null, website: "", purchase_url: "", thumbnail_url: "", description: "", notes: "" });
const cash = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Math.ceil(value));
const dateLabel = (date: string | null) => date ? new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "—";
const actual = (r: FinanceRecord) => r.payment_status === "paid" && r.paid_on && r.actual_amount !== null ? r.actual_amount : null;
const categoryTone: Record<Category, string> = { Software: "text-sky-300 bg-sky-300/10", Merch: "text-amber-300 bg-amber-300/10", Advertising: "text-violet-300 bg-violet-300/10" };
const statusTone: Record<string, string> = { active: "text-emerald-300", running: "text-emerald-300", received: "text-emerald-300", paid: "text-emerald-300", ordered: "text-sky-300", planned: "text-amber-200", needs_review: "text-amber-200", unknown: "text-white/50", unpaid: "text-white/60", cancelled: "text-white/35", completed: "text-white/60" };

export default function FinanceTab() {
  const [records, setRecords] = useState<FinanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [period, setPeriod] = useState<"month" | "year" | "all">("month");
  const [recurringView, setRecurringView] = useState<"monthly" | "annual">("monthly");
  const [filter, setFilter] = useState<Category | "All">("All");
  const [query, setQuery] = useState("");
  const [editor, setEditor] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [receiptBusyId, setReceiptBusyId] = useState("");
  const [receiptViewer, setReceiptViewer] = useState<{ title: string; receipts: Array<{ path: string; url: string }> } | null>(null);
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

  const inPeriod = useCallback((date: string | null) => {
    if (!date || period === "all") return Boolean(date);
    const d = new Date(`${date}T12:00:00`), now = new Date();
    return period === "month" ? d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() : d.getFullYear() === now.getFullYear();
  }, [period]);
  const paidRecords = useMemo(() => records.filter(r => actual(r) !== null && inPeriod(r.paid_on)), [records, inPeriod]);
  const totals = useMemo(() => {
    const software = records.filter(r => r.category === "Software" && r.status === "active" && r.amount_kind === "recurring_rate" && r.amount !== null);
    const monthly = software.reduce((sum, r) => sum + (r.frequency === "monthly" ? r.amount! : r.frequency === "annual" ? r.amount! / 12 : 0), 0);
    const annual = software.reduce((sum, r) => sum + (r.frequency === "monthly" ? r.amount! * 12 : r.frequency === "annual" ? r.amount! : 0), 0);
    const spent = (category?: Category) => paidRecords.filter(r => !category || r.category === category).reduce((sum, r) => sum + (actual(r) || 0), 0);
    return { monthly, annual, merch: spent("Merch"), advertising: spent("Advertising"), total: spent() };
  }, [records, paidRecords]);
  const breakdown = useMemo(() => ([{ category: "Software" as Category, value: paidRecords.filter(r => r.category === "Software").reduce((s, r) => s + (actual(r) || 0), 0) }, { category: "Merch" as Category, value: totals.merch }, { category: "Advertising" as Category, value: totals.advertising }]), [paidRecords, totals]);
  const maxBreakdown = Math.max(...breakdown.map(x => x.value), 0);
  const filtered = useMemo(() => records.filter(r => {
    const emptyAdPlaceholder = r.category === "Advertising" && r.amount === null && r.actual_amount === null && !r.campaign_start && !r.campaign_end && !r.notes && !r.description;
    return (!emptyAdPlaceholder || filter !== "All") && (filter === "All" || r.category === filter) && `${r.name} ${r.vendor} ${r.description} ${r.notes}`.toLowerCase().includes(query.toLowerCase());
  }).sort((a, b) => a.name.localeCompare(b.name)), [records, filter, query]);
  const openNew = () => setEditor({ id: null, draft: emptyDraft() });
  const openEdit = (record: FinanceRecord) => { const { id, ...draft } = record; setEditor({ id, draft }); };

  async function uploadReceipt(record: FinanceRecord, file?: File) {
    if (!file) return;
    setReceiptBusyId(record.id); setNotice("");
    try {
      const form = new FormData(); form.set("file", file);
      const response = await fetch(`/api/admin/finance/${record.id}/receipts`, { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to upload the receipt.");
      setRecords(rows => rows.map(row => row.id === record.id ? result.record : row));
      setNotice(`Receipt added to ${record.name}.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to upload the receipt."); }
    finally { setReceiptBusyId(""); const input = receiptInputs.current[record.id]; if (input) input.value = ""; }
  }

  async function showReceipts(record: FinanceRecord) {
    try {
      const response = await fetch(`/api/admin/finance/${record.id}/receipts`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load receipts.");
      setReceiptViewer({ title: record.name, receipts: result.receipts || [] });
    } catch (error) { setNotice(error instanceof Error ? error.message : "Unable to load receipts."); }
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

  const activeRecurringCount = records.filter(r => r.category === "Software" && r.status === "active" && r.amount_kind === "recurring_rate" && r.frequency && r.amount !== null).length;
  const today = new Date().toISOString().slice(0, 10);
  const upcomingRenewals = records.filter(r => r.category === "Software" && r.status === "active" && r.renewal_date && r.renewal_date >= today).sort((a, b) => a.renewal_date!.localeCompare(b.renewal_date!));
  const periodLabel = period === "month" ? "This month" : period === "year" ? "This year" : "All time";
  const recurringDisplay = recurringView === "monthly" ? totals.monthly : totals.annual;

  return <section className="space-y-7 text-white">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-[11px] font-bold tracking-[.22em] text-[#FD52AF]">STUDIO COSTS</p><h2 className="mt-1 text-2xl font-bold tracking-tight">Finance</h2><p className="mt-1 text-sm text-white/55">Your music business, at a glance.</p></div>
      <button onClick={openNew} className="rounded-lg bg-[#FD52AF] px-4 py-2.5 text-sm font-semibold text-black transition hover:bg-[#ff77c0] focus:outline-none focus:ring-2 focus:ring-[#FD52AF] focus:ring-offset-2 focus:ring-offset-black">+ Add Expense</button>
    </header>

    <section aria-label="Financial overview">
      <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold">Financial overview</h3><div className="flex rounded-lg bg-white/[.05] p-1" aria-label="Recurring cost view">{(["monthly", "annual"] as const).map(v => <button key={v} onClick={() => setRecurringView(v)} className={`rounded-md px-2.5 py-1 text-xs capitalize ${recurringView === v ? "bg-white/10 text-white" : "text-white/45 hover:text-white"}`}>{v}</button>)}</div></div>
      <div className="grid w-full grid-cols-3 gap-2">
        <Kpi label={`Recurring costs · ${recurringView}`} value={activeRecurringCount ? `${cash(recurringDisplay)} / ${recurringView === "monthly" ? "mo" : "yr"}` : "Not set up"} accent="pink" />
        <Kpi label="Monthly cost" value={cash(totals.merch)} onClick={() => setFilter("Merch")} accent="amber" />
        <Kpi label="Total spent" value={cash(totals.total)} onClick={() => setFilter("All")} accent="blue" />
      </div>
    </section>

    <section className="rounded-xl border border-white/[.08] bg-[#111114] p-4 sm:p-5" aria-label="Spending breakdown">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold">Spend by category</h3><p className="mt-1 text-xs text-white/45">{periodLabel}</p></div><div className="flex gap-1 rounded-lg bg-white/[.04] p-1">{(["month", "year", "all"] as const).map(v => <button key={v} onClick={() => setPeriod(v)} className={`rounded-md px-2.5 py-1.5 text-xs ${period === v ? "bg-white/10 text-white" : "text-white/45 hover:text-white"}`}>{v === "month" ? "This Month" : v === "year" ? "This Year" : "All Time"}</button>)}</div></div>
      <div role="img" aria-label={`Vertical bar chart of spending by category for ${periodLabel.toLowerCase()}`} className="grid h-60 grid-cols-3 gap-4 border-b border-white/[.08] px-2 sm:gap-8 sm:px-8">{breakdown.map(({ category, value }) => { const color = category === "Software" ? "#7dd3fc" : category === "Merch" ? "#fcd34d" : "#c4b5fd"; const height = maxBreakdown ? Math.max(value / maxBreakdown * 100, value ? 3 : 0) : 0; return <div key={category} className="flex min-w-0 flex-col items-center justify-end gap-2"><span className="text-xs font-semibold tabular-nums text-white/75 sm:text-sm">{cash(value)}</span><div className="relative h-40 w-full max-w-28 overflow-hidden rounded-t-lg bg-white/[.04]"><div className="absolute inset-x-0 bottom-0 rounded-t-lg transition-[height] duration-300" style={{ height: `${height}%`, backgroundColor: color, boxShadow: value ? `0 0 18px ${color}44` : undefined }}/></div><span className="pb-2 text-center text-xs font-semibold text-white/65 sm:text-sm">{category}</span></div>; })}</div>
    </section>

    {upcomingRenewals.length > 0 && <details className="rounded-xl border border-white/[.08] bg-[#111114] px-4 py-3"><summary className="cursor-pointer text-xs font-semibold text-white/75">Upcoming renewals <span className="ml-1 font-normal text-white/40">{upcomingRenewals.length}</span></summary><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{upcomingRenewals.map(r => <button key={r.id} onClick={() => openEdit(r)} className="flex items-center justify-between gap-3 rounded-lg bg-white/[.03] px-3 py-2 text-left text-xs hover:bg-white/[.06]"><span className="truncate">{r.vendor || r.name}</span><span className="shrink-0 text-white/50">{dateLabel(r.renewal_date)}</span></button>)}</div></details>}

    <section aria-label="Expense tracker">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold">Expense tracker</h3><p className="mt-1 text-xs text-white/45">Search, review, and update your business costs.</p></div><button onClick={() => void load()} className="text-xs text-white/55 transition hover:text-white">Refresh</button></div>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="finance-search">Search expenses</label><input id="finance-search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search item or vendor" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#111114] px-3 py-2.5 text-sm outline-none placeholder:text-white/35 focus:border-[#FD52AF]/60" />
        <div className="flex gap-1 rounded-lg bg-white/[.04] p-1">{categories.map(category => <button key={category} onClick={() => setFilter(category)} className={`rounded-md px-3 py-1.5 text-xs ${filter === category ? "bg-white/10 text-white" : "text-white/50 hover:text-white"}`}>{category}</button>)}</div>
      </div>
      {notice && <p role="status" className="mb-3 text-xs text-[#FD52AF]">{notice}</p>}
      {loadError ? <div role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/[.06] p-4 text-sm text-rose-100">{loadError}<button className="ml-3 underline" onClick={() => void load()}>Try again</button></div> : loading ? <div className="rounded-xl border border-white/[.08] bg-[#111114] p-6 text-sm text-white/50">Loading expenses…</div> : filtered.length === 0 ? <div className="rounded-xl border border-white/[.08] bg-[#111114] p-6 text-sm text-white/50">{records.length ? "No expenses match your search." : "No expenses yet. Add one to start tracking."}</div> : <div className="overflow-hidden rounded-xl border border-white/[.08] bg-[#111114]">
        <div>{filtered.map(record => <div key={record.id} className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-2 border-b border-white/[.06] px-3 py-3 transition last:border-0 hover:bg-white/[.025] sm:grid-cols-[minmax(0,1fr)_9rem_8rem_auto] sm:gap-4 sm:px-5">
          <button type="button" onClick={() => openEdit(record)} className="flex min-w-0 items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FD52AF]">
          <span className="flex min-w-0 items-center gap-2.5">{record.thumbnail_url && <img src={record.thumbnail_url} alt="" className="h-10 w-10 shrink-0 rounded-md object-cover" loading="lazy" />}<span className="min-w-0"><span className="block truncate text-sm font-semibold">{record.name}</span><span className="block truncate text-xs text-white/45">{record.vendor || "Vendor not set"}</span></span></span>
          </button>
          <span className={`inline-flex justify-self-center rounded-full px-2.5 py-1 text-[10px] font-semibold ${categoryTone[record.category]}`}>{record.category}</span>
          <span className="min-w-16 text-right text-sm font-semibold tabular-nums">{actual(record) !== null ? cash(actual(record)!) : record.amount !== null ? cash(record.amount) : "—"}</span>
          <span className="flex items-center gap-1"><input ref={node => { receiptInputs.current[record.id] = node; }} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" aria-label={`Choose receipt for ${record.name}`} onChange={event => void uploadReceipt(record, event.currentTarget.files?.[0])}/>{Boolean(record.receipt_paths?.length) && <button type="button" title="View receipts" aria-label={`View ${record.receipt_paths?.length} receipts for ${record.name}`} onClick={() => void showReceipts(record)} className="relative grid h-8 w-8 place-items-center rounded-lg text-white/55 hover:bg-white/[.08] hover:text-white"><Paperclip size={15}/><span className="absolute -right-0.5 -top-0.5 text-[9px] font-bold text-[#ff9dcd]">{record.receipt_paths?.length}</span></button>}<button type="button" title="Add receipt" aria-label={`Add receipt to ${record.name}`} disabled={receiptBusyId === record.id} onClick={() => receiptInputs.current[record.id]?.click()} className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-[#ff9dcd] transition hover:border-[#FD52AF]/50 hover:bg-[#FD52AF]/10 disabled:opacity-40"><Plus size={16}/></button></span>
        </div>)}</div>
      </div>}
      <p className="mt-2 text-[11px] text-white/35">Only payments with a recorded amount and date count toward actual spending.</p>
    </section>

    {editor && <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget && !saving) setEditor(null); }}>
      <form onSubmit={save} role="dialog" aria-modal="true" aria-labelledby="finance-editor-title" className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-white/10 bg-[#141417] p-5 shadow-2xl sm:rounded-2xl">
        <div className="mb-5 flex items-center justify-between"><div><p className="text-[10px] font-bold tracking-[.2em] text-[#FD52AF]">EXPENSE TRACKER</p><h3 id="finance-editor-title" className="mt-1 text-lg font-semibold">{editor.id ? "Edit expense" : "Add expense"}</h3></div><button type="button" disabled={saving} onClick={() => setEditor(null)} aria-label="Close" className="rounded-md px-2 py-1 text-xl text-white/50 hover:bg-white/5 hover:text-white">×</button></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Expense name" required><input required maxLength={180} value={editor.draft.name} onChange={e => setEditor({ ...editor, draft: { ...editor.draft, name: e.target.value } })} /></Field>
          <Field label="Category"><select value={editor.draft.category} onChange={e => { const category = e.target.value as Category; const draft = { ...editor.draft, category, amount_kind: category === "Software" ? "recurring_rate" as const : category === "Advertising" ? "budget" as const : "estimate" as const, frequency: category === "Software" ? "monthly" as const : "one_time" as const, status: category === "Software" ? "active" : "planned" }; setEditor({ ...editor, draft }); }}><option>Software</option><option>Merch</option><option>Advertising</option></select></Field>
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
    {receiptViewer && <div className="fixed inset-0 z-[120] grid place-items-center bg-black/75 p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setReceiptViewer(null); }}><section role="dialog" aria-modal="true" aria-label={`Receipts for ${receiptViewer.title}`} className="w-full max-w-lg rounded-2xl border border-[#FD52AF]/30 bg-[#141417] p-5 shadow-2xl"><div className="mb-4 flex items-center"><h3 className="mr-auto truncate font-semibold text-white">Receipts · {receiptViewer.title}</h3><button type="button" aria-label="Close receipts" onClick={() => setReceiptViewer(null)} className="rounded-lg px-2 py-1 text-xl text-white/55 hover:bg-white/10">×</button></div>{receiptViewer.receipts.length ? <ul className="space-y-2">{receiptViewer.receipts.map((receipt, index) => <li key={receipt.path}><a href={receipt.url} target="_blank" rel="noreferrer" className="block rounded-lg border border-white/10 px-3 py-3 text-sm text-[#ff9dcd] hover:border-[#FD52AF]/40 hover:bg-white/[.04]">Receipt {index + 1} · {receipt.path.split("/").at(-1)}</a></li>)}</ul> : <p className="text-sm text-white/50">No receipts attached.</p>}</section></div>}
  </section>;
}

function statusOptions(category: Category): [string, string][] {
  if (category === "Software") return [["active", "Active"], ["needs_review", "Needs review"], ["planned", "Planned"], ["cancelled", "Cancelled"]];
  if (category === "Merch") return [["active", "Idea"], ["planned", "Planned"], ["ordered", "Ordered"], ["received", "Received"], ["cancelled", "Cancelled"]];
  return [["planned", "Planned"], ["running", "Running"], ["completed", "Completed"], ["cancelled", "Cancelled"]];
}
function Kpi({ label, value, accent, onClick }: { label: string; value: string; accent: string; onClick?: () => void }) {
  const tone: Record<string, string> = { pink: "border-pink-400/25 bg-pink-400/[.06] text-pink-300", amber: "border-amber-300/25 bg-amber-300/[.06] text-amber-200", violet: "border-violet-300/25 bg-violet-300/[.06] text-violet-200", blue: "border-sky-300/25 bg-sky-300/[.06] text-sky-200" };
  const content = <><p className="truncate text-[11px] text-white/55 sm:text-xs">{label}</p><p className={`mt-1.5 truncate text-lg font-semibold tracking-tight tabular-nums sm:text-xl ${tone[accent]?.split(" ").at(-1) || "text-white"}`}>{value}</p></>;
  return onClick ? <button onClick={onClick} className={`min-w-0 rounded-xl border p-2.5 text-left transition hover:brightness-125 sm:p-3 ${tone[accent] || "border-white/[.08] bg-[#111114]"}`}>{content}</button> : <div className={`min-w-0 rounded-xl border p-2.5 sm:p-3 ${tone[accent] || "border-white/[.08] bg-[#111114]"}`}>{content}</div>;
}
function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  const style = "mt-1 w-full rounded-lg border border-white/10 bg-[#0c0c0f] px-3 py-2 text-sm text-white outline-none focus:border-[#FD52AF]/60";
  const styled = (child: React.ReactNode, key?: number) => {
    if (!isValidElement<{ className?: string }>(child)) return child;
    return cloneElement(child, { ...(key === undefined ? {} : { key }), className: `${style} ${child.props.className || ""}` });
  };
  return <label className="block text-xs text-white/55">{label}{required && <span className="text-[#FD52AF]"> *</span>}{Array.isArray(children) ? children.map(styled) : styled(children)}</label>;
}
