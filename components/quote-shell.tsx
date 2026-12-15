"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Bold, ListOrdered, Plus, Printer, Save, Trash2 } from "lucide-react";
import { getQuoteDraft, saveQuoteDraft, type QuoteDraft, type QuoteService } from "../lib/crm-api";
import styles from "./quote-shell.module.css";

function today() {
  return new Date().toISOString().slice(0, 10);
}

function formatMonthYear(dateValue: string) {
  const parsed = new Date(`${dateValue || today()}T12:00:00`);
  return Number.isNaN(parsed.getTime())
    ? new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(new Date())
    : new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" }).format(parsed);
}

const blank = (): QuoteDraft => {
  const quoteDate = today();
  return {
    clientName: "",
    quoteDate,
    services: [{ id: crypto.randomUUID(), amount: 0, description: "" }],
    installments: 1,
    installmentAmount: 0,
    paymentPlan: formatMonthYear(quoteDate),
    paymentMethods: "",
    notes: "",
  };
};

const money = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value || 0);
const roundMoney = (value: number) => Math.round(value * 100) / 100;

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character] ?? character);
}

function sanitizeDescription(value: string) {
  if (typeof document === "undefined") return value;
  const container = document.createElement("div");
  container.innerHTML = value;
  const allowedTags = new Set(["B", "STRONG", "OL", "LI", "BR", "DIV", "P"]);
  for (const element of [...container.querySelectorAll("*")].reverse()) {
    if (!allowedTags.has(element.tagName)) {
      element.replaceWith(...Array.from(element.childNodes));
      continue;
    }
    for (const attribute of [...element.attributes]) element.removeAttribute(attribute.name);
  }
  return container.innerHTML;
}

function editorHtml(value: string) {
  if (!value) return "";
  if (typeof document === "undefined") return escapeHtml(value).replace(/\n/g, "<br>");
  const markup = /<\/?(?:b|strong|ol|li|br|div|p)(?:\s|>)/i.test(value);
  return markup ? sanitizeDescription(value) : escapeHtml(value).replace(/\n/g, "<br>");
}

function normalizeDraft(draft: QuoteDraft): QuoteDraft {
  const quoteDate = draft.quoteDate || today();
  return {
    ...blank(),
    ...draft,
    quoteDate,
    paymentPlan: draft.paymentPlan || formatMonthYear(quoteDate),
    services: draft.services?.length ? draft.services : [{ id: crypto.randomUUID(), amount: 0, description: "" }],
  };
}

export function QuoteShell() {
  const [draft, setDraft] = useState<QuoteDraft>(blank);
  const descriptionDrafts = useRef<Record<string, string>>({});
  const paymentMethodsDraft = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void getQuoteDraft()
      .then((result) => { if (active) setDraft(normalizeDraft(result.draft)); })
      .catch((error) => active && setMessage(error instanceof Error ? error.message : "Could not load quote."))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  const total = useMemo(() => draft.services.reduce((sum, item) => sum + (Number(item.amount) || 0), 0), [draft.services]);
  const suggestedInstallment = draft.installments > 0 ? roundMoney(total / draft.installments) : total;

  function update(patch: Partial<QuoteDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  function updateService(id: string, patch: Partial<QuoteService>) {
    setDraft((current) => {
      const services = current.services.map((item) => item.id === id ? { ...item, ...patch } : item);
      const nextTotal = services.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
      return { ...current, services, installmentAmount: roundMoney(nextTotal / Math.max(1, current.installments)) };
    });
  }

  function addService() {
    update({ services: [...draft.services, { id: crypto.randomUUID(), amount: 0, description: "" }] });
  }

  function removeService(id: string) {
    setDraft((current) => {
      const services = current.services.filter((item) => item.id !== id);
      const nextTotal = services.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
      return { ...current, services, installmentAmount: roundMoney(nextTotal / Math.max(1, current.installments)) };
    });
  }

  function updateInstallments(value: string) {
    const installments = Math.max(1, Number(value) || 1);
    setDraft((current) => {
      const nextTotal = current.services.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
      return { ...current, installments, installmentAmount: roundMoney(nextTotal / installments) };
    });
  }

  function updateQuoteDate(quoteDate: string) {
    setDraft((current) => {
      const previousDefault = formatMonthYear(current.quoteDate);
      return { ...current, quoteDate, paymentPlan: !current.paymentPlan || current.paymentPlan === previousDefault ? formatMonthYear(quoteDate) : current.paymentPlan };
    });
  }

  function formatDescription(serviceId: string, command: "bold" | "insertOrderedList") {
    const editor = document.getElementById(`quote-service-${serviceId}`);
    if (!(editor instanceof HTMLElement)) return;
    editor.focus();
    document.execCommand(command);
    descriptionDrafts.current[serviceId] = sanitizeDescription(editor.innerHTML);
  }

  function formatPaymentMethods() {
    const editor = document.getElementById("quote-payment-methods");
    if (!(editor instanceof HTMLElement)) return;
    editor.focus();
    document.execCommand("bold");
    paymentMethodsDraft.current = sanitizeDescription(editor.innerHTML);
  }

  async function save() {
    setSaving(true);
    setMessage("");
    try {
      const result = await saveQuoteDraft({
        ...draft,
        installmentAmount: draft.installmentAmount || suggestedInstallment,
        services: draft.services.map((service) => ({ ...service, description: descriptionDrafts.current[service.id] ?? service.description })),
        paymentMethods: paymentMethodsDraft.current ?? draft.paymentMethods,
      });
      descriptionDrafts.current = {};
      paymentMethodsDraft.current = null;
      setDraft(normalizeDraft(result.draft));
      setMessage("Quote saved for your user.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save quote.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className={styles.page}>
      <nav><Link href="/dashboard" className={styles.back}><ArrowLeft size={16} /> Dashboard</Link></nav>
      <header className={styles.header}>
        <div><p className={styles.eyebrow}>Dashboard tool</p><h1>Quote builder</h1><p>Adapt the latest estimate and print it for your client. Each user has an independent draft.</p></div>
        <div className={styles.actions}>
          <button onClick={() => window.print()} type="button" className={styles.secondary}><Printer size={16} /> Print</button>
          <button onClick={() => void save()} type="button" className={styles.primary} disabled={saving || loading}><Save size={16} /> {saving ? "Saving…" : "Save draft"}</button>
        </div>
      </header>
      {message ? <p className={styles.message}>{message}</p> : null}
      <section className={styles.editor}>
        <div className={styles.fields}>
          <label>Client name<input value={draft.clientName} onChange={(event) => update({ clientName: event.target.value })} /></label>
          <label>Quote date<input type="date" value={draft.quoteDate} onChange={(event) => updateQuoteDate(event.target.value)} /></label>
        </div>
        <div className={styles.paper} id="quote-paper">
          <Image className={styles.logo} src="/brand/logo-wordmark.png" alt="Smart Tax Returns" width={480} height={53} priority />
          <div className={styles.table}>
            <div className={styles.tableHead}><strong>Valor</strong><strong>Serviço</strong></div>
            {draft.services.map((item) => (
              <div className={styles.row} key={item.id}>
                <div className={styles.amountCell}><span>$</span><input type="number" min="0" step="0.01" value={item.amount || ""} onChange={(event) => updateService(item.id, { amount: Number(event.target.value) || 0 })} /></div>
                <div className={styles.descriptionCell}>
                  <div className={styles.descriptionToolbar} aria-label="Description formatting">
                    <button type="button" title="Bold" aria-label="Bold" onMouseDown={(event) => event.preventDefault()} onClick={() => formatDescription(item.id, "bold")}><Bold size={14} /></button>
                    <button type="button" title="Numbered list" aria-label="Numbered list" onMouseDown={(event) => event.preventDefault()} onClick={() => formatDescription(item.id, "insertOrderedList")}><ListOrdered size={15} /></button>
                  </div>
                  <div id={`quote-service-${item.id}`} className={styles.descriptionEditor} contentEditable suppressContentEditableWarning data-placeholder="Describe the service, tax year, fees, and details" dangerouslySetInnerHTML={{ __html: editorHtml(descriptionDrafts.current[item.id] ?? item.description) }} onInput={(event) => { descriptionDrafts.current[item.id] = sanitizeDescription(event.currentTarget.innerHTML); }} />
                </div>
                <button type="button" onClick={() => removeService(item.id)} aria-label="Remove service"><Trash2 size={15} /></button>
              </div>
            ))}
            <div className={styles.total}><strong>{money(total)}</strong><strong>Total</strong></div>
          </div>
          <button type="button" className={styles.add} onClick={addService}><Plus size={15} /> Add service</button>
          <div className={styles.plan}>
            <h3>🗓 Plano de parcelamento</h3>
            <div className={styles.planFields}>
              <label>Installments<input type="number" min="1" value={draft.installments} onChange={(event) => updateInstallments(event.target.value)} /></label>
              <label>Amount per installment<input type="number" min="0" step="0.01" value={draft.installmentAmount || suggestedInstallment} onChange={(event) => update({ installmentAmount: Number(event.target.value) || 0 })} /></label>
              <label>Payment plan<input value={draft.paymentPlan} onChange={(event) => update({ paymentPlan: event.target.value })} placeholder="January through March 2027" /></label>
            </div>
            <p>Payment: <strong>{draft.installments} × {money(draft.installmentAmount || suggestedInstallment)}</strong></p>
            <h3>💳 Formas de pagamento</h3>
            <div className={styles.paymentMethodsBox}>
              <div className={styles.descriptionToolbar} aria-label="Payment methods formatting">
                <button type="button" title="Bold" aria-label="Bold" onMouseDown={(event) => event.preventDefault()} onClick={formatPaymentMethods}><Bold size={14} /></button>
              </div>
              <div id="quote-payment-methods" className={styles.paymentMethodsEditor} contentEditable suppressContentEditableWarning data-placeholder={"Zelle: ...\nCard (6% fee)"} dangerouslySetInnerHTML={{ __html: editorHtml(paymentMethodsDraft.current ?? draft.paymentMethods) }} onInput={(event) => { paymentMethodsDraft.current = sanitizeDescription(event.currentTarget.innerHTML); }} />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
