"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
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
import { BoardShell } from "./board-shell";
import { LeadsShell } from "./leads-shell";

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

function billPaymentState(bill: WalletBill) {
  if (bill.status === "paid") return "paid";
  if (bill.status === "overdue" || bill.installments.some((item) => item.status === "overdue")) return "overdue";
  return "open";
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
  const [billPage, setBillPage] = useState(1);
  const [billPagination, setBillPagination] = useState({ page: 1, pageSize: 6, total: 0, totalPages: 1, hasNext: false });
  const [usesServerPagination, setUsesServerPagination] = useState(false);
  const [catalog, setCatalog] = useState<{ leads: Array<{ id: string; name: string }>; tasks: WalletBillCatalogTask[] }>({ leads: [], tasks: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [taskQuery, setTaskQuery] = useState("");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [expandedBillId, setExpandedBillId] = useState<string | null>(null);
  const [savingInstallmentId, setSavingInstallmentId] = useState<string | null>(null);
  const [billNameFilter, setBillNameFilter] = useState("");
  const [billDateFilter, setBillDateFilter] = useState("");
  const [billTaskFilter, setBillTaskFilter] = useState("");
  const [installmentDrafts, setInstallmentDrafts] = useState<Record<string, { amount: string; dueDate: string }>>({});
  const [taskEditor, setTaskEditor] = useState<{ taskId: string; projectId: string } | null>(null);
  const [leadEditorId, setLeadEditorId] = useState<string | null>(null);
  const [billTaskPickerId, setBillTaskPickerId] = useState<string | null>(null);
  const [billTaskQuery, setBillTaskQuery] = useState("");
  const [selectedBillTaskIds, setSelectedBillTaskIds] = useState<string[]>([]);
  const [isSavingBillTask, setIsSavingBillTask] = useState(false);

  async function loadBills(page = billPage, filters = { name: billNameFilter, date: billDateFilter, task: billTaskFilter }) {
    try {
      setIsLoading(true);
      const response = await getWalletBills(page, 6, filters);
      setBills(response.bills);
      const hasServerPagination = Boolean(response.pagination);
      setUsesServerPagination(hasServerPagination);
      const nextPagination = response.pagination ?? { page, pageSize: 6, total: response.bills.length, totalPages: Math.max(1, Math.ceil(response.bills.length / 6)), hasNext: response.bills.length > page * 6 };
      setBillPage(nextPagination.page);
      setBillPagination(nextPagination);
      setInstallmentDrafts(Object.fromEntries(response.bills.flatMap((bill) => bill.installments.map((installment) => [
        `${bill.id}:${installment.id}`,
        { amount: String(installment.amount), dueDate: installment.dueDate ?? "" },
      ]))));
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
    void loadBills(1);
  }, []);

  const selectedTasks = catalog.tasks.filter((task) => selectedTaskIds.includes(task.id));
  const visibleTasks = catalog.tasks.filter((task) =>
    `${task.title} ${task.leadName ?? ""}`.toLocaleLowerCase().includes(taskQuery.trim().toLocaleLowerCase())
  );
  const selectedCost = selectedTasks.reduce((sum, task) => sum + taskCost(task), 0);
  const selectedRevenue = selectedTasks.reduce((sum, task) => sum + taskRevenue(task), 0);
  const billTaskPicker = billTaskPickerId ? bills.find((bill) => bill.id === billTaskPickerId) ?? null : null;
  const availableBillTasks = billTaskPicker
    ? catalog.tasks.filter((task) =>
      !billTaskPicker.taskIds.includes(task.id) &&
      `${task.title} ${task.leadName ?? ""}`.toLocaleLowerCase().includes(billTaskQuery.trim().toLocaleLowerCase())
    )
    : [];
  const filteredBills = [...bills]
    .sort((left, right) => {
      const rightDate = Date.parse(String(right.createdAt ?? ""));
      const leftDate = Date.parse(String(left.createdAt ?? ""));
      return (Number.isFinite(rightDate) ? rightDate : 0) - (Number.isFinite(leftDate) ? leftDate : 0);
    })
    .filter((bill) => {
      const normalizedName = billNameFilter.trim().toLocaleLowerCase();
      const normalizedTask = billTaskFilter.trim().toLocaleLowerCase();
      const matchesName = !normalizedName || bill.title.toLocaleLowerCase().includes(normalizedName);
      const matchesTask = !normalizedTask || bill.tasks.some((task) => `${task.title} ${task.leadName ?? ""}`.toLocaleLowerCase().includes(normalizedTask));
      const matchesDate = !billDateFilter || String(bill.createdAt ?? "").slice(0, 10) === billDateFilter || String(bill.dueDate ?? "") === billDateFilter;
      return matchesName && matchesTask && matchesDate;
    });
  const visibleBills = usesServerPagination
    ? filteredBills
    : filteredBills.slice((billPage - 1) * 6, billPage * 6);
  const openBillsCount = visibleBills.filter((bill) => bill.status !== "paid" && bill.status !== "cancelled").length;

  function toggleId(value: string, values: string[], setter: (next: string[]) => void) {
    setter(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  }

  function selectTask(taskId: string) {
    setSelectedTaskIds((current) => current.includes(taskId) ? current.filter((id) => id !== taskId) : [...current, taskId]);
  }

  async function openTaskEditor(taskId: string) {
    try {
      const initial = await getTaskBoard();
      const projectIds = initial.projects.map((project) => project.id);
      const boards = await Promise.all(projectIds.map((projectId) => getTaskBoard(projectId)));
      const projectId = boards.find((board) => board.lanes.some((lane) => lane.tasks.some((task) => task.id === taskId)))?.projectId;
      if (!projectId) throw new Error("We could not find this task in its project.");
      setTaskEditor({ taskId, projectId });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not open task editor.");
    }
  }

  function openBillTaskPicker(bill: WalletBill) {
    setBillTaskPickerId(bill.id);
    setBillTaskQuery("");
    setSelectedBillTaskIds([]);
    setMessage(null);
  }

  async function addTasksToBill(bill: WalletBill) {
    const taskIdsToAdd = selectedBillTaskIds.filter((taskId) => !bill.taskIds.includes(taskId));
    if (taskIdsToAdd.length === 0) return;
    setIsSavingBillTask(true);
    try {
      const response = await updateWalletBill(bill.id, {
        title: bill.title,
        status: bill.status,
        dueDate: bill.dueDate ?? "",
        notes: bill.notes ?? "",
        taskIds: [...bill.taskIds, ...taskIdsToAdd],
      });
      setBills((current) => current.map((item) => item.id === bill.id ? response.bill : item));
      setBillTaskQuery("");
      setSelectedBillTaskIds([]);
      setBillTaskPickerId(null);
      setMessage(`${taskIdsToAdd.length} ${taskIdsToAdd.length === 1 ? "task" : "tasks"} added to Bill.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not add these tasks to the Bill.");
    } finally {
      setIsSavingBillTask(false);
    }
  }

  async function removeTaskFromBill(bill: WalletBill, taskId: string) {
    const task = bill.tasks.find((item) => item.id === taskId);
    if (!window.confirm(`Remove “${task?.title ?? "this task"}” from Bill “${bill.title}”?`)) return;
    setIsSavingBillTask(true);
    try {
      const response = await updateWalletBill(bill.id, {
        title: bill.title,
        status: bill.status,
        dueDate: bill.dueDate ?? "",
        notes: bill.notes ?? "",
        taskIds: bill.taskIds.filter((id) => id !== taskId),
      });
      setBills((current) => current.map((item) => item.id === bill.id ? response.bill : item));
      setMessage("Task removed from Bill.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not remove this task from the Bill.");
    } finally {
      setIsSavingBillTask(false);
    }
  }

  async function handleCreateBill() {
    if (!title.trim()) return;
    try {
      setMessage(null);
      const response = await createWalletBill({
        title: title.trim(),
        status: "draft",
        taskIds: selectedTaskIds,
      });
      setBills((current) => [response.bill, ...current]);
      setTitle("");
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
      setInstallmentDrafts((current) => ({ ...current, [`${bill.id}:${response.installment.id}`]: { amount: String(response.installment.amount), dueDate: response.installment.dueDate ?? "" } }));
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

  async function saveInstallmentPatch(
    bill: WalletBill,
    installment: WalletBillInstallment,
    patch: Partial<WalletBillInstallment>
  ) {
    setMessage(null);
    const currentBill = bills.find((item) => item.id === bill.id) ?? bill;
    const currentInstallment = currentBill.installments.find((item) => item.id === installment.id) ?? installment;
    const nextInstallment = { ...currentInstallment, ...patch };
    setBills((current) => current.map((item) => item.id === bill.id
      ? { ...item, installments: item.installments.map((row) => row.id === installment.id ? nextInstallment : row) }
      : item));

    try {
      const response = await updateWalletBillInstallment(bill.id, installment.id, installmentPayload(nextInstallment));
      setBills((current) => current.map((item) => item.id === bill.id
        ? { ...item, installments: item.installments.map((row) => row.id === installment.id ? response.installment : row) }
        : item));
      setInstallmentDrafts((current) => ({
        ...current,
        [`${bill.id}:${installment.id}`]: {
          amount: String(nextInstallment.amount),
          dueDate: nextInstallment.dueDate ?? "",
        },
      }));
      setMessage("Installment saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not save this installment.");
    }
  }

  async function saveInstallment(bill: WalletBill, installment: WalletBillInstallment) {
    const draft = installmentDrafts[`${bill.id}:${installment.id}`] ?? { amount: String(installment.amount), dueDate: installment.dueDate ?? "" };
    setSavingInstallmentId(installment.id);
    try {
      const normalizedAmount = Number(draft.amount.replace(",", ".").replace(/[^0-9.-]/g, "")) || 0;
      await saveInstallmentPatch(bill, installment, { amount: normalizedAmount, dueDate: draft.dueDate });
    } finally {
      setSavingInstallmentId((current) => current === installment.id ? null : current);
    }
  }

  async function reconcileInstallmentPlan(bill: WalletBill) {
    const scheduledTotal = bill.installments.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const difference = Math.round((bill.amount - scheduledTotal) * 100) / 100;
    if (Math.abs(difference) < 0.005) return;
    const adjustableInstallment = [...bill.installments].reverse().find((item) => item.status !== "paid");
    if (!adjustableInstallment) {
      setMessage("The plan differs from the linked services, but every installment is paid. Review it manually before changing the Bill.");
      return;
    }
    const adjustedAmount = Math.round((adjustableInstallment.amount + difference) * 100) / 100;
    if (adjustedAmount < 0) {
      setMessage("The plan exceeds the linked-service total by more than its last open installment. Adjust the installments manually.");
      return;
    }
    setSavingInstallmentId(adjustableInstallment.id);
    try {
      const response = await updateWalletBillInstallment(bill.id, adjustableInstallment.id, installmentPayload({ ...adjustableInstallment, amount: adjustedAmount }));
      setBills((current) => current.map((item) => item.id === bill.id
        ? { ...item, installments: item.installments.map((row) => row.id === adjustableInstallment.id ? response.installment : row) }
        : item));
      setInstallmentDrafts((current) => ({
        ...current,
        [`${bill.id}:${adjustableInstallment.id}`]: { amount: String(response.installment.amount), dueDate: response.installment.dueDate ?? "" },
      }));
      setMessage("Installment plan reconciled to the linked services.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not reconcile this installment plan.");
    } finally {
      setSavingInstallmentId((current) => current === adjustableInstallment.id ? null : current);
    }
  }

  function toggleBillExpanded(billId: string) {
    setExpandedBillId((current) => current === billId ? null : billId);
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
      <Link href="/dashboard" className={styles.walletBackButton}>← Dashboard</Link>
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
                        <button key={task.id} type="button" className={selectedTaskIds.includes(task.id) ? styles.walletTaskSearchResultSelected : ""} onClick={() => selectTask(task.id)} aria-pressed={selectedTaskIds.includes(task.id)}>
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
            <div className={styles.walletSelectionTotals}><span>Selected tasks: <strong>{selectedTasks.length}</strong></span><span>Total cost: <strong>{money(selectedCost)}</strong></span><span>Services billed: <strong>{money(selectedRevenue)}</strong></span></div>
            <p className={styles.walletAmountOverride}>The Bill amount is calculated from the revenue of the linked Wallet services.</p>
            <button type="button" className={styles.walletCreateButton} onClick={handleCreateBill} disabled={!title.trim() || selectedTaskIds.length === 0 || selectedRevenue <= 0}>Create Bill</button>
          </div>
        </div>
      ) : null}

      {taskEditor ? (
        <BoardShell
          embeddedTaskId={taskEditor.taskId}
          embeddedTaskProjectId={taskEditor.projectId}
          onEmbeddedClose={() => {
            setTaskEditor(null);
            void loadBills();
          }}
        />
      ) : null}

      {leadEditorId ? (
        <LeadsShell
          embeddedLeadId={leadEditorId}
          onEmbeddedClose={() => setLeadEditorId(null)}
          onEmbeddedSaved={(updatedLead) => {
            const updatedName = [updatedLead.firstName, updatedLead.lastName].filter(Boolean).join(" ");
            setBills((current) => current.map((bill) => ({
              ...bill,
              leads: bill.leads.map((lead) => lead.id === updatedLead.id ? { ...lead, name: updatedName } : lead),
              tasks: bill.tasks.map((task) => task.leadId === updatedLead.id ? { ...task, leadName: updatedName } : task),
            })));
            setMessage("Lead updated.");
          }}
        />
      ) : null}

      {billTaskPicker ? (
        <div
          className={styles.walletModalOverlay}
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setBillTaskPickerId(null);
          }}
        >
          <div className={styles.walletComposer} role="dialog" aria-modal="true" aria-labelledby="wallet-add-task-title">
            <div className={styles.walletComposerHeader}>
              <div>
                <strong id="wallet-add-task-title">Add tasks to {billTaskPicker.title}</strong>
                <span>Choose existing tasks to include in this Bill.</span>
              </div>
              <button type="button" className={styles.walletTextButton} onClick={() => setBillTaskPickerId(null)}>Done</button>
            </div>
            <div className={styles.walletTaskSearchBox}>
              <input
                className={styles.walletTaskSearch}
                value={billTaskQuery}
                onChange={(event) => setBillTaskQuery(event.target.value)}
                placeholder="Search by task or lead"
                autoFocus
              />
              <div className={`${styles.walletTaskSearchResults} ${styles.walletBillTaskResults}`}>
                {availableBillTasks.length > 0 ? availableBillTasks.slice(0, 12).map((task) => (
                  <button key={task.id} type="button" className={selectedBillTaskIds.includes(task.id) ? styles.walletTaskSearchResultSelected : ""} disabled={isSavingBillTask} onClick={() => toggleId(task.id, selectedBillTaskIds, setSelectedBillTaskIds)} aria-pressed={selectedBillTaskIds.includes(task.id)}>
                    <strong>{task.title}</strong>
                    <span>{task.leadName || "No lead"} · {money(taskRevenue(task))}</span>
                  </button>
                )) : <span className={styles.walletNoTaskResult}>No available tasks match this search.</span>}
              </div>
            </div>
            {selectedBillTaskIds.length > 0 ? <div className={styles.walletSelectedTasks}>{selectedBillTaskIds.map((taskId) => {
              const task = catalog.tasks.find((item) => item.id === taskId);
              return <button key={taskId} type="button" onClick={() => toggleId(taskId, selectedBillTaskIds, setSelectedBillTaskIds)}>{task?.title ?? "Task"} ×</button>;
            })}</div> : null}
            <button type="button" className={styles.walletCreateButton} disabled={isSavingBillTask || selectedBillTaskIds.length === 0} onClick={() => void addTasksToBill(billTaskPicker)}>{isSavingBillTask ? "Adding…" : `Add ${selectedBillTaskIds.length || "selected"} task${selectedBillTaskIds.length === 1 ? "" : "s"}`}</button>
          </div>
        </div>
      ) : null}

      {bills.length > 0 ? <section className={styles.walletBillListPanel}>
        <div className={styles.walletBillListHeader}><strong>{openBillsCount} open {openBillsCount === 1 ? "Bill" : "Bills"}</strong><span>{isLoading ? "Loading Wallet…" : `${visibleBills.length} shown`}</span></div>
        <div className={styles.walletFilters}>
          <input value={billNameFilter} onChange={(event) => { const value = event.target.value; setBillNameFilter(value); setBillPage(1); void loadBills(1, { name: value, date: billDateFilter, task: billTaskFilter }); }} placeholder="Filter by Bill name" />
          <input type="date" value={billDateFilter} onChange={(event) => { const value = event.target.value; setBillDateFilter(value); setBillPage(1); void loadBills(1, { name: billNameFilter, date: value, task: billTaskFilter }); }} aria-label="Filter Bills by date" />
          <input value={billTaskFilter} onChange={(event) => { const value = event.target.value; setBillTaskFilter(value); setBillPage(1); void loadBills(1, { name: billNameFilter, date: billDateFilter, task: value }); }} placeholder="Filter by task or lead" />
        </div>
        {!isLoading && visibleBills.length === 0 ? <p className={styles.walletEmpty}>No Bills match these filters.</p> : null}
        <div className={styles.walletBillGrid}>
          {visibleBills.map((bill) => {
          const paid = billPaidAmount(bill);
          const serviceTotal = bill.tasks.reduce((sum, task) => sum + taskRevenue(task), 0);
          const isExpanded = expandedBillId === bill.id;
          const isRealized = bill.status === "paid";
          const paymentState = billPaymentState(bill);
          const scheduledTotal = bill.installments.reduce((sum, item) => sum + Number(item.amount || 0), 0);
          const paymentTotal = bill.amount;
          const paymentProgress = paymentTotal > 0 ? Math.min(100, Math.round((paid / paymentTotal) * 100)) : 0;
          const remainingInstallments = bill.installments.filter((item) => item.status !== "paid").length;
          const paidInstallments = bill.installments.length - remainingInstallments;
          const planDifference = Math.round((bill.amount - scheduledTotal) * 100) / 100;
          const planMatchesServices = Math.abs(planDifference) < 0.005;
            return (
            <article key={bill.id} className={`${styles.walletBillCard} ${styles[`walletBillCard${paymentState[0].toUpperCase()}${paymentState.slice(1)}`]}`}>
              <div className={styles.walletBillSummary} onClick={() => toggleBillExpanded(bill.id)} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") toggleBillExpanded(bill.id); }}>
                <div className={styles.walletBillHeader}>
                  <div><h3>{bill.title}</h3><p>Leads: {bill.leads.map((lead) => lead.name).join(", ") || "No lead linked"}</p></div>
                  <div className={styles.walletBillRowActions}>
                    <select className={styles.walletStatusSelect} value={bill.status} onClick={(event) => event.stopPropagation()} onChange={(event) => void handleStatusChange(bill, event.target.value as WalletBill["status"])} aria-label="Bill status">{billStatuses.map((status) => <option key={status} value={status}>{status}</option>)}</select>
                    <button type="button" className={`${styles.walletRealizedButton} ${isRealized ? styles.walletRealizedButtonActive : ""}`} onClick={(event) => { event.stopPropagation(); void handleStatusChange(bill, isRealized ? "pending" : "paid"); }} aria-label={isRealized ? "Mark Bill as pending" : "Mark Bill as realized"}>{isRealized ? "✓ Realized" : "Mark realized"}</button>
                    <button type="button" className={styles.walletDeleteButton} onClick={(event) => { event.stopPropagation(); void handleDeleteBill(bill); }} aria-label="Delete Bill"><Trash2 size={15} /></button>
                  </div>
                </div>
                <div className={styles.walletBillStats}><div><span>Services billed</span><strong>{money(bill.amount)}</strong></div><div><span>Paid</span><strong>{money(paid)}</strong></div><div><span>Status</span><strong>{bill.status}</strong></div></div>
                <div className={styles.walletPaymentProgress}><div className={styles.walletPaymentProgressTrack}><span style={{ width: `${paymentProgress}%` }} /></div><div><span>{paymentProgress}% paid</span><span>{bill.installments.length > 0 ? `${paidInstallments} of ${bill.installments.length} installments paid` : "No installments yet"}</span></div></div>
              </div>
              {isExpanded ? <div className={styles.walletBillDetails}>
                <div className={styles.walletDetailSection}>
                  <div className={styles.walletDetailSectionHeader}>
                    <strong>Tasks</strong>
                    <button type="button" onClick={() => openBillTaskPicker(bill)}>+ Add tasks</button>
                  </div>
                  {bill.tasks.length > 0 ? <div className={styles.walletBillTasks}>{bill.tasks.map((task) => <div className={styles.walletTaskCard} key={task.id}><button type="button" className={styles.walletServiceLink} onClick={(event) => { event.stopPropagation(); void openTaskEditor(task.id); }}><b>{task.title}</b><small>{task.leadName || "No lead"}</small><em>{money(taskRevenue(task))}</em></button><button type="button" className={styles.walletRemoveTaskButton} disabled={isSavingBillTask} onClick={(event) => { event.stopPropagation(); void removeTaskFromBill(bill, task.id); }} aria-label={`Remove ${task.title} from Bill`}><Trash2 size={12} /></button></div>)}</div> : <span className={styles.walletEmpty}>No tasks linked.</span>}
                </div>
                <div className={styles.walletDetailSection}>
                  <strong>Services</strong>
                  {bill.tasks.some((task) => task.walletItems?.length) ? <div className={styles.walletBillTasks}>{bill.tasks.flatMap((task) => (task.walletItems ?? []).map((service) => <button type="button" className={styles.walletServiceLink} onClick={(event) => { event.stopPropagation(); void openTaskEditor(task.id); }} key={`${task.id}:${service.id}`}><b>{service.description || "Unnamed service"}</b><small>{task.title}{task.leadName ? ` · ${task.leadName}` : ""}</small><em>{money(service.revenue)}</em></button>))}</div> : <span className={styles.walletEmpty}>No services added to these tasks yet.</span>}
                  <div className={styles.walletServiceTotal}><span>Total services</span><strong>{money(serviceTotal)}</strong></div>
                </div>
                <div className={styles.walletDetailSection}><strong>Leads</strong>{bill.leads.length > 0 ? <div className={styles.walletBillTasks}>{bill.leads.map((lead) => <button type="button" className={styles.walletLeadLink} onClick={() => setLeadEditorId(lead.id)} key={lead.id}><b>{lead.name}</b><small>Edit lead details</small></button>)}</div> : <span className={styles.walletEmpty}>No leads linked.</span>}</div>
                <div className={styles.walletDetailSection}><div className={styles.walletDetailSectionHeader}><strong>Installments</strong><button type="button" onClick={() => void addInstallment(bill)}>+ Installment</button></div><div className={styles.walletInstallmentPlan}><span>{planMatchesServices ? "Plan matches linked services" : planDifference > 0 ? `${money(planDifference)} still to schedule` : `Plan exceeds services by ${money(Math.abs(planDifference))}`}</span><strong>{money(scheduledTotal)} planned</strong>{!planMatchesServices ? <button type="button" onClick={() => void reconcileInstallmentPlan(bill)}>Reconcile plan</button> : null}</div><div className={styles.walletInstallmentList}>{bill.installments.map((installment) => {
                  const draft = installmentDrafts[`${bill.id}:${installment.id}`] ?? { amount: String(installment.amount), dueDate: installment.dueDate ?? "" };
                  return <div key={installment.id} className={styles.walletInstallmentRow}>
                    <input className={styles.walletInstallmentDate} type="date" value={draft.dueDate} onChange={(event) => setInstallmentDrafts((current) => ({ ...current, [`${bill.id}:${installment.id}`]: { ...draft, dueDate: event.target.value } }))} />
                    <input className={styles.walletInstallmentAmount} type="text" inputMode="decimal" value={draft.amount} onChange={(event) => setInstallmentDrafts((current) => ({ ...current, [`${bill.id}:${installment.id}`]: { ...draft, amount: event.target.value } }))} />
                    <button type="button" className={styles.walletSaveButton} disabled={savingInstallmentId === installment.id} onClick={() => void saveInstallment(bill, installment)}>{savingInstallmentId === installment.id ? "Saving…" : "Save"}</button>
                    <button type="button" onClick={() => void toggleInstallment(bill, installment)}>{installment.status === "paid" ? "Paid" : "Mark paid"}</button><button type="button" onClick={() => void removeInstallment(bill, installment)} aria-label="Delete installment"><Trash2 size={13} /></button>
                  </div>;
                })}</div></div>
              </div> : null}
            </article>
          );
          })}
        </div>
        <div className={styles.walletPagination}>
          <button type="button" disabled={billPage <= 1} onClick={() => void loadBills(billPage - 1)}>Previous</button>
          <span>Page {billPagination.page} of {billPagination.totalPages}</span>
          <button type="button" disabled={usesServerPagination ? !billPagination.hasNext : billPage >= Math.ceil(filteredBills.length / 6)} onClick={() => void loadBills(billPage + 1)}>Next</button>
        </div>
      </section> : <section className={styles.walletBillListPanel}>
        <p className={styles.walletEmpty}>{isLoading ? "Loading Wallet…" : "No Bills yet. Create one from your existing task services."}</p>
      </section>}
    </section>
  );
}
