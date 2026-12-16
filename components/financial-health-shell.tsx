"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, BarChart3, CircleDollarSign, MapPinned, PencilLine, Plus, Save, Trash2, TrendingDown, TrendingUp, WalletCards, X } from "lucide-react";
import { getFinancialHealth, getLeads, saveFinancialHealth, type FinancialEntry, type FinancialEntryKind, type LeadRecord, type TaskFinancialSummary } from "../lib/crm-api";
import styles from "./financial-health-shell.module.css";

type CostKind = "fixed_cost" | "variable_cost";
type PeriodMonth = "all" | `${number}`;
const costLabels: Record<CostKind, string> = { fixed_cost: "Fixed costs", variable_cost: "Variable costs" };
const stateCoordinates: Record<string, { x: number; y: number }> = {
  AL: { x: 65, y: 67 }, AR: { x: 52, y: 60 }, AZ: { x: 25, y: 57 }, CA: { x: 14, y: 51 }, CO: { x: 37, y: 48 }, CT: { x: 84, y: 37 }, DC: { x: 79, y: 52 }, DE: { x: 81, y: 49 }, FL: { x: 76, y: 76 }, GA: { x: 70, y: 64 }, IA: { x: 54, y: 39 }, ID: { x: 27, y: 27 }, IL: { x: 62, y: 43 }, IN: { x: 66, y: 44 }, KS: { x: 49, y: 52 }, KY: { x: 67, y: 51 }, LA: { x: 57, y: 72 }, MA: { x: 86, y: 33 }, MD: { x: 80, y: 48 }, ME: { x: 86, y: 22 }, MI: { x: 65, y: 34 }, MN: { x: 55, y: 28 }, MO: { x: 57, y: 51 }, MS: { x: 62, y: 68 }, MT: { x: 38, y: 22 }, NC: { x: 74, y: 55 }, ND: { x: 52, y: 21 }, NE: { x: 49, y: 43 }, NH: { x: 84, y: 29 }, NJ: { x: 82, y: 43 }, NM: { x: 35, y: 62 }, NV: { x: 21, y: 42 }, NY: { x: 80, y: 34 }, OH: { x: 70, y: 42 }, OK: { x: 52, y: 59 }, OR: { x: 18, y: 30 }, PA: { x: 76, y: 40 }, RI: { x: 87, y: 37 }, SC: { x: 72, y: 61 }, SD: { x: 49, y: 31 }, TN: { x: 65, y: 57 }, TX: { x: 47, y: 69 }, UT: { x: 29, y: 45 }, VA: { x: 76, y: 50 }, VT: { x: 83, y: 27 }, WA: { x: 18, y: 19 }, WI: { x: 60, y: 31 }, WV: { x: 72, y: 48 }, WY: { x: 37, y: 34 },
};
function today() { return new Date().toISOString().slice(0, 10); }
function money(value: number) { return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value); }
function toAmount(value: string) { const parsed = Number(value); return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0; }
function createEntry(kind: CostKind): FinancialEntry { return { id: `financial-${crypto.randomUUID()}`, kind, description: "", amount: 0, entryDate: today(), notes: "" }; }
function isCostKind(kind: FinancialEntryKind): kind is CostKind { return kind === "fixed_cost" || kind === "variable_cost"; }
function dateParts(value?: string | null) { if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null; return { year: value.slice(0, 4), month: String(Number(value.slice(5, 7)) - 1) }; }
function monthName(month: string) { return new Date(Date.UTC(2020, Number(month), 1)).toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }); }
function leadState(lead: LeadRecord) { const match = lead.address?.match(/\b([A-Z]{2})\b(?:\s+\d{5}(?:-\d{4})?)?\s*$/i); return match?.[1]?.toUpperCase() ?? null; }

export function FinancialHealthShell() {
  const [entries, setEntries] = useState<FinancialEntry[]>([]);
  const [taskFinancials, setTaskFinancials] = useState<TaskFinancialSummary[]>([]);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [selectedYear, setSelectedYear] = useState("all");
  const [selectedMonth, setSelectedMonth] = useState<PeriodMonth>("all");
  const [activeCostTable, setActiveCostTable] = useState<CostKind | null>(null);
  const [expandedRevenueService, setExpandedRevenueService] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void Promise.all([getFinancialHealth(), getLeads({ limit: 1000 })]).then(([financials, leadResponse]) => {
      if (!mounted) return; setEntries(financials.entries); setTaskFinancials(financials.taskFinancials); setLeads(leadResponse.leads);
    }).catch((error) => { if (mounted) setMessage(error instanceof Error ? error.message : "Could not load financial data."); }).finally(() => { if (mounted) setIsLoading(false); });
    return () => { mounted = false; };
  }, []);

  const years = useMemo(() => { const values = new Set<string>(); entries.forEach((entry) => { const parts = dateParts(entry.entryDate); if (parts) values.add(parts.year); }); taskFinancials.forEach((task) => { const parts = dateParts(task.taskDate); if (parts) values.add(parts.year); }); return Array.from(values).sort((a, b) => Number(b) - Number(a)); }, [entries, taskFinancials]);
  const matchesPeriod = (value?: string | null) => { const parts = dateParts(value); if (!parts) return selectedYear === "all" && selectedMonth === "all"; return (selectedYear === "all" || parts.year === selectedYear) && (selectedMonth === "all" || parts.month === selectedMonth); };
  const visibleEntries = useMemo(() => entries.filter((entry) => isCostKind(entry.kind) && matchesPeriod(entry.entryDate)), [entries, selectedYear, selectedMonth]);
  const visibleTasks = useMemo(() => taskFinancials.filter((task) => matchesPeriod(task.taskDate)), [taskFinancials, selectedYear, selectedMonth]);
  const fixedCosts = useMemo(() => visibleEntries.filter((entry) => entry.kind === "fixed_cost").reduce((sum, entry) => sum + entry.amount, 0), [visibleEntries]);
  const manualVariableCosts = useMemo(() => visibleEntries.filter((entry) => entry.kind === "variable_cost").reduce((sum, entry) => sum + entry.amount, 0), [visibleEntries]);
  const taskRevenue = useMemo(() => visibleTasks.reduce((sum, task) => sum + task.revenue, 0), [visibleTasks]);
  const taskVariableCosts = useMemo(() => visibleTasks.reduce((sum, task) => sum + task.cost, 0), [visibleTasks]);
  const variableCosts = manualVariableCosts + taskVariableCosts;
  const totalCosts = fixedCosts + variableCosts;
  const netResult = taskRevenue - totalCosts;
  const netMargin = taskRevenue > 0 ? (netResult / taskRevenue) * 100 : 0;
  const costShare = taskRevenue > 0 ? (totalCosts / taskRevenue) * 100 : 0;
  const monthlyRows = useMemo(() => {
    const months = selectedMonth === "all" ? Array.from({ length: 12 }, (_, index) => String(index)) : [selectedMonth];
    return months.map((month) => { const monthEntries = entries.filter((entry) => isCostKind(entry.kind) && (selectedYear === "all" || dateParts(entry.entryDate)?.year === selectedYear) && dateParts(entry.entryDate)?.month === month); const monthTasks = taskFinancials.filter((task) => (selectedYear === "all" || dateParts(task.taskDate)?.year === selectedYear) && dateParts(task.taskDate)?.month === month); const revenue = monthTasks.reduce((sum, task) => sum + task.revenue, 0); const costs = monthEntries.reduce((sum, entry) => sum + entry.amount, 0) + monthTasks.reduce((sum, task) => sum + task.cost, 0); return { month, label: monthName(month), revenue, costs }; });
  }, [entries, taskFinancials, selectedYear, selectedMonth]);
  const chartMax = Math.max(1, ...monthlyRows.flatMap((row) => [row.revenue, row.costs]));
  const recentExpenses = useMemo(() => [...visibleEntries].sort((a, b) => b.amount - a.amount).slice(0, 5), [visibleEntries]);
  const topRevenueServices = useMemo(() => {
    const byService = new Map<string, {
      description: string;
      revenue: number;
      saleCount: number;
      sources: Map<string, { taskTitle: string; revenue: number; saleCount: number }>;
    }>();
    visibleTasks.forEach((task) => task.services.forEach((service) => {
      if (service.revenue <= 0) return;
      const description = service.description.trim() || "Uncategorized service";
      const key = description.toLocaleLowerCase();
      const current = byService.get(key) ?? { description, revenue: 0, saleCount: 0, sources: new Map() };
      const source = current.sources.get(task.taskId) ?? { taskTitle: task.taskTitle, revenue: 0, saleCount: 0 };
      current.revenue += service.revenue;
      current.saleCount += 1;
      source.revenue += service.revenue;
      source.saleCount += 1;
      current.sources.set(task.taskId, source);
      byService.set(key, current);
    }));
    return Array.from(byService.values())
      .sort((left, right) => right.revenue - left.revenue)
      .slice(0, 5);
  }, [visibleTasks]);
  const topRevenueTasks = topRevenueServices.map((service) => {
    const serviceKey = service.description.toLocaleLowerCase();
    const isExpanded = expandedRevenueService === serviceKey;
    const sources = Array.from(service.sources.entries()).sort(([, left], [, right]) => right.revenue - left.revenue);
    return {
      taskId: serviceKey,
      taskTitle: <>
        <button type="button" className={styles.serviceDrilldownButton} onClick={() => setExpandedRevenueService((current) => current === serviceKey ? null : serviceKey)} aria-expanded={isExpanded}>
          {service.description}
        </button>
        {isExpanded ? <span className={styles.serviceSources}>{sources.map(([taskId, source]) => <span key={taskId}><span>{source.taskTitle}</span><b>{money(source.revenue)}</b></span>)}</span> : null}
      </>,
      services: Array.from({ length: service.saleCount }),
      revenue: service.revenue,
    };
  });
  const stateCounts = useMemo(() => { const counts = new Map<string, number>(); leads.forEach((lead) => { const state = leadState(lead); if (state) counts.set(state, (counts.get(state) ?? 0) + 1); }); return Array.from(counts, ([state, count]) => ({ state, count, position: stateCoordinates[state] })).filter((item) => item.position).sort((a, b) => b.count - a.count); }, [leads]);
  const mappedCustomers = stateCounts.reduce((sum, item) => sum + item.count, 0);
  const selectedPeriod = `${selectedMonth === "all" ? "All months" : monthName(selectedMonth)}${selectedYear === "all" ? " · All years" : ` · ${selectedYear}`}`;
  function updateEntry(id: string, patch: Partial<FinancialEntry>) { setEntries((current) => current.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry))); }
  function addEntry(kind: CostKind) { setEntries((current) => [createEntry(kind), ...current]); }
  function removeEntry(id: string) { setEntries((current) => current.filter((entry) => entry.id !== id)); }
  async function save() { setIsSaving(true); setMessage(null); try { const response = await saveFinancialHealth(entries); setEntries(response.entries); setMessage("Cost data saved successfully."); } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save financial data."); } finally { setIsSaving(false); } }
  const renderCostTable = (kind: CostKind) => {
    if (activeCostTable !== kind) return null;
    const items = entries.filter((entry) => entry.kind === kind); const total = items.reduce((sum, entry) => sum + entry.amount, 0);
    return <div className={styles.modalBackdrop} role="presentation" onMouseDown={() => setActiveCostTable(null)}><section className={styles.costModal} role="dialog" aria-modal="true" aria-labelledby={`${kind}-heading`} onMouseDown={(event) => event.stopPropagation()}><header className={styles.modalHeader}><div><p className={styles.eyebrow}>Cost register</p><h2 id={`${kind}-heading`}>{costLabels[kind]}</h2><p>Add, revise, or remove the entries that feed this dashboard.</p></div><button type="button" className={styles.iconButton} onClick={() => setActiveCostTable(null)} aria-label="Close cost table"><X size={18} /></button></header><div className={styles.tableWrap}><table><thead><tr><th>Description</th><th>Amount</th><th>Date</th><th aria-label="Actions" /></tr></thead><tbody>{items.map((entry) => <tr key={entry.id}><td><input value={entry.description} onChange={(event) => updateEntry(entry.id, { description: event.target.value })} placeholder="e.g. Office rent" aria-label={`${costLabels[kind]} description`} /></td><td><input type="number" min="0" step="0.01" value={entry.amount} onChange={(event) => updateEntry(entry.id, { amount: toAmount(event.target.value) })} aria-label={`${costLabels[kind]} amount`} /></td><td><input type="date" value={entry.entryDate ?? today()} onChange={(event) => updateEntry(entry.id, { entryDate: event.target.value })} aria-label={`${costLabels[kind]} date`} /></td><td><button type="button" className={styles.deleteButton} onClick={() => removeEntry(entry.id)} aria-label="Delete expense"><Trash2 size={16} /></button></td></tr>)}{items.length === 0 ? <tr><td colSpan={4} className={styles.emptyCell}>No entries yet. Add the first expense below.</td></tr> : null}</tbody></table></div><footer className={styles.modalFooter}><div><span>Registered total</span><strong>{money(total)}</strong></div><div className={styles.modalActions}><button type="button" className={styles.secondaryButton} onClick={() => addEntry(kind)}><Plus size={16} /> Add entry</button><button type="button" className={styles.saveButton} onClick={() => { setActiveCostTable(null); void save(); }} disabled={isSaving}><Save size={16} /> {isSaving ? "Saving…" : "Save costs"}</button></div></footer></section></div>;
  };
  return <main className={styles.page}>
    <nav className={styles.globalNav} aria-label="Primary navigation"><Link href="/dashboard" className={styles.backLink}><ArrowLeft size={16} /> Dashboard</Link><span>Financial intelligence</span></nav>
    <header className={styles.header}><div><p className={styles.eyebrow}>Executive dashboard · P&amp;L</p><h1>See the story behind your money.</h1><p>Track cash coming in, operating costs, profitability, and where your client base is growing.</p></div><div className={styles.headerActions}><span className={styles.periodPill}>{selectedPeriod}</span><button type="button" className={styles.saveButton} onClick={() => void save()} disabled={isSaving || isLoading}><Save size={16} /> {isSaving ? "Saving…" : "Save changes"}</button></div></header>
    <section className={styles.filters} aria-label="Financial period"><label><span>Year</span><select value={selectedYear} onChange={(event) => setSelectedYear(event.target.value)}><option value="all">All years</option>{years.map((year) => <option key={year} value={year}>{year}</option>)}</select></label><label><span>Month</span><select value={selectedMonth} onChange={(event) => setSelectedMonth(event.target.value as PeriodMonth)}><option value="all">All months</option>{Array.from({ length: 12 }, (_, index) => <option key={index} value={String(index)}>{new Date(Date.UTC(2020, index, 1)).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" })}</option>)}</select></label></section>
    {message ? <p className={styles.message}>{message}</p> : null}
    <section className={styles.overview} aria-label="Profit and loss overview"><article className={`${styles.metricCard} ${styles.revenueMetric}`}><div className={styles.metricIcon}><TrendingUp size={20} /></div><span>Cash in · Wallet revenue</span><strong>{money(taskRevenue)}</strong><small>{visibleTasks.length} task{visibleTasks.length === 1 ? "" : "s"} in the period</small></article><article className={styles.metricCard}><div className={styles.metricIcon}><TrendingDown size={20} /></div><span>Cash out · Operating costs</span><strong>{money(totalCosts)}</strong><small>{costShare.toFixed(1)}% of total revenue</small></article><article className={`${styles.metricCard} ${netResult >= 0 ? styles.profitMetric : styles.lossMetric}`}><div className={styles.metricIcon}><CircleDollarSign size={20} /></div><span>Net P&amp;L</span><strong>{money(netResult)}</strong><small>{netMargin.toFixed(1)}% net margin</small></article><article className={styles.metricCard}><div className={styles.metricIcon}><WalletCards size={20} /></div><span>Cost structure</span><strong>{fixedCosts > variableCosts ? "Fixed-led" : "Variable-led"}</strong><small>{money(Math.max(fixedCosts, variableCosts))} is the larger cost group</small></article></section>
    <section className={styles.storyCard} aria-label="Financial narrative"><div className={styles.storyIcon}><BarChart3 size={22} /></div><div><p className={styles.eyebrow}>The story this period</p><h2>{taskRevenue === 0 ? "No Wallet revenue has been recorded for this period." : netResult >= 0 ? `Every $1.00 earned is retaining ${money(netMargin / 100)} in profit.` : `Costs are outpacing revenue by ${money(Math.abs(netResult))}.`}</h2><p>{taskRevenue === 0 ? "Add revenue to task Wallets to start the P&L story." : netResult >= 0 ? "Your operation is profitable. Use the charts below to see which revenue streams and costs are driving the result." : "Start with the highest costs below, then compare them with the Wallet services producing revenue."}</p></div><div className={styles.storyStat}><span>Revenue / costs</span><strong>{totalCosts > 0 ? `${(taskRevenue / totalCosts).toFixed(2)}x` : "—"}</strong></div></section>
    <section className={styles.primaryGrid}><article className={styles.chartCard}><div className={styles.cardHeading}><div><p className={styles.eyebrow}>Cash movement</p><h2>Revenue versus operating costs</h2><p>Follow the monthly balance to spot momentum and pressure points.</p></div><span className={styles.chartKey}><i /> Revenue <b /> Costs</span></div><div className={styles.barChart}>{monthlyRows.map((row) => <div className={styles.chartMonth} key={row.month}><div className={styles.bars}><span className={styles.inBar} style={{ height: `${Math.max(2, (row.revenue / chartMax) * 100)}%` }} title={`Revenue ${money(row.revenue)}`} /><span className={styles.outBar} style={{ height: `${Math.max(2, (row.costs / chartMax) * 100)}%` }} title={`Costs ${money(row.costs)}`} /></div><small>{row.label}</small></div>)}</div><div className={styles.chartFoot}><span>Income</span><strong>{money(taskRevenue)}</strong><span>Expenses</span><strong>{money(totalCosts)}</strong><span>Net</span><strong className={netResult >= 0 ? styles.green : styles.red}>{money(netResult)}</strong></div></article><article className={styles.pnlCard}><div className={styles.cardHeading}><div><p className={styles.eyebrow}>P&amp;L snapshot</p><h2>Where each dollar goes</h2></div></div><div className={styles.donutWrap}><div className={styles.donut} style={{ background: `conic-gradient(#23b99a 0 ${Math.max(0, fixedCosts / Math.max(totalCosts, 1) * 360)}deg, #f3ad5b ${Math.max(0, fixedCosts / Math.max(totalCosts, 1) * 360)}deg 360deg)` }}><div><strong>{netMargin.toFixed(0)}%</strong><span>margin</span></div></div><div className={styles.donutLegend}><p><i className={styles.fixedMark} /> Fixed costs <strong>{money(fixedCosts)}</strong></p><p><i className={styles.variableMark} /> Variable costs <strong>{money(variableCosts)}</strong></p></div></div><div className={styles.pnlLine}><span>Total revenue</span><strong>{money(taskRevenue)}</strong></div><div className={styles.pnlLine}><span>Total costs</span><strong>{money(totalCosts)}</strong></div><div className={styles.pnlResult}><span>Net result</span><strong>{money(netResult)}</strong></div></article></section>
    <section className={styles.insightGrid}><article className={styles.insightCard}><div className={styles.cardHeading}><div><p className={styles.eyebrow}>Cost control</p><h2>Manage the cost base</h2><p>Expense records live in focused tables, not on the dashboard.</p></div></div><div className={styles.costControls}><button type="button" onClick={() => setActiveCostTable("fixed_cost")}><span className={styles.costBadge}>F</span><span><strong>Fixed costs</strong><small>Recurring operating expenses</small></span><b>{money(fixedCosts)}</b><PencilLine size={16} /></button><button type="button" onClick={() => setActiveCostTable("variable_cost")}><span className={styles.costBadge}>V</span><span><strong>Variable costs</strong><small>Costs tied to work volume</small></span><b>{money(variableCosts)}</b><PencilLine size={16} /></button></div><div className={styles.expenseFocus}><span>Largest manual costs</span>{recentExpenses.length ? recentExpenses.map((expense) => <p key={expense.id}><span>{expense.description || "Untitled expense"}</span><strong>{money(expense.amount)}</strong></p>) : <p className={styles.muted}>No manual costs in this period.</p>}</div></article><article className={styles.insightCard}><div className={styles.cardHeading}><div><p className={styles.eyebrow}>Revenue intelligence</p><h2>Top Wallet revenue sources</h2><p>Services with the strongest contribution in this period.</p></div></div><div className={styles.rankList}>{topRevenueTasks.length ? topRevenueTasks.map((task, index) => <div key={task.taskId} className={styles.rankRow}><span>{String(index + 1).padStart(2, "0")}</span><div><strong>{task.taskTitle}</strong><small>{task.services.length} service{task.services.length === 1 ? "" : "s"}</small></div><b>{money(task.revenue)}</b></div>) : <p className={styles.muted}>No Wallet revenue in this period.</p>}</div></article><article className={`${styles.insightCard} ${styles.mapCard}`}><div className={styles.cardHeading}><div><p className={styles.eyebrow}>Customer footprint</p><h2>Where your clients are</h2><p>{mappedCustomers} client{mappedCustomers === 1 ? "" : "s"} with a recognizable US address.</p></div><MapPinned size={21} /></div><div className={styles.mapCanvas} role="img" aria-label="Map showing client distribution by state"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="M12 22 L30 13 L53 15 L67 22 L86 30 L86 42 L79 49 L78 57 L73 60 L80 78 L70 74 L63 66 L55 70 L48 65 L38 68 L31 61 L20 58 L14 46 Z" /></svg>{stateCounts.slice(0, 7).map((item) => <span className={styles.mapPin} key={item.state} style={{ left: `${item.position.x}%`, top: `${item.position.y}%` }}><b>{item.state}</b><small>{item.count}</small></span>)}</div><div className={styles.stateList}>{stateCounts.length ? stateCounts.slice(0, 3).map((item) => <span key={item.state}><b>{item.state}</b>{item.count} client{item.count === 1 ? "" : "s"}</span>) : <span className={styles.muted}>Add client addresses to reveal the footprint.</span>}</div></article></section>
    {renderCostTable("fixed_cost")}{renderCostTable("variable_cost")}
  </main>;
}
