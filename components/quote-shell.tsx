"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Bold, ListOrdered, Plus, Printer, Save, Trash2 } from "lucide-react";
import { createQuoteTemplate, getQuoteDraft, listQuoteTemplates, type QuoteDraft, type QuoteService, type QuoteTemplate } from "../lib/crm-api";
import styles from "./quote-shell.module.css";

function today() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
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
  const container = document.createElement("template");
  container.innerHTML = value;
  const allowedTags = new Set(["B", "STRONG", "OL", "LI", "BR", "DIV", "P"]);
  for (const element of [...container.content.querySelectorAll("*")].reverse()) {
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
  const paymentMethodsDraft = useRef<string | undefined>(undefined);
  const hasEdits = useRef(false);
  const [editorVersion, setEditorVersion] = useState(0);
  const [loadingDraft, setLoadingDraft] = useState(true);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [templates, setTemplates] = useState<QuoteTemplate[]>([]);
  const [templateLoadError, setTemplateLoadError] = useState("");
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [templateName, setTemplateName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    void getQuoteDraft()
      .then((result) => { if (active) setDraft(normalizeDraft(result.draft)); })
      .catch((error) => active && setMessage(error instanceof Error ? error.message : "Could not load quote."))
      .finally(() => active && setLoadingDraft(false));
    void listQuoteTemplates()
      .then((result) => { if (active) setTemplates(result.templates); })
      .catch((error) => active && setTemplateLoadError(error instanceof Error ? error.message : "Could not load quote templates."))
      .finally(() => active && setLoadingTemplates(false));
    return () => { active = false; };
  }, []);

  const total = useMemo(() => draft.services.reduce((sum, item) => sum + (Number(item.amount) || 0), 0), [draft.services]);
  const suggestedInstallment = draft.installments > 0 ? roundMoney(total / draft.installments) : total;

  function update(patch: Partial<QuoteDraft>) {
    hasEdits.current = true;
    setDraft((current) => ({ ...current, ...patch }));
  }

  function updateService(id: string, patch: Partial<QuoteService>) {
    hasEdits.current = true;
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
    hasEdits.current = true;
    delete descriptionDrafts.current[id];
    setDraft((current) => {
      const services = current.services.filter((item) => item.id !== id);
      const nextTotal = services.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
      return { ...current, services, installmentAmount: roundMoney(nextTotal / Math.max(1, current.installments)) };
    });
  }

  function updateInstallments(value: string) {
    hasEdits.current = true;
    const installments = Math.max(1, Math.trunc(Number(value)) || 1);
    setDraft((current) => {
      const nextTotal = current.services.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
      return { ...current, installments, installmentAmount: roundMoney(nextTotal / installments) };
    });
  }

  function updateQuoteDate(quoteDate: string) {
    hasEdits.current = true;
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
    hasEdits.current = true;
  }

  function formatPaymentMethods() {
    const editor = document.getElementById("quote-payment-methods");
    if (!(editor instanceof HTMLElement)) return;
    editor.focus();
    document.execCommand("bold");
    paymentMethodsDraft.current = sanitizeDescription(editor.innerHTML);
    hasEdits.current = true;
  }

  function startQuote(template?: QuoteTemplate) {
    if (hasEdits.current && !window.confirm("Replace the quote you are editing? Unsaved changes will be lost.")) return;

    const next = blank();
    descriptionDrafts.current = {};
    paymentMethodsDraft.current = undefined;
    if (template) {
      const content = template.content;
      next.services = content.services.map(({ amount, description }) => {
        const id = crypto.randomUUID();
        descriptionDrafts.current[id] = sanitizeDescription(description);
        return { id, amount, description };
      });
      next.installments = content.installments;
      next.installmentAmount = content.installmentAmount;
      next.paymentPlan = content.paymentPlan || next.paymentPlan;
      paymentMethodsDraft.current = sanitizeDescription(content.paymentMethods);
    }
    hasEdits.current = false;
    setDraft(next);
    setEditorVersion((version) => version + 1);
    setSelectedTemplateId(template?.id ?? "");
    setTemplateName(null);
    setMessage(template ? `Template “${template.name}” applied.` : "");
  }

  async function saveTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = templateName?.trim();
    if (!name || saving) return;

    setSaving(true);
    setMessage("");
    try {
      const { template } = await createQuoteTemplate(name, {
        installments: draft.installments,
        installmentAmount: draft.installmentAmount || suggestedInstallment,
        paymentPlan: draft.paymentPlan === formatMonthYear(draft.quoteDate) ? "" : draft.paymentPlan,
        paymentMethods: paymentMethodsDraft.current ?? editorHtml(draft.paymentMethods),
        services: draft.services.map(({ id, amount, description }) => ({
          amount,
          description: descriptionDrafts.current[id] ?? editorHtml(description),
        })),
      });
      setTemplates((current) => [...current, template].sort((a, b) => a.name.localeCompare(b.name)));
      setSelectedTemplateId(template.id);
      setTemplateName(null);
      setMessage(`Template “${template.name}” saved.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save quote template.");
    } finally {
      setSaving(false);
    }
  }

  const selectedTemplate = templates.find((template) => template.id === selectedTemplateId);

  return (
    <main className={styles.page}>
      <nav><Link href="/dashboard" className={styles.back}><ArrowLeft size={16} /> Dashboard</Link></nav>
      <header className={styles.header}>
        <div><h1>Quote builder</h1><p>Create a quote, then print it or save it as a reusable template.</p></div>
        <div className={styles.actions}>
          <button onClick={() => startQuote()} type="button" className={styles.secondary} disabled={loadingDraft || saving}><Plus size={16} /> New quote</button>
          <button onClick={() => window.print()} type="button" className={styles.secondary} disabled={loadingDraft}><Printer size={16} /> Print</button>
          <button onClick={() => setTemplateName((current) => current === null ? "" : null)} type="button" className={styles.primary} disabled={loadingDraft || loadingTemplates || saving} aria-expanded={templateName !== null} aria-controls="quote-template-form"><Save size={16} /> Save as template</button>
        </div>
      </header>
      <section className={styles.templatePanel} aria-label="Quote templates">
        <div className={styles.templateRow}>
          <label>My templates
            <select value={selectedTemplateId} onChange={(event) => setSelectedTemplateId(event.target.value)} disabled={loadingTemplates || !templates.length || saving}>
              <option value="">{loadingTemplates ? "Loading templates…" : templates.length ? "Choose a template" : templateLoadError ? "Templates unavailable" : "No saved templates yet"}</option>
              {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
            </select>
          </label>
          <button type="button" className={styles.secondary} disabled={!selectedTemplate || loadingDraft || saving} onClick={() => startQuote(selectedTemplate)}>Use template</button>
        </div>
        {templateLoadError ? <p className={styles.message} role="alert">{templateLoadError}</p> : null}
        <form id="quote-template-form" className={styles.templateRow} onSubmit={saveTemplate} hidden={templateName === null}>
          {templateName !== null ? (
            <>
              <label>Template name<input value={templateName} onChange={(event) => setTemplateName(event.target.value)} maxLength={100} required autoFocus disabled={saving} /></label>
              <button type="submit" className={styles.primary} disabled={saving || !templateName.trim()}>{saving ? "Saving…" : "Save template"}</button>
              <button type="button" className={styles.secondary} disabled={saving} onClick={() => setTemplateName(null)}>Cancel</button>
            </>
          ) : null}
        </form>
        {message ? <p className={styles.message} role="status">{message}</p> : null}
      </section>
      {loadingDraft ? <p className={styles.loading} role="status">Loading quote…</p> : <section className={styles.editor}>
        <div className={styles.fields}>
          <label>Client name<input value={draft.clientName} onChange={(event) => update({ clientName: event.target.value })} /></label>
          <label>Quote date<input type="date" value={draft.quoteDate} onChange={(event) => updateQuoteDate(event.target.value)} /></label>
        </div>
        <div className={styles.paper} id="quote-paper" key={editorVersion}>
          <Image className={styles.logo} src="/brand/logo-wordmark.png" alt="Smart Tax Returns" width={480} height={53} priority />
          <div className={styles.table}>
            <div className={styles.tableHead}><strong>Valor</strong><strong>Serviço</strong></div>
            {draft.services.map((item) => (
              <div className={styles.row} key={item.id}>
                <div className={styles.amountCell}><span>$</span><input aria-label="Service amount" type="number" min="0" step="0.01" value={item.amount || ""} onChange={(event) => updateService(item.id, { amount: Number(event.target.value) || 0 })} /></div>
                <div className={styles.descriptionCell}>
                  <div className={styles.descriptionToolbar} aria-label="Description formatting">
                    <button type="button" title="Bold" aria-label="Bold" onMouseDown={(event) => event.preventDefault()} onClick={() => formatDescription(item.id, "bold")}><Bold size={14} /></button>
                    <button type="button" title="Numbered list" aria-label="Numbered list" onMouseDown={(event) => event.preventDefault()} onClick={() => formatDescription(item.id, "insertOrderedList")}><ListOrdered size={15} /></button>
                  </div>
                  <div id={`quote-service-${item.id}`} className={styles.descriptionEditor} role="textbox" aria-label="Service description" aria-multiline="true" contentEditable suppressContentEditableWarning data-placeholder="Describe the service, tax year, fees, and details" dangerouslySetInnerHTML={{ __html: descriptionDrafts.current[item.id] ?? editorHtml(item.description) }} onInput={(event) => { hasEdits.current = true; descriptionDrafts.current[item.id] = sanitizeDescription(event.currentTarget.innerHTML); }} />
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
              <div id="quote-payment-methods" className={styles.paymentMethodsEditor} role="textbox" aria-label="Payment methods" aria-multiline="true" contentEditable suppressContentEditableWarning data-placeholder={"Zelle: ...\nCard (6% fee)"} dangerouslySetInnerHTML={{ __html: paymentMethodsDraft.current ?? editorHtml(draft.paymentMethods) }} onInput={(event) => { hasEdits.current = true; paymentMethodsDraft.current = sanitizeDescription(event.currentTarget.innerHTML); }} />
            </div>
          </div>
        </div>
      </section>}
    </main>
  );
}
