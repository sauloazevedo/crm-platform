"use client";

import { useEffect, useState, type FormEvent } from "react";
import styles from "./profile-shell.module.css";
import intakeStyles from "./dot-intake.module.css";

type Destination = { project: string; lane: string; laneId: string };
type Preview = {
  status: "ready";
  id: string;
  title: string;
  project: string;
  lane: string;
  total: string;
  installments: Array<{ amount: string; dueDate: string }>;
};
type Ambiguous = {
  status: "ambiguous";
  phoneRequired: "last4" | "full";
  choices: Array<{ phoneLast4: string | null }>;
};
type Receipt = { taskId: string; billId: string; installmentCount: number };

class IntakeError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function dotRequest<T>(data: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api/dot", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal,
  });
  const result = await response.json();
  if (!response.ok) throw new IntakeError(result.message ?? "Não foi possível concluir o pedido.", response.status);
  return result;
}

const emptyForm = { clientName: "", title: "", laneId: "", amount: "", count: "", date: "" };
const usd = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD" });
const dateLabel = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

export function DotIntake() {
  const [destinations, setDestinations] = useState<Destination[] | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [ambiguity, setAmbiguity] = useState<Ambiguous | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    void dotRequest<{ destinations: Destination[] }>({ action: "destinations" }, controller.signal)
      .then((result) => setDestinations(result.destinations))
      .catch((error) => {
        if (!controller.signal.aborted && !(error instanceof IntakeError && error.status === 401)) {
          setNotice(error instanceof Error ? error.message : "Não foi possível verificar o acesso.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  function reset() {
    setForm(emptyForm);
    setAmbiguity(null);
    setPreview(null);
    setReceipt(null);
    setNotice("");
  }

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try {
      await task();
    } catch (error) {
      if (error instanceof IntakeError && error.status === 401) {
        setDestinations(null);
        reset();
      }
      setNotice(error instanceof Error ? error.message : "Não foi possível concluir o pedido.");
    } finally {
      setBusy(false);
    }
  }

  function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const login = event.currentTarget;
    const credential = String(new FormData(login).get("credential") ?? "").trim();
    login.reset();
    void run(async () => {
      const result = await dotRequest<{ destinations: Destination[] }>({ action: "connect", credential });
      setDestinations(result.destinations);
    });
  }

  function change(field: keyof typeof emptyForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    setAmbiguity(null);
  }

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const phoneInput = event.currentTarget.elements.namedItem("phone") as HTMLInputElement | null;
    const phone = phoneInput?.value.trim() ?? "";
    if (phoneInput) phoneInput.value = "";
    void run(async () => {
      const result = await dotRequest<Preview | Ambiguous>({
        action: "prepare", clientName: form.clientName, title: form.title, laneId: form.laneId,
        amountCents: Math.round(Number(form.amount) * 100), installmentCount: Number(form.count),
        firstDueDate: form.date, phone,
      });
      if (result.status === "ambiguous") {
        setAmbiguity(result);
      } else {
        setAmbiguity(null);
        setPreview(result);
      }
    });
  }

  return (
    <main className={intakeStyles.page} lang="pt-BR">
      <section className={styles.card}>
        <header className={intakeStyles.header}>
          <div>
            <h1>Cadastro pelo Dot</h1>
            <p className={styles.cardCopy}>Crie um card no Task Board com um Bill e parcelas pendentes no Wallet.</p>
          </div>
          {destinations && (
            <button className={styles.secondaryButton} type="button" disabled={busy} onClick={() => void run(async () => {
              await dotRequest({ action: "disconnect" });
              setDestinations(null);
              reset();
            })}>Desconectar</button>
          )}
        </header>
        {loading && <p role="status">Verificando acesso…</p>}
        {!loading && !destinations && (
          <form className={intakeStyles.form} onSubmit={connect}>
            <label className={styles.field}>
              <span>Credencial da conta do Dot</span>
              <input type="password" name="credential" autoComplete="off" required />
            </label>
            <button className={styles.primaryButton} disabled={busy}>Conectar</button>
          </form>
        )}
        {destinations && destinations.length === 0 && (
          <p role="status">Peça ao responsável pelo workspace para criar uma coluna no Task Board.</p>
        )}
        {destinations && destinations.length > 0 && !preview && (
          <form className={intakeStyles.form} onSubmit={prepare}>
            <fieldset className={intakeStyles.formFields} disabled={busy}>
              <div className={intakeStyles.grid}>
                <label className={styles.field}><span>Nome e sobrenome do cliente</span>
                  <input required maxLength={240} autoComplete="off" value={form.clientName} onChange={(e) => change("clientName", e.target.value)} />
                </label>
                <label className={styles.field}><span>Título da task</span>
                  <input required maxLength={150} value={form.title} onChange={(e) => change("title", e.target.value)} />
                </label>
                <label className={styles.field}><span>Projeto e coluna</span>
                  <select required value={form.laneId} onChange={(e) => change("laneId", e.target.value)}>
                    <option value="">Selecione</option>
                    {destinations.map((item) => <option key={item.laneId} value={item.laneId}>{item.project} / {item.lane}</option>)}
                  </select>
                </label>
                <label className={styles.field}><span>Valor total em USD</span>
                  <input type="number" required min="0.01" max="9999999999.99" step="0.01" value={form.amount} onChange={(e) => change("amount", e.target.value)} />
                </label>
                <label className={styles.field}><span>Número de parcelas</span>
                  <input type="number" required min="1" max="120" step="1" value={form.count} onChange={(e) => change("count", e.target.value)} />
                </label>
                <label className={styles.field}><span>Primeiro vencimento mensal</span>
                  <input type="date" required min="2000-01-01" max="2099-12-31" value={form.date} onChange={(e) => change("date", e.target.value)} />
                </label>
              </div>
              {ambiguity && (
                <section className={intakeStyles.review} aria-label="Seleção de cliente">
                  <h2>Há clientes com o mesmo nome</h2>
                  {ambiguity.choices.length > 0 && (
                    <ul>
                      {ambiguity.choices.map((item, index) => (
                        <li key={index}>{item.phoneLast4 ? `Telefone com final ${item.phoneLast4}` : "Sem final de telefone disponível"}</li>
                      ))}
                    </ul>
                  )}
                  <label className={styles.field}>
                    <span>{ambiguity.phoneRequired === "full" ? "Informe o telefone completo" : "Informe o final do telefone escolhido"}</span>
                    <input key={ambiguity.phoneRequired} name="phone" type="password" inputMode="tel" autoComplete="off" maxLength={32} required />
                  </label>
                  <p className={styles.cardCopy}>Se o telefone também for igual, peça ao responsável pelo CRM para identificar o cadastro.</p>
                </section>
              )}
              <button className={styles.primaryButton}>{busy ? "Verificando…" : "Revisar cadastro"}</button>
            </fieldset>
          </form>
        )}
        {preview && !receipt && (
          <section className={intakeStyles.review} aria-label="Revisão do cadastro">
            <h2>Confirme antes de criar</h2>
            <dl className={intakeStyles.summary}>
              <div><dt>Cliente informado</dt><dd>{form.clientName}</dd></div>
              <div><dt>Task</dt><dd>{preview.title}</dd></div>
              <div><dt>Projeto e coluna</dt><dd>{preview.project} / {preview.lane}</dd></div>
              <div><dt>Total</dt><dd>{usd.format(Number(preview.total))}</dd></div>
            </dl>
            <ol className={intakeStyles.installments}>
              {preview.installments.map((item) => (
                <li key={item.dueDate}>{usd.format(Number(item.amount))} em {dateLabel.format(new Date(item.dueDate + "T00:00:00Z"))}</li>
              ))}
            </ol>
            <div className={styles.buttonRow}>
              <button className={styles.primaryButton} disabled={busy} onClick={() => void run(async () => {
                setReceipt(await dotRequest<Receipt>({ action: "create", id: preview.id }));
              })}>{busy ? "Criando…" : "Confirmar e criar"}</button>
              <button className={styles.secondaryButton} disabled={busy} onClick={() => { setPreview(null); setNotice(""); }}>Editar pedido</button>
            </div>
          </section>
        )}
        {receipt && (
          <section className={intakeStyles.review} aria-label="Cadastro concluído">
            <h2>Task e Bill criados</h2>
            <p role="status">{receipt.installmentCount} {receipt.installmentCount === 1 ? "parcela pendente" : "parcelas pendentes"} no Wallet.</p>
            <dl className={intakeStyles.summary}>
              <div><dt>ID da task</dt><dd>{receipt.taskId}</dd></div>
              <div><dt>ID do Bill</dt><dd>{receipt.billId}</dd></div>
            </dl>
            <button className={styles.primaryButton} onClick={reset}>Novo cadastro</button>
          </section>
        )}
        {notice && <p className={styles.errorNotice} role="alert">{notice}</p>}
      </section>
    </main>
  );
}
