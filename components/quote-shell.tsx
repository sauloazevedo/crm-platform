"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Plus, Save, Trash2, Printer } from "lucide-react";
import { getQuoteDraft, saveQuoteDraft, type QuoteDraft, type QuoteService } from "../lib/crm-api";
import styles from "./quote-shell.module.css";

const blank = (): QuoteDraft => ({ clientName: "", quoteDate: new Date().toISOString().slice(0, 10), services: [{ id: crypto.randomUUID(), amount: 0, description: "" }], installments: 1, installmentAmount: 0, paymentPlan: "", paymentMethods: "", notes: "" });
const money = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value || 0);

export function QuoteShell() {
  const [draft, setDraft] = useState<QuoteDraft>(blank);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => { let active = true; void getQuoteDraft().then((r) => { if (active) setDraft(r.draft); }).catch((e) => active && setMessage(e instanceof Error ? e.message : "Could not load quote.")).finally(() => active && setLoading(false)); return () => { active = false; }; }, []);
  const total = useMemo(() => draft.services.reduce((sum, item) => sum + (Number(item.amount) || 0), 0), [draft.services]);
  function update(patch: Partial<QuoteDraft>) { setDraft((d) => ({ ...d, ...patch })); }
  function updateService(id: string, patch: Partial<QuoteService>) { update({ services: draft.services.map((item) => item.id === id ? { ...item, ...patch } : item) }); }
  function addService() { update({ services: [...draft.services, { id: crypto.randomUUID(), amount: 0, description: "" }] }); }
  function removeService(id: string) { update({ services: draft.services.filter((item) => item.id !== id) }); }
  const suggestedInstallment = draft.installments > 0 ? total / draft.installments : total;
  async function save() { setSaving(true); setMessage(""); try { const result = await saveQuoteDraft({ ...draft, installmentAmount: draft.installmentAmount || suggestedInstallment }); setDraft(result.draft); setMessage("Quote saved for your user."); } catch (e) { setMessage(e instanceof Error ? e.message : "Could not save quote."); } finally { setSaving(false); } }
  return <main className={styles.page}>
    <nav><Link href="/dashboard" className={styles.back}><ArrowLeft size={16} /> Dashboard</Link></nav>
    <header className={styles.header}><div><p className={styles.eyebrow}>Dashboard tool</p><h1>Quote builder</h1><p>Adapt the latest estimate and print it for your client. Each user has an independent draft.</p></div><div className={styles.actions}><button onClick={() => window.print()} type="button" className={styles.secondary}><Printer size={16} /> Print</button><button onClick={() => void save()} type="button" className={styles.primary} disabled={saving || loading}><Save size={16} /> {saving ? "Saving…" : "Save draft"}</button></div></header>
    {message ? <p className={styles.message}>{message}</p> : null}
    <section className={styles.editor}><div className={styles.fields}><label>Client name<input value={draft.clientName} onChange={(e) => update({ clientName: e.target.value })} /></label><label>Quote date<input type="date" value={draft.quoteDate} onChange={(e) => update({ quoteDate: e.target.value })} /></label></div>
      <div className={styles.paper} id="quote-paper"><div className={styles.logo}>SMART<span>TAX</span>RETURNS</div><div className={styles.table}><div className={styles.tableHead}><strong>Valor</strong><strong>Serviço</strong></div>{draft.services.map((item) => <div className={styles.row} key={item.id}><div><span>$</span><input type="number" min="0" step="0.01" value={item.amount || ""} onChange={(e) => updateService(item.id, { amount: Number(e.target.value) || 0 })} /></div><textarea value={item.description} onChange={(e) => updateService(item.id, { description: e.target.value })} placeholder="Describe the service, tax year, fees, and details" /><button type="button" onClick={() => removeService(item.id)} aria-label="Remove service"><Trash2 size={15} /></button></div>)}<div className={styles.total}><strong>{money(total)}</strong><strong>Total</strong></div></div><button type="button" className={styles.add} onClick={addService}><Plus size={15} /> Add service</button>
        <div className={styles.plan}><h3>🗓 Plano de parcelamento</h3><div className={styles.planFields}><label>Installments<input type="number" min="1" value={draft.installments} onChange={(e) => update({ installments: Math.max(1, Number(e.target.value) || 1) })} /></label><label>Amount per installment<input type="number" min="0" step="0.01" value={draft.installmentAmount || suggestedInstallment} onChange={(e) => update({ installmentAmount: Number(e.target.value) || 0 })} /></label><label>Payment plan<input value={draft.paymentPlan} onChange={(e) => update({ paymentPlan: e.target.value })} placeholder="January through March 2027" /></label></div><p>Payment: <strong>{draft.installments} × {money(draft.installmentAmount || suggestedInstallment)}</strong></p><h3>💳 Formas de pagamento</h3><textarea value={draft.paymentMethods} onChange={(e) => update({ paymentMethods: e.target.value })} placeholder="Zelle: ...&#10;Card (6% fee)" /></div>
      </div>
    </section>
  </main>;
}
