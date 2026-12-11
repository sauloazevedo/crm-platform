"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  createWalletBill,
  createWalletBillInstallment,
  deleteWalletBill,
  deleteWalletBillInstallment,
  getTaskBoard,
  getWalletBills,
  updateWalletBill,
  updateWalletBillInstallment,
  type WalletBill,
  type WalletBillCatalogTask,
  type WalletBillInstallment,
} from "../lib/crm-api";
import styles from "./dashboard-shell.module.css";

const billStatuses = ["draft", "pending", "partial", "paid", "overdue", "cancelled"] as const;

function money(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value || 0);
}

function taskRevenue(task: WalletBillCatalogTask) {
  return (task.walletItems ?? []).reduce((sum, item) => sum + Number(item.revenue || 0), 0);
}

function taskCost(task: WalletBillCatalogTask) {
  return (task.walletItems ?? []).reduce((sum, item) => sum + Number(item.cost || 0), 0);
}

function billPaidAmount(bill: WalletBill) {
  return bill.installments
    .filter((item) => item.status === "paid")
    .reduce((sum, item) => sum + Number(item.amount || 0), 0);
}

function installmentPayload(installment: WalletBillInstallment) {
  return {
    amount: installment.amount,
    dueDate: installment.dueDate ?? "",
    status: installment.status,
    paidAt: installment.paidAt ?? null,
    paymentMethod: installment.paymentMethod ?? "",
    notes: installment.notes ?? "",
  };
}

export function WalletShell() {
  const [bills, setBills] = useState<WalletBill[]>([]);
  const [catalog, setCatalog] = useState<{ leads: Array<{ id: string; name: string }>; tasks: WalletBillCatalogTask[] }>({ leads: [], tasks: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [taskQuery, setTaskQuery] = useState("");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);

  async function loadBills() {
    try {
      setIsLoading(true);
      const response = await getWalletBills();
      setBills(response.bills);
      if (response.catalog.tasks.length > 0) {
        setCatalog(response.catalog);
      } else {
        const defaultBoard = await getTaskBoard();
        const boards = await Promise.all(defaultBoard.projects.map((project) => getTaskBoard(project.id)));
        const tasks = boards.flatMap((board) => board.lanes.flatMap((lane) => lane.tasks)).map((task) => ({
          id: task.id,
          title: task.title,
          leadId: task.leadId,
          leadName: task.leadName,
          walletItems: task.walletItems,
        }));
        setCatalog({ leads: [], tasks });
      }
    } catch (error) {
      try {
        const defaultBoard = await getTaskBoard();
        const boards = await Promise.all(defaultBoard.projects.map((project) => getTaskBoard(project.id)));
        const tasks = boards.flatMap((board) => board.lanes.flatMap((lane) => lane.tasks)).map((task) => ({
          id: task.id,
          title: task.title,
          leadId: task.leadId,
          leadName: task.leadName,
          walletItems: task.walletItems,
        }));
        setCatalog({ leads: [], tasks });
        setMessage("Wallet billing is not available in this environment yet, but the task catalog is ready.");
      } catch {
        setMessage("Wallet API unavailable in this environment. Deploy the backend wallet-bills route before creating a Bill.");
      }
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    void loadBills();
  }, []);

  const suggestedAmount = useMemo(
    () => selectedTaskIds.reduce((sum, id) => sum + taskRevenue(catalog.tasks.find((task) => task.id === id) ?? { id, title: "" }), 0),
    [catalog.tasks, selectedTaskIds]
  );
  const selectedTasks = catalog.tasks.filter((task) => selectedTaskIds.includes(task.id));
  const visibleTasks = catalog.tasks.filter((task) =>
    `${task.title} ${task.leadName ?? ""}`.toLocaleLowerCase().includes(taskQuery.trim().toLocaleLowerCase())
  );
  const selectedCost = selectedTasks.reduce((sum, task) => sum + taskCost(task), 0);
  const selectedRevenue = selectedTasks.reduce((sum, task) => sum + taskRevenue(task), 0);

  function toggleId(value: string, values: string[], setter: (next: string[]) => void) {
    setter(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  }

  function selectTask(taskId: string) {
    setSelectedTaskIds((current) => current.includes(taskId) ? current : [...current, taskId]);
    setTaskQuery("");
  }

  async function handleCreateBill() {
    if (!title.trim()) return;
    try {
      setMessage(null);
      const response = await createWalletBill({
        title: title.trim(),
        amount: Number(amount || suggestedAmount || 0),
        status: "draft",
        taskIds: selectedTaskIds,
      });
      setBills((current) => [response.bill, ...current]);
      setTitle("");
      setAmount("");
      setTaskQuery("");
      setSelectedTaskIds([]);
      setIsCreating(false);
    } catch (error) {
      setMessage(error instanceof Error && error.message !== "Failed to fetch" ? error.message : "Wallet API unavailable in this environment. Deploy the backend wallet-bills route before creating a Bill.");
    }
  }

  async function handleDeleteBill(bill: WalletBill) {
    if (!window.confirm(`Delete Bill “${bill.title}”?`)) return;
    try {
      await deleteWalletBill(bill.id);
      setBills((current) => current.filter((item) => item.id !== bill.id));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not delete this Bill.");
    }
  }

  async function handleStatusChange(bill: WalletBill, status: WalletBill["status"]) {
    try {
      const response = await updateWalletBill(bill.id, {
        title: bill.title,
        amount: bill.amount,
        status,
        dueDate: bill.dueDate ?? "",
        notes: bill.notes ?? "",
        taskIds: bill.taskIds,
      });
      setBills((current) => current.map((item) => (item.id === bill.id ? response.bill : item)));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not update this Bill.");
    }
  }

  async function addInstallment(bill: WalletBill) {
    const remaining = Math.max(0, bill.amount - bill.installments.reduce((sum, item) => sum + item.amount, 0));
    try {
      const response = await createWalletBillInstallment(bill.id, {
        amount: remaining,
        dueDate: bill.dueDate ?? "",
        status: "pending",
        paidAt: null,
        paymentMethod: "",
        notes: "",
      });
      setBills((current) => current.map((item) => item.id === bill.id ? { ...item, installments: [...item.installments, response.installment] } : item));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not add this installment.");
    }
  }

  async function toggleInstallment(bill: WalletBill, installment: WalletBillInstallment) {
    const nextStatus = installment.status === "paid" ? "pending" : "paid";
    try {
      const response = await updateWalletBillInstallment(bill.id, installment.id, {
        ...installmentPayload(installment),
        status: nextStatus,
        paidAt: nextStatus === "paid" ? new Date().toISOString() : null,
      });
      setBills((current) => current.map((item) => item.id === bill.id ? { ...item, installments: item.installments.map((row) => row.id === installment.id ? response.installment : row) } : item));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not update this installment.");
    }
  }

  async function removeInstallment(bill: WalletBill, installment: WalletBillInstallment) {
    if (!window.confirm("Delete this installment?")) return;
    try {
      await deleteWalletBillInstallment(bill.id, installment.id);
      setBills((current) => current.map((item) => item.id === bill.id ? { ...item, installments: item.installments.filter((row) => row.id !== installment.id) } : item));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not delete this installment.");
    }
  }

  return (
    <section className={styles.walletDashboard}>
      <div className={styles.walletDashboardHeader}>
        <div>
          <p className={styles.headerEyebrow}>Collections</p>
          <h2>Wallet</h2>
          <p className={styles.walletDashboardHint}>Create one Bill from existing tasks and monitor the services, leads, and payments together.</p>
        </div>
        <button type="button" className={styles.walletCreateButton} onClick={() => setIsCreating(true)}>
          <Plus size={16} /> New Bill
        </button>
      </div>

      {message ? <p className={styles.walletMessage}>{message}</p> : null}

      {isCreating ? (
        <div
          className={styles.walletModalOverlay}
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setIsCreating(false);
          }}
        >
          <div className={styles.walletComposer} role="dialog" aria-modal="true" aria-labelledby="wallet-bill-title">
            <div className={styles.walletComposerHeader}>
              <div>
                <strong id="wallet-bill-title">New Bill</strong>
                <span>Select the existing tasks that belong to this Bill.</span>
              </div>
              <button type="button" className={styles.walletTextButton} onClick={() => setIsCreating(false)}>Cancel</button>
            </div>
            {message ? <p className={styles.walletModalError}>{message}</p> : null}
            <div className={styles.walletFormGrid}>
              <label><span>Bill title</span><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Family tax services" autoFocus /></label>
            </div>
            <div className={styles.walletSelectionGrid}>
              <div>
                <strong>Tasks / services</strong>
                <div className={styles.walletTaskSearchBox}>
                  <input
                    className={styles.walletTaskSearch}
                    value={taskQuery}
                    onChange={(event) => setTaskQuery(event.target.value)}
                    placeholder="Search by task or lead"
                  />
                  {taskQuery.trim().length >= 2 ? (
                    <div className={styles.walletTaskSearchResults}>
                      {visibleTasks.length > 0 ? visibleTasks.slice(0, 8).map((task) => (
                        <button key={task.id} type="button" onClick={() => selectTask(task.id)}>
                          <strong>{task.title}</strong>
                          <span>{task.leadName || "No lead"} · {money(taskRevenue(task))}</span>
                        </button>
                      )) : <span className={styles.walletNoTaskResult}>No matching tasks.</span>}
                    </div>
                  ) : null}
                </div>
                {selectedTasks.length > 0 ? <div className={styles.walletSelectedTasks}>{selectedTasks.map((task) => <button key={task.id} type="button" onClick={() => toggleId(task.id, selectedTaskIds, setSelectedTaskIds)}>{task.title} ×</button>)}</div> : null}
              </div>
            </div>
            <div className={styles.walletSelectionTotals}><span>Selected services: <strong>{selectedTasks.length}</strong></span><span>Total cost: <strong>{money(selectedCost)}</strong></span><span>Total charged: <strong>{money(selectedRevenue || suggestedAmount)}</strong></span></div>
            <label className={styles.walletAmountOverride}><span>Bill amount (defaults to total charged)</span><input type="number" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={String(selectedRevenue || suggestedAmount || 0)} /></label>
            <button type="button" className={styles.walletCreateButton} onClick={handleCreateBill} disabled={!title.trim() || selectedTaskIds.length === 0}>Create Bill</button>
          </div>
        </div>
      ) : null}

      {isLoading ? <p className={styles.walletEmpty}>Loading Wallet…</p> : null}
      {!isLoading && bills.length === 0 ? <p className={styles.walletEmpty}>No Bills yet. Create one from your existing task services.</p> : null}

      <div className={styles.walletBillGrid}>
        {bills.map((bill) => {
          const paid = billPaidAmount(bill);
          const serviceTotal = bill.tasks.reduce((sum, task) => sum + taskRevenue(task), 0);
          return (
            <article key={bill.id} className={styles.walletBillCard}>
              <div className={styles.walletBillHeader}>
                <div><h3>{bill.title}</h3><p>Leads: {bill.leads.map((lead) => lead.name).join(", ") || "No lead linked"}</p></div>
                <button type="button" className={styles.walletDeleteButton} onClick={() => handleDeleteBill(bill)} aria-label="Delete Bill"><Trash2 size={15} /></button>
              </div>
              <div className={styles.walletBillStats}><div><span>Charged</span><strong>{money(bill.amount)}</strong></div><div><span>Paid</span><strong>{money(paid)}</strong></div><div><span>Services</span><strong>{money(serviceTotal)}</strong></div></div>
              <div className={styles.walletBillControls}><select value={bill.status} onChange={(event) => void handleStatusChange(bill, event.target.value as WalletBill["status"])}>{billStatuses.map((status) => <option key={status} value={status}>{status}</option>)}</select><button type="button" onClick={() => void addInstallment(bill)}>+ Installment</button></div>
              {bill.tasks.length > 0 ? <div className={styles.walletBillTasks}>{bill.tasks.map((task) => <span key={task.id}>{task.title}</span>)}</div> : null}
              <div className={styles.walletInstallmentList}>{bill.installments.map((installment) => <div key={installment.id} className={styles.walletInstallmentRow}><span>{installment.dueDate || "No due date"}</span><strong>{money(installment.amount)}</strong><button type="button" onClick={() => void toggleInstallment(bill, installment)}>{installment.status === "paid" ? "Paid" : "Mark paid"}</button><button type="button" onClick={() => void removeInstallment(bill, installment)} aria-label="Delete installment"><Trash2 size={13} /></button></div>)}</div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
