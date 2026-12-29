"use client";

import { useEffect, useState, type FormEvent } from "react";
import styles from "./profile-shell.module.css";
import intakeStyles from "./dot-intake.module.css";

type Destination = { project: string; lane: string; laneId: string };
type Operation = "task" | "bill";
type ClientMode = "none" | "existing" | "new";
type BillTask = { id: string; title: string; project: string | null; lane: string | null; amountCents: number };
type Preview = {
  status: "ready";
  id: string;
  operation: Operation;
  title: string;
  project: string | null;
  lane: string | null;
  total: string | null;
  createBill: boolean;
  createsLead: boolean;
  dueDate: string | null;
  phoneLast4: string | null;
  installments: Array<{ amount: string; dueDate: string }>;
};
type Ambiguous = {
  status: "ambiguous";
  phoneRequired: "last4" | "full";
  choices: Array<{ phoneLast4: string | null }>;
};
type Receipt = { taskId: string; billId: string | null; installmentCount: number; taskCreated: boolean; leadCreated: boolean };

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

const emptyForm = {
  operation: "task" as Operation,
  clientMode: "none" as ClientMode,
  createBill: false,
  clientName: "", firstName: "", lastName: "", phone: "",
  title: "", laneId: "", taskSearch: "", existingTaskId: "",
  amount: "", count: "", date: "",
};
const usd = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD" });
const dateLabel = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });
const formatDate = (value: string) => dateLabel.format(new Date(value + "T00:00:00Z"));

export function DotIntake() {
  const [destinations, setDestinations] = useState<Destination[] | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [tasks, setTasks] = useState<BillTask[]>([]);
  const [ambiguity, setAmbiguity] = useState<Ambiguous | null>(null);
  const [clientNotFound, setClientNotFound] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const selectedTask = tasks.find((task) => task.id === form.existingTaskId);
  const needsBilling = form.operation === "bill" || form.createBill;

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
    setTasks([]);
    setAmbiguity(null);
    setClientNotFound(false);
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

  function change<Field extends keyof typeof emptyForm>(field: Field, value: typeof emptyForm[Field]) {
    setForm((current) => ({ ...current, [field]: value }));
    if (field === "clientName" || field === "clientMode") {
      setAmbiguity(null);
      setClientNotFound(false);
    }
    setNotice("");
  }

  function findTask() {
    setTasks([]);
    change("existingTaskId", "");
    void run(async () => {
      const result = await dotRequest<{ tasks: BillTask[] }>({ action: "findTask", search: form.taskSearch });
      setTasks(result.tasks);
      if (result.tasks.length === 1) change("existingTaskId", result.tasks[0].id);
      if (!result.tasks.length) setNotice("Nenhuma task encontrada. Confira o título completo ou busque pelo ID.");
    });
  }

  function switchToNewLead() {
    const [firstName = "", ...surname] = form.clientName.trim().split(/\s+/);
    setForm((current) => ({ ...current, clientMode: "new", firstName, lastName: surname.join(" ") }));
    setClientNotFound(false);
  }

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const phoneInput = event.currentTarget.elements.namedItem("phone") as HTMLInputElement | null;
    const phone = form.clientMode === "new" ? form.phone : phoneInput?.value.trim() ?? "";
    if (phoneInput) phoneInput.value = "";
    void run(async () => {
      const plan = needsBilling ? { installmentCount: Number(form.count), firstDueDate: form.date } : {};
      const target = form.operation === "bill" ? { existingTaskId: form.existingTaskId } : {
        title: form.title, laneId: form.laneId, amountCents: Math.round(Number(form.amount) * 100),
        createBill: form.createBill, clientMode: form.clientMode, clientName: form.clientName,
        firstName: form.firstName, lastName: form.lastName, phone,
      };
      const result = await dotRequest<Preview | Ambiguous | { status: "client_not_found" }>({
        action: "prepare", operation: form.operation, ...target, ...plan,
      });
      setClientNotFound(result.status === "client_not_found");
      setAmbiguity(null);
      if (result.status === "ambiguous") {
        setAmbiguity(result);
      } else if (result.status === "ready") {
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
            <p className={styles.cardCopy}>Crie tasks no Task Board ou gere um Bill no Wallet para uma task existente.</p>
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
        {destinations && !preview && (
          <form className={intakeStyles.form} onSubmit={prepare}>
            <fieldset className={intakeStyles.formFields} disabled={busy}>
              <label className={styles.field}><span>O que você quer criar?</span>
                <select value={form.operation} onChange={(e) => change("operation", e.target.value as Operation)}>
                  <option value="task">Criar task</option>
                  <option value="bill">Criar Bill de uma task existente</option>
                </select>
              </label>
              {form.operation === "task" ? (
                <>
                  <div className={intakeStyles.grid}>
                    <label className={styles.field}><span>Título da task</span>
                      <input required maxLength={150} value={form.title} onChange={(e) => change("title", e.target.value)} />
                    </label>
                    <label className={styles.field}><span>Projeto e coluna</span>
                      <select required value={form.laneId} onChange={(e) => change("laneId", e.target.value)}>
                        <option value="">Selecione</option>
                        {destinations.map((item) => <option key={item.laneId} value={item.laneId}>{item.project} / {item.lane}</option>)}
                      </select>
                    </label>
                  </div>
                  {destinations.length === 0 && <p role="status">Crie uma coluna no Task Board para receber novas tasks.</p>}
                  <label className={styles.field}><span>Vínculo com cliente</span>
                    <select value={form.clientMode} onChange={(e) => change("clientMode", e.target.value as ClientMode)}>
                      <option value="none">Sem cliente</option>
                      <option value="existing">Cliente existente</option>
                      <option value="new">Criar novo lead</option>
                    </select>
                  </label>
                  {form.clientMode === "existing" && (
                    <>
                      <label className={styles.field}><span>Nome completo do cliente</span>
                        <input required maxLength={240} autoComplete="off" value={form.clientName} onChange={(e) => change("clientName", e.target.value)} />
                      </label>
                      {clientNotFound && (
                        <section className={intakeStyles.review}>
                          <p role="status">Nenhum cadastro corresponde ao nome informado. Confira o nome completo ou selecione Criar novo lead.</p>
                          <button type="button" className={styles.secondaryButton} onClick={switchToNewLead}>Criar novo lead</button>
                        </section>
                      )}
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
                            <input key={ambiguity.phoneRequired} name="phone" type="password" inputMode="tel" autoComplete="off" maxLength={30} required />
                          </label>
                          <p className={styles.cardCopy}>Se o telefone também for igual, peça ao responsável pelo CRM para identificar o cadastro.</p>
                        </section>
                      )}
                    </>
                  )}
                  {form.clientMode === "new" && (
                    <div className={intakeStyles.grid}>
                      <label className={styles.field}><span>Nome do novo lead</span>
                        <input required maxLength={100} autoComplete="off" value={form.firstName} onChange={(e) => change("firstName", e.target.value)} />
                      </label>
                      <label className={styles.field}><span>Sobrenome do novo lead</span>
                        <input required maxLength={100} autoComplete="off" value={form.lastName} onChange={(e) => change("lastName", e.target.value)} />
                      </label>
                      <label className={styles.field}><span>Telefone do novo lead (opcional)</span>
                        <input type="tel" maxLength={30} autoComplete="off" value={form.phone} onChange={(e) => change("phone", e.target.value)} />
                      </label>
                    </div>
                  )}
                  <label className={intakeStyles.inlineOption}>
                    <input type="checkbox" checked={form.createBill} onChange={(e) => change("createBill", e.target.checked)} />
                    Criar Bill junto com a task
                  </label>
                  <label className={styles.field}><span>{form.createBill ? "Valor do serviço em USD" : "Valor do serviço em USD (opcional)"}</span>
                    <input type="number" required={form.createBill} min="0.01" max="9999999999.99" step="0.01" value={form.amount} onChange={(e) => change("amount", e.target.value)} />
                  </label>
                </>
              ) : (
                <>
                  <div className={intakeStyles.taskSearch}>
                    <label className={styles.field}><span>Título completo ou ID da task</span>
                      <input required maxLength={255} value={form.taskSearch} onChange={(e) => {
                        change("taskSearch", e.target.value);
                        setTasks([]);
                        change("existingTaskId", "");
                      }} />
                    </label>
                    <button type="button" className={styles.secondaryButton} disabled={!form.taskSearch.trim()} onClick={findTask}>Buscar task</button>
                  </div>
                  {tasks.length > 0 && (
                    <label className={styles.field}><span>Task para vincular ao Bill</span>
                      <select required value={form.existingTaskId} onChange={(e) => change("existingTaskId", e.target.value)}>
                        <option value="">Selecione</option>
                        {tasks.map((task) => (
                          <option key={task.id} value={task.id}>
                            {[task.title, task.project, task.lane, ...(tasks.length > 1 ? [task.id] : [])].filter(Boolean).join(" / ")}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {selectedTask && (
                    <p role="status" className={styles.cardCopy}>{selectedTask.amountCents > 0
                      ? `Valor do serviço no Wallet de ${usd.format(selectedTask.amountCents / 100)}.`
                      : "Esta task precisa de um valor de serviço no Wallet para gerar o Bill."}</p>
                  )}
                </>
              )}
              {needsBilling && (
                <div className={intakeStyles.grid}>
                  <label className={styles.field}><span>Número de parcelas (opcional)</span>
                    <input type="number" min="1" max="120" step="1" value={form.count} onChange={(e) => change("count", e.target.value)} />
                  </label>
                  <label className={styles.field}><span>{form.count ? "Primeiro vencimento mensal" : "Vencimento do Bill (opcional)"}</span>
                    <input type="date" required={Boolean(form.count)} min="2000-01-01" max="2099-12-31" value={form.date} onChange={(e) => change("date", e.target.value)} />
                  </label>
                </div>
              )}
              <button className={styles.primaryButton} disabled={form.operation === "bill" ? !selectedTask?.amountCents : destinations.length === 0}>
                {busy ? "Verificando…" : "Revisar cadastro"}
              </button>
            </fieldset>
          </form>
        )}
        {preview && !receipt && (
          <section className={intakeStyles.review} aria-label="Revisão do cadastro">
            <h2>Confirme antes de criar</h2>
            <dl className={intakeStyles.summary}>
              {preview.operation === "task" && (
                <div>
                  <dt>{preview.createsLead ? "Novo lead" : "Cliente"}</dt>
                  <dd>
                    {preview.createsLead ? `${form.firstName} ${form.lastName}` : form.clientMode === "existing" ? form.clientName : "Sem cliente"}
                    {preview.phoneLast4 && ` · telefone final ${preview.phoneLast4}`}
                  </dd>
                </div>
              )}
              <div><dt>Task</dt><dd>{preview.title}</dd></div>
              {(preview.project || preview.lane) && <div><dt>Projeto e coluna</dt><dd>{[preview.project, preview.lane].filter(Boolean).join(" / ")}</dd></div>}
              {preview.total && <div><dt>{preview.createBill ? "Total do Bill" : "Valor do serviço"}</dt><dd>{usd.format(Number(preview.total))}</dd></div>}
              {preview.dueDate && !preview.installments.length && <div><dt>Vencimento</dt><dd>{formatDate(preview.dueDate)}</dd></div>}
            </dl>
            {preview.installments.length > 0 && (
              <ol className={intakeStyles.installments}>
                {preview.installments.map((item) => (
                  <li key={item.dueDate}>{usd.format(Number(item.amount))} em {formatDate(item.dueDate)}</li>
                ))}
              </ol>
            )}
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
            <h2>{receipt.taskCreated ? (receipt.billId ? "Task e Bill criados" : "Task criada") : "Bill criado"}</h2>
            {receipt.leadCreated && <p role="status">Novo lead cadastrado e vinculado à task.</p>}
            {receipt.installmentCount > 0 && (
              <p role="status">{receipt.installmentCount} {receipt.installmentCount === 1 ? "parcela pendente" : "parcelas pendentes"} no Wallet.</p>
            )}
            <dl className={intakeStyles.summary}>
              <div><dt>ID da task</dt><dd>{receipt.taskId}</dd></div>
              {receipt.billId && <div><dt>ID do Bill</dt><dd>{receipt.billId}</dd></div>}
            </dl>
            <button className={styles.primaryButton} onClick={reset}>Novo cadastro</button>
          </section>
        )}
        {notice && <p className={styles.errorNotice} role="alert">{notice}</p>}
      </section>
    </main>
  );
}
