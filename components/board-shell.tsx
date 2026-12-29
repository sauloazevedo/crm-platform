"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronDown, ChevronRight, Copy, GripVertical, MoreVertical, Palette, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import {
  createLeadInstallment,
  createLeadInvoice,
  createLeadLog,
  createLead as createLeadRequest,
  deleteLeadInstallment,
  deleteLeadInvoice,
  deleteLeadLog,
  getLeadCompanies,
  getLeadFiles,
  getLeadInvoices,
  getLeads,
  getLeadLogs,
  getTaskBoard,
  getWorkspaceAccessUsers,
  saveTaskBoard,
  updateLeadInstallment,
  updateLeadInvoice,
  updateLeadLog,
  updateLead,
  type LeadInstallmentRecord,
  type LeadInvoiceRecord,
  type LeadCompanyRecord,
  type LeadFileRecord,
  type LeadLogRecord,
  type LeadRecord,
  type TaskInstallment,
  type TaskProject,
  type UpdateLeadInput,
  type WorkspaceAccessUser,
} from "../lib/crm-api";
import { AddressAutocomplete } from "./address-autocomplete";
import { LeadResources } from "./lead-resources";
import { LeadWalletPanel } from "./lead-wallet-panel";
import { EngagementLetterModal } from "./engagement-letter-modal";
import { compressImageFile } from "../lib/image-compression";
import { useAuth } from "../contexts/AuthContext";
import styles from "./board-shell.module.css";
import crmStyles from "./crm-shell.module.css";

type TaskStatus = "todo" | "in_progress" | "done";
type TaskStatusFilter = "all" | TaskStatus;
type TaskCreator = { id: string; firstName?: string | null; lastName?: string | null; whatsappColor?: string | null };
const taskCreatorColors: Record<string, string> = { blue: "#168aaf", pink: "#d85c93", green: "#3c9b72", orange: "#d9823b", purple: "#7a69b8", teal: "#3a9e9a" };

type TaskRichTextEditorProps = {
  value: string;
  onChange: (value: string) => void;
  onBlur?: (value: string) => void;
  placeholder: string;
  compact?: boolean;
};

type WalletItem = {
  id: string;
  description: string;
  cost: number;
  revenue: number;
};

type WalletDraftItem = {
  id: string;
  description: string;
  cost: string;
  revenue: string;
};

type TaskInstallmentDraft = {
  id: string;
  amount: string;
  dueDate: string;
  status: "pending" | "paid";
  paidAt?: string | null;
};

type Task = {
  id: string;
  title: string;
  createdAt?: string | null;
  sortOrder?: number | null;
  notes: string;
  leadId?: string | null;
  leadName?: string | null;
  leadSearch?: string;
  status: TaskStatus;
  hidden?: boolean;
  includeInFinancialHealth?: boolean;
  createdBy?: TaskCreator | null;
  walletItems?: WalletItem[];
  installments?: TaskInstallment[];
};

type Lane = {
  id: string;
  title: string;
  tasks: Task[];
};

type LaneColorSettings = {
  color: string;
  opacity: number;
};

type DraftTask = {
  title: string;
  titleWasSelected: boolean;
  createdAt: string;
  notes: string;
  leadId: string;
  leadSearch: string;
  newLeadName: string;
  newLeadPhone: string;
  isCreatingLead: boolean;
  status: TaskStatus;
  includeInFinancialHealth: boolean;
  walletItems: WalletDraftItem[];
  installments: TaskInstallmentDraft[];
};

const defaultWalletItems: WalletDraftItem[] = [
  { id: "wallet-primary", description: "", cost: "", revenue: "" },
];

const leadCategoryOptions = ["client", "recovery", "lead", "Proposal rejected", "Disqualified"];

const emptyTaskDraft: DraftTask = {
  title: "",
  titleWasSelected: false,
  createdAt: getTodayDate(),
  notes: "",
  leadId: "",
  leadSearch: "",
  newLeadName: "",
  newLeadPhone: "",
  isCreatingLead: false,
  status: "todo",
  includeInFinancialHealth: false,
  walletItems: defaultWalletItems,
  installments: [],
};

const emptyLeadEditor: UpdateLeadInput = {
  firstName: "",
  middleName: "",
  lastName: "",
  createdAt: "",
  leadPhotoDataUrl: "",
  dateOfBirth: "",
  taxId: "",
  spouseFirstName: "",
  spouseLastName: "",
  spouseDateOfBirth: "",
  spouseTaxId: "",
  gender: "Male",
  phoneNumber: "",
  email: "",
  address: "",
  leadSourceId: "",
  leadSourceName: "",
  source: "lead",
  serviceInterest: "Tax preparation",
  preferredLanguage: "English",
  notes: "",
};

const legacyStarterLaneIds = new Set(["lane-new", "lane-docs", "lane-review"]);
const laneColorStorageKey = "smart-crm:lane-colors";
const defaultLaneColor: LaneColorSettings = {
  color: "#081526",
  opacity: 1,
};

function getInitialLaneColors() {
  if (typeof window === "undefined") {
    return {};
  }

  try {
    const stored = window.localStorage.getItem(laneColorStorageKey);

    if (!stored) {
      return {};
    }

    return JSON.parse(stored) as Record<string, LaneColorSettings>;
  } catch (error) {
    console.warn("[BoardShell] failed to read initial lane colors:", error);
    return {};
  }
}

function reorder<T>(items: T[], startIndex: number, endIndex: number) {
  const copy = [...items];
  const [removed] = copy.splice(startIndex, 1);
  copy.splice(endIndex, 0, removed);
  return copy;
}

function hexToRgba(hexColor: string, opacity: number) {
  const normalized = hexColor.replace("#", "");

  if (normalized.length !== 6) {
    return `rgba(8, 21, 38, ${opacity})`;
  }

  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);

  return `rgba(${red}, ${green}, ${blue}, ${opacity})`;
}

function getFullName(lead: LeadRecord) {
  return [lead.firstName, lead.lastName].filter(Boolean).join(" ");
}

function normalizeLeadSearch(value: string) {
  return value.trim().toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function matchesLeadSearch(lead: LeadRecord, query: string) {
  const searchableValue = normalizeLeadSearch(
    [getFullName(lead), lead.email ?? "", lead.phoneNumber ?? ""].join(" ")
  );
  return searchableValue.includes(normalizeLeadSearch(query));
}

function normalizeTaskStatus(status?: string | null): TaskStatus {
  if (status === "done") {
    return "done";
  }

  if (status === "todo") {
    return "todo";
  }

  return "in_progress";
}

function getTaskStatusLabel(status: TaskStatus) {
  if (status === "done") {
    return "Done";
  }

  if (status === "todo") {
    return "TODO";
  }

  return "In progress";
}

function taskCreatorName(creator?: TaskCreator | null) {
  return [creator?.firstName, creator?.lastName].filter(Boolean).join(" ") || "Unknown user";
}

function taskCreatorInitial(creator?: TaskCreator | null) {
  return taskCreatorName(creator).slice(0, 1).toUpperCase();
}

function taskCreatorColor(creator?: TaskCreator | null) {
  return taskCreatorColors[creator?.whatsappColor || "blue"] || taskCreatorColors.blue;
}

function taskCreatorBadgeStyle(creator?: TaskCreator | null) {
  const color = taskCreatorColor(creator);
  return { color, backgroundColor: `${color}1F` };
}

function toRichTextHtml(value: string) {
  const containsEditorMarkup = /<\/?(?:a|b|blockquote|br|div|em|h1|h2|i|li|ol|p|strong|u|ul)\b/i.test(value);
  if (containsEditorMarkup) return value;

  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br>");
}

function TaskRichTextEditor({ value, onChange, onBlur, placeholder, compact = false }: TaskRichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || document.activeElement === editor) return;
    const nextValue = toRichTextHtml(value);
    if (editor.innerHTML !== nextValue) editor.innerHTML = nextValue;
  }, [value]);

  function emitChange() {
    const html = editorRef.current?.innerHTML ?? "";
    onChange(html === "<br>" ? "" : html);
  }

  function runCommand(command: string, commandValue?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, commandValue);
    emitChange();
  }

  function addLink() {
    const href = window.prompt("Enter the link URL");
    if (!href?.trim()) return;

    try {
      const protocol = new URL(href, window.location.origin).protocol;
      if (!["http:", "https:", "mailto:"].includes(protocol)) return;
      runCommand("createLink", href.trim());
    } catch {
      return;
    }
  }

  const actions = [
    { label: "Sans Serif", title: "Sans Serif", action: () => runCommand("fontName", "Arial") },
    { label: "Normal", title: "Normal text", action: () => runCommand("formatBlock", "p") },
    { label: "B", title: "Bold", action: () => runCommand("bold") },
    { label: "I", title: "Italic", action: () => runCommand("italic") },
    { label: "U", title: "Underline", action: () => runCommand("underline") },
    { label: "H1", title: "Heading 1", action: () => runCommand("formatBlock", "h1") },
    { label: "H2", title: "Heading 2", action: () => runCommand("formatBlock", "h2") },
    { label: "❝", title: "Quote", action: () => runCommand("formatBlock", "blockquote") },
    { label: "•", title: "Bulleted list", action: () => runCommand("insertUnorderedList") },
    { label: "1.", title: "Numbered list", action: () => runCommand("insertOrderedList") },
    { label: "Link", title: "Add link", action: addLink },
  ];

  return <div className={`${styles.richTextEditor} ${compact ? styles.richTextEditorCompact : ""}`}>
    <div className={styles.richToolbar} role="toolbar" aria-label="Text formatting">
      {actions.map((item) => <button key={item.title} type="button" title={item.title} aria-label={item.title} onMouseDown={(event) => event.preventDefault()} onClick={item.action}>{item.label}</button>)}
    </div>
    <div
      ref={editorRef}
      className={styles.richEditorContent}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline="true"
      data-placeholder={placeholder}
      onInput={emitChange}
      onBlur={() => onBlur?.(editorRef.current?.innerHTML === "<br>" ? "" : editorRef.current?.innerHTML ?? "")}
      onPaste={(event) => {
        event.preventDefault();
        document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
        emitChange();
      }}
    />
  </div>;
}

function formatTaskCreatedDate(value?: string | null) {
  if (!value) {
    return "No date";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "No date";
  }

  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function getLeadInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.slice(0, 1).toUpperCase())
    .join("");
}

function formatPhoneNumber(value?: string | null) {
  const digits = (value ?? "").replace(/\D/g, "");

  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }

  if (digits.length === 11 && digits.startsWith("1")) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }

  return value ?? "";
}

function getTodayDate() {
  return new Date().toISOString().slice(0, 10);
}

function parseMoney(value: string) {
  const parsed = Number(value.replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value);
}

function toWalletDraftItems(items?: WalletItem[]) {
  if (!items || items.length === 0) {
    return defaultWalletItems.map((item) => ({ ...item }));
  }

  return items.map((item) => ({
    id: item.id,
    description: item.description,
    cost: item.cost ? String(item.cost) : "",
    revenue: item.revenue ? String(item.revenue) : "",
  }));
}

function toWalletItems(items: WalletDraftItem[], fallbackTitle: string): WalletItem[] {
  return items
    .map((item, index) => ({
      id: item.id || `wallet-${index + 1}`,
      description: item.description.trim() || (index === 0 ? fallbackTitle : ""),
      cost: parseMoney(item.cost),
      revenue: parseMoney(item.revenue),
    }))
    .filter((item) => item.description || item.cost > 0 || item.revenue > 0);
}

function toInstallmentDrafts(items?: TaskInstallment[]) {
  return (items ?? []).map((item) => ({
    id: item.id,
    amount: item.amount ? String(item.amount) : "",
    dueDate: item.dueDate ?? "",
    status: item.status === "paid" ? "paid" as const : "pending" as const,
    paidAt: item.paidAt ?? null,
  }));
}

function toInstallments(items: TaskInstallmentDraft[]): TaskInstallment[] {
  return items
    .map((item) => ({
      id: item.id || `installment-${crypto.randomUUID()}`,
      amount: parseMoney(item.amount),
      dueDate: item.dueDate || null,
      status: item.status === "paid" ? "paid" as const : "pending" as const,
      paidAt: item.status === "paid" ? item.paidAt || new Date().toISOString() : null,
    }))
    .filter((item) => item.amount > 0 || item.dueDate);
}

function getWalletTotals(items: WalletDraftItem[] | WalletItem[]) {
  const totals = items.reduce(
    (current, item) => {
      const cost = typeof item.cost === "number" ? item.cost : parseMoney(item.cost);
      const revenue = typeof item.revenue === "number" ? item.revenue : parseMoney(item.revenue);

      return {
        cost: current.cost + cost,
        revenue: current.revenue + revenue,
      };
    },
    { cost: 0, revenue: 0 }
  );
  const margin = totals.revenue - totals.cost;

  return {
    ...totals,
    margin,
    marginPercent: totals.revenue > 0 ? (margin / totals.revenue) * 100 : 0,
  };
}

function splitLeadName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const firstName = parts[0] ?? "";
  const lastName = parts.length > 1 ? parts.slice(1).join(" ") : "Lead";

  return { firstName, lastName };
}

function normalizeBoard(lanes: Lane[]): Lane[] {
  return lanes
    .filter((lane) => !legacyStarterLaneIds.has(lane.id))
    .map((lane) => ({
      ...lane,
      tasks: lane.tasks
        .map((task) => ({
          ...task,
          createdAt: task.createdAt ?? getTodayDate(),
          status: normalizeTaskStatus(task.status),
          hidden: task.hidden === true,
          includeInFinancialHealth: task.includeInFinancialHealth !== false,
          walletItems: task.walletItems ?? [],
          installments: task.installments ?? [],
        }))
        .sort((left, right) => {
          const leftOrder = Number.isFinite(left.sortOrder) ? Number(left.sortOrder) : -1;
          const rightOrder = Number.isFinite(right.sortOrder) ? Number(right.sortOrder) : -1;

          if (leftOrder !== rightOrder) {
            return leftOrder - rightOrder;
          }

          return Date.parse(String(right.createdAt)) - Date.parse(String(left.createdAt));
        }),
    }));
}

function isDoneLaneTitle(title: string) {
  return title.trim().toLowerCase() === "done";
}

type BoardShellProps = {
  embeddedLaneId?: string | null;
  embeddedLeadId?: string | null;
  embeddedLeadName?: string | null;
  /** Opens an existing task in the editor without rendering the board UI. */
  embeddedTaskId?: string | null;
  /** Project that owns `embeddedTaskId`, when the task isn't in the default project. */
  embeddedTaskProjectId?: string | null;
  onEmbeddedClose?: () => void;
  onEmbeddedCreated?: (task: Task) => void;
};

export function BoardShell({
  embeddedLaneId,
  embeddedLeadId,
  embeddedLeadName,
  embeddedTaskId,
  embeddedTaskProjectId,
  onEmbeddedClose,
  onEmbeddedCreated,
}: BoardShellProps = {}) {
  const auth = useAuth();
  const searchParams = useSearchParams();
  const requestedProjectId = embeddedTaskProjectId ?? searchParams.get("projectId");
  const requestedTaskId = embeddedTaskId ?? searchParams.get("taskId");
  const [lanes, setLanes] = useState<Lane[]>([]);
  const [projects, setProjects] = useState<TaskProject[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [newLaneTitle, setNewLaneTitle] = useState("");
  const [laneDrafts, setLaneDrafts] = useState<Record<string, DraftTask>>({});
  const [activeTaskModalLaneId, setActiveTaskModalLaneId] = useState<string | null>(null);
  const [activeTaskSearchLaneId, setActiveTaskSearchLaneId] = useState<string | null>(null);
  const [taskSearchQuery, setTaskSearchQuery] = useState("");
  const [taskSearchStatus, setTaskSearchStatus] = useState<TaskStatusFilter>("all");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [selectedTaskCardId, setSelectedTaskCardId] = useState<string | null>(null);
  const [selectedLead, setSelectedLead] = useState<LeadRecord | null>(null);
  const [engagementLead, setEngagementLead] = useState<LeadRecord | null>(null);
  const [leadEditorForm, setLeadEditorForm] = useState<UpdateLeadInput>(emptyLeadEditor);
  const [leadEditorCompanies, setLeadEditorCompanies] = useState<LeadCompanyRecord[]>([]);
  const [leadEditorFiles, setLeadEditorFiles] = useState<Array<LeadFileRecord & { fileDataBase64?: string }>>([]);
  const [leadEditorLogs, setLeadEditorLogs] = useState<LeadLogRecord[]>([]);
  const [leadEditorInvoices, setLeadEditorInvoices] = useState<LeadInvoiceRecord[]>([]);
  const [collapsedLogs, setCollapsedLogs] = useState<Record<string, boolean>>({});
  const [expandedLeadTaskId, setExpandedLeadTaskId] = useState<string | null>(null);
  const [leadTaskDrafts, setLeadTaskDrafts] = useState<
    Record<string, { notes: string; status: TaskStatus; walletItems: WalletDraftItem[]; installments: TaskInstallmentDraft[] }>
  >({});
  const [leadLogMessage, setLeadLogMessage] = useState<string | null>(null);
  const [leadWalletMessage, setLeadWalletMessage] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [photoFeedback, setPhotoFeedback] = useState<string | null>(null);
  const [isLoadingBoard, setIsLoadingBoard] = useState(true);
  const [boardMessage, setBoardMessage] = useState<string | null>(null);
  const [laneColors, setLaneColors] = useState<Record<string, LaneColorSettings>>(getInitialLaneColors);
  const [activeLaneColorId, setActiveLaneColorId] = useState<string | null>(null);
  const [openTaskMenuId, setOpenTaskMenuId] = useState<string | null>(null);
  const [draggedLaneId, setDraggedLaneId] = useState<string | null>(null);
  const [draggedTask, setDraggedTask] = useState<{
    laneId: string;
    taskId: string;
  } | null>(null);
  const [editingTask, setEditingTask] = useState<{
    laneId: string;
    taskId: string;
    title: string;
    createdAt: string;
    notes: string;
    leadId?: string | null;
    leadSearch: string;
    status: TaskStatus;
    includeInFinancialHealth: boolean;
    createdById: string;
    walletItems: WalletDraftItem[];
    installments: TaskInstallmentDraft[];
  } | null>(null);
  const [draftLeadSearchResults, setDraftLeadSearchResults] = useState<LeadRecord[]>([]);
  const [editingLeadSearchResults, setEditingLeadSearchResults] = useState<LeadRecord[]>([]);
  const [workspaceUsers, setWorkspaceUsers] = useState<WorkspaceAccessUser[]>([]);
  const [leadSourceResults, setLeadSourceResults] = useState<LeadRecord[]>([]);
  const hasPersistedLaneColorsRef = useRef(false);
  const isPersistingBoardRef = useRef(false);
  const isRefreshingBoardRef = useRef(false);
  const isEditingLaneTitleRef = useRef(false);
  const isBoardInteractionActiveRef = useRef(false);
  const activeProjectIdRef = useRef<string | null>(null);
  const intakeRevisionRef = useRef<string | undefined>(undefined);
  const queuedBoardRef = useRef<Lane[] | null>(null);
  const leadDirectoryRef = useRef<LeadRecord[] | null>(null);

  isBoardInteractionActiveRef.current = Boolean(
    activeTaskModalLaneId || activeTaskSearchLaneId || editingTask || draggedLaneId || draggedTask
  );
  activeProjectIdRef.current = activeProjectId;

  async function getLeadDirectory() {
    if (!leadDirectoryRef.current) {
      const response = await getLeads({ limit: 1000, offset: 0 });
      leadDirectoryRef.current = response.leads;
    }

    return leadDirectoryRef.current;
  }

  useEffect(() => {
    let isMounted = true;

    async function loadBoard() {
      try {
        const response = await getTaskBoard(requestedProjectId ?? undefined);

        if (!isMounted) {
          return;
        }

        setLanes(normalizeBoard(response.lanes as Lane[]));
        intakeRevisionRef.current = response.intakeRevision;
        setProjects(response.projects);
        setActiveProjectId(response.projectId);
        setBoardMessage(null);
      } catch (error) {
        console.warn("[BoardShell] failed to load task board:", error);

        if (isMounted) {
          setBoardMessage("We could not load the saved task board yet.");
        }
      } finally {
        if (isMounted) {
          setIsLoadingBoard(false);
        }
      }
    }

    void loadBoard();

    return () => {
      isMounted = false;
    };
  }, [requestedProjectId]);

  useEffect(() => {
    if (!requestedTaskId || editingTask) return;
    const lane = lanes.find((item) => item.tasks.some((task) => task.id === requestedTaskId));
    if (lane) startEditingTask(lane.id, requestedTaskId);
  }, [requestedTaskId, lanes, editingTask]);

  useEffect(() => {
    let isMounted = true;

    async function refreshBoard() {
      if (
        document.hidden ||
        isBoardInteractionActiveRef.current ||
        isEditingLaneTitleRef.current ||
        isPersistingBoardRef.current ||
        queuedBoardRef.current ||
        isRefreshingBoardRef.current
      ) {
        return;
      }

      isRefreshingBoardRef.current = true;

      try {
        const projectId = activeProjectIdRef.current;
        const response = await getTaskBoard(projectId ?? undefined);

        if (
          isMounted &&
          projectId === activeProjectIdRef.current &&
          !isBoardInteractionActiveRef.current &&
          !isEditingLaneTitleRef.current &&
          !isPersistingBoardRef.current &&
          !queuedBoardRef.current
        ) {
          setLanes(normalizeBoard(response.lanes as Lane[]));
          intakeRevisionRef.current = response.intakeRevision;
          setProjects(response.projects);
          setActiveProjectId(response.projectId);
        }
      } catch (error) {
        console.warn("[BoardShell] failed to refresh task board:", error);
      } finally {
        isRefreshingBoardRef.current = false;
      }
    }

    const refreshWhenVisible = () => {
      if (!document.hidden) {
        void refreshBoard();
      }
    };

    const refreshOnFocus = () => {
      void refreshBoard();
    };

    const intervalId = window.setInterval(() => {
      void refreshBoard();
    }, 5000);

    window.addEventListener("focus", refreshOnFocus);
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      isMounted = false;
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshOnFocus);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, []);

  useEffect(() => {
    if ((!embeddedLaneId && !embeddedLeadId) || lanes.length === 0 || activeTaskModalLaneId) return;
    const laneId = embeddedLaneId && lanes.some((lane) => lane.id === embeddedLaneId) ? embeddedLaneId : lanes[0].id;
    setLaneDrafts((current) => ({
      ...current,
      [laneId]: {
        ...(current[laneId] ?? emptyTaskDraft),
        leadId: embeddedLeadId || "",
        leadSearch: embeddedLeadName || "",
      },
    }));
    setActiveTaskModalLaneId(laneId);
  }, [activeTaskModalLaneId, embeddedLaneId, embeddedLeadId, embeddedLeadName, lanes]);

  useEffect(() => {
    const query = (activeTaskModalLaneId ? laneDrafts[activeTaskModalLaneId]?.leadSearch : "").trim();

    if (!query || query.length < 3) {
      setDraftLeadSearchResults([]);
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void (async () => {
        try {
          const directory = await getLeadDirectory();
          setDraftLeadSearchResults(directory.filter((lead) => matchesLeadSearch(lead, query)).slice(0, 8));
        } catch (error) {
          console.warn("[BoardShell] failed to search leads for draft:", error);
          setDraftLeadSearchResults([]);
        }
      })();
    }, 220);

    return () => window.clearTimeout(timeoutId);
  }, [activeTaskModalLaneId, laneDrafts]);

  useEffect(() => {
    const query = editingTask?.leadSearch.trim() ?? "";

    if (!query || query.length < 3 || editingTask?.leadId) {
      setEditingLeadSearchResults([]);
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void (async () => {
        try {
          const directory = await getLeadDirectory();
          setEditingLeadSearchResults(directory.filter((lead) => matchesLeadSearch(lead, query)).slice(0, 8));
        } catch (error) {
          console.warn("[BoardShell] failed to search leads for edit:", error);
          setEditingLeadSearchResults([]);
        }
      })();
    }, 220);

    return () => window.clearTimeout(timeoutId);
  }, [editingTask]);

  useEffect(() => {
    if (!editingTask || workspaceUsers.length > 0) return;
    let isMounted = true;
    void getWorkspaceAccessUsers()
      .then((response) => {
        if (isMounted) setWorkspaceUsers(response.users);
      })
      .catch((error) => console.warn("[BoardShell] failed to load workspace users for task creator:", error));
    return () => { isMounted = false; };
  }, [editingTask, workspaceUsers.length]);

  useEffect(() => {
    const query = (leadEditorForm.leadSourceName ?? "").trim();

    if (!query || query.length < 3 || leadEditorForm.leadSourceId) {
      setLeadSourceResults([]);
      return;
    }

    const timeoutId = window.setTimeout(() => {
      void (async () => {
        try {
          const directory = await getLeadDirectory();
          setLeadSourceResults(
            directory.filter((lead) => lead.id !== selectedLead?.id && matchesLeadSearch(lead, query)).slice(0, 8)
          );
        } catch (error) {
          console.warn("[BoardShell] failed to search lead source:", error);
          setLeadSourceResults([]);
        }
      })();
    }, 220);

    return () => window.clearTimeout(timeoutId);
  }, [leadEditorForm.leadSourceId, leadEditorForm.leadSourceName, selectedLead?.id]);

  useEffect(() => {
    if (!hasPersistedLaneColorsRef.current) {
      hasPersistedLaneColorsRef.current = true;
      return;
    }

    try {
      window.localStorage.setItem(laneColorStorageKey, JSON.stringify(laneColors));
    } catch (error) {
      console.warn("[BoardShell] failed to persist lane colors:", error);
    }
  }, [laneColors]);

  useEffect(() => {
    let isMounted = true;

    async function loadLeads() {
      try {
        const response = await getLeads({ limit: 1000 });

        if (isMounted) {
          setLeads(response.leads);
        }
      } catch (error) {
        console.warn("[BoardShell] failed to load leads:", error);
      }
    }

    void loadLeads();

    return () => {
      isMounted = false;
    };
  }, []);

  async function persistBoard(nextLanes: Lane[]) {
    if (isPersistingBoardRef.current) {
      queuedBoardRef.current = nextLanes;
      return;
    }

    isPersistingBoardRef.current = true;
    let pendingLanes: Lane[] | null = nextLanes;

    try {
      while (pendingLanes) {
        await saveTaskBoard(pendingLanes, activeProjectIdRef.current ?? undefined, intakeRevisionRef.current);
        setBoardMessage(null);

        if (queuedBoardRef.current) {
          pendingLanes = queuedBoardRef.current;
          queuedBoardRef.current = null;
        } else {
          pendingLanes = null;
        }
      }
    } catch (error) {
      queuedBoardRef.current = null;
      console.warn("[BoardShell] failed to save task board:", error);
      setBoardMessage(error instanceof Error ? error.message : "We could not save the task board changes yet.");
    } finally {
      isPersistingBoardRef.current = false;
    }
  }

  function setLanesAndPersist(nextLanes: Lane[]) {
    setLanes(nextLanes);
    void persistBoard(nextLanes);
  }

  function updateLaneColorSettings(laneId: string, patch: Partial<LaneColorSettings>) {
    setLaneColors((current) => ({
      ...current,
      [laneId]: {
        ...(current[laneId] ?? defaultLaneColor),
        ...patch,
      },
    }));
  }

  function resetLaneColorSettings(laneId: string) {
    setLaneColors((current) => {
      const next = { ...current };
      delete next[laneId];
      return next;
    });
  }

  function getLeadName(leadId?: string | null) {
    const lead = leads.find((item) => item.id === leadId);
    return lead ? getFullName(lead) : "";
  }

  function getLeadById(leadId?: string | null) {
    return leads.find((item) => item.id === leadId);
  }

  function getTaskLeadName(task: Task) {
    return getLeadName(task.leadId) || task.leadName || "";
  }

  function formatTaxId(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 9);
    return [digits.slice(0, 3), digits.slice(3, 5), digits.slice(5, 9)].filter(Boolean).join("-");
  }

  async function copyLeadValue(value: string | null | undefined, label: string) {
    if (!value?.trim()) {
      setCopyFeedback(`Add ${label} before copying.`);
      return;
    }

    try {
      await navigator.clipboard.writeText(value.trim());
      setCopyFeedback(`${label} copied.`);
    } catch (error) {
      console.warn("[BoardShell] failed to copy lead value:", error);
      setCopyFeedback(`We could not copy ${label}.`);
    }
  }

  async function openLeadEditor(lead: LeadRecord) {
    setSelectedLead(lead);
    setCopyFeedback(null);
    setPhotoFeedback(null);
    setLeadLogMessage(null);
    setLeadWalletMessage(null);
    setExpandedLeadTaskId(null);
    setLeadTaskDrafts({});
    setLeadEditorForm({
      firstName: lead.firstName ?? "",
      middleName: lead.middleName ?? "",
      lastName: lead.lastName ?? "",
      createdAt: lead.createdAt ? String(lead.createdAt).slice(0, 10) : "",
      leadPhotoDataUrl: lead.leadPhotoDataUrl ?? "",
      dateOfBirth: lead.dateOfBirth ? String(lead.dateOfBirth).slice(0, 10) : "",
      taxId: lead.taxId ?? "",
      spouseFirstName: lead.spouseFirstName ?? "",
      spouseLastName: lead.spouseLastName ?? "",
      spouseDateOfBirth: lead.spouseDateOfBirth ? String(lead.spouseDateOfBirth).slice(0, 10) : "",
      spouseTaxId: lead.spouseTaxId ?? "",
      gender: lead.gender ?? "Male",
      phoneNumber: formatPhoneNumber(lead.phoneNumber),
      email: lead.email ?? "",
      address: lead.address ?? "",
      leadSourceId: lead.leadSourceId ?? "",
      leadSourceName: lead.leadSourceName ?? "",
      source: leadCategoryOptions.includes(lead.source ?? "") ? lead.source ?? "lead" : "lead",
      serviceInterest: lead.serviceInterest ?? "Tax preparation",
      preferredLanguage: lead.preferredLanguage ?? "English",
      notes: lead.notes ?? "",
    });

    try {
      const [companiesResponse, filesResponse, logsResponse, invoicesResponse] = await Promise.all([
        getLeadCompanies(lead.id),
        getLeadFiles(lead.id),
        getLeadLogs(lead.id),
        getLeadInvoices(lead.id),
      ]);

      setLeadEditorCompanies(companiesResponse.companies);
      setLeadEditorFiles(filesResponse.files);
      setLeadEditorLogs(logsResponse.logs);
      setLeadEditorInvoices(invoicesResponse.invoices);
    } catch (error) {
      console.warn("[BoardShell] failed to load lead resources:", error);
      setLeadEditorCompanies([]);
      setLeadEditorFiles([]);
      setLeadEditorLogs([]);
      setLeadEditorInvoices([]);
    }
  }

  async function openEngagementLetter(lead: LeadRecord) {
    setEngagementLead(lead);

    try {
      const response = await getLeadCompanies(lead.id);
      setLeadEditorCompanies(response.companies);
    } catch (error) {
      console.warn("[BoardShell] failed to refresh companies for engagement letter:", error);
      setBoardMessage("We could not refresh this lead's companies. Please try again.");
    }
  }

  async function copyTaxId() {
    if (!leadEditorForm.taxId) {
      setCopyFeedback("Add a Tax ID before copying.");
      return;
    }

    try {
      await navigator.clipboard.writeText(leadEditorForm.taxId);
      setCopyFeedback("Tax ID copied.");
    } catch (error) {
      console.warn("[BoardShell] failed to copy tax id:", error);
      setCopyFeedback("We could not copy the Tax ID.");
    }
  }

  async function handleLeadPhotoChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setPhotoFeedback("Use a JPG or PNG image.");
      return;
    }

    try {
      setPhotoFeedback("Optimizing photo...");
      const compressed = await compressImageFile(file, {
        maxBytes: 300_000,
        maxDimension: 900,
        initialQuality: 0.82,
        minQuality: 0.5,
      });

      setLeadEditorForm((current) => ({ ...current, leadPhotoDataUrl: compressed.dataUrl }));
      setPhotoFeedback(`Lead photo ready (${Math.ceil(compressed.size / 1024)} KB).`);
      event.target.value = "";
    } catch (error) {
      console.warn("[BoardShell] failed to compress lead photo:", error);
      setPhotoFeedback("We could not compress this photo under 300 KB.");
      event.target.value = "";
    }
  }

  async function saveLeadUpdate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedLead) {
      return;
    }

    try {
      const response = await updateLead(selectedLead.id, {
        ...leadEditorForm,
        firstName: leadEditorForm.firstName.trim(),
        middleName: leadEditorForm.middleName?.trim(),
        lastName: leadEditorForm.lastName.trim(),
        createdAt: leadEditorForm.createdAt?.trim() || undefined,
        phoneNumber: leadEditorForm.phoneNumber?.trim() ?? "",
        email: leadEditorForm.email?.trim(),
        address: leadEditorForm.address?.trim(),
        spouseFirstName: leadEditorForm.spouseFirstName?.trim() || undefined,
        spouseLastName: leadEditorForm.spouseLastName?.trim() || undefined,
        spouseDateOfBirth: leadEditorForm.spouseDateOfBirth?.trim() || undefined,
        spouseTaxId: leadEditorForm.spouseTaxId?.trim() || undefined,
        leadSourceId: leadEditorForm.leadSourceId?.trim() || undefined,
        leadSourceName: leadEditorForm.leadSourceName?.trim() || undefined,
      });
      const updatedLeadName = getFullName(response.lead);
      const nextLanes = lanes.map((lane) => ({
        ...lane,
        tasks: lane.tasks.map((task) =>
          task.leadId === response.lead.id
            ? { ...task, leadName: updatedLeadName, leadSearch: updatedLeadName }
            : task
        ),
      }));

      setLeads((current) => current.map((lead) => (lead.id === response.lead.id ? response.lead : lead)));
      setLanesAndPersist(nextLanes);
      setSelectedLead(null);
    } catch (error) {
      console.warn("[BoardShell] failed to update lead:", error);
      setBoardMessage("We could not update this lead right now.");
    }
  }

  function selectLeadSource(lead: LeadRecord) {
    setLeadEditorForm((current) => ({
      ...current,
      leadSourceId: lead.id,
      leadSourceName: getFullName(lead),
    }));
  }

  function removeLeadSource() {
    setLeadEditorForm((current) => ({
      ...current,
      leadSourceId: "",
      leadSourceName: "",
    }));
  }

  function getLeadTaskEntries(leadId: string) {
    return lanes.flatMap((lane) =>
      lane.tasks
        .filter((task) => task.leadId === leadId)
        .map((task) => ({
          laneId: lane.id,
          laneTitle: lane.title,
          task,
        }))
    );
  }

  function toggleLeadTaskEditor(task: Task) {
    setExpandedLeadTaskId((current) => (current === task.id ? null : task.id));
    setLeadTaskDrafts((current) => ({
      ...current,
      [task.id]: current[task.id] ?? {
        notes: task.notes,
        status: normalizeTaskStatus(task.status),
        walletItems: toWalletDraftItems(task.walletItems),
        installments: toInstallmentDrafts(task.installments),
      },
    }));
  }

  function updateLeadTaskDraft(
    taskId: string,
    patch: Partial<{ notes: string; status: TaskStatus; walletItems: WalletDraftItem[]; installments: TaskInstallmentDraft[] }>
  ) {
    setLeadTaskDrafts((current) => ({
      ...current,
      [taskId]: {
        ...(current[taskId] ?? {
          notes: "",
          status: "todo",
          walletItems: defaultWalletItems.map((item) => ({ ...item })),
          installments: [],
        }),
        ...patch,
      },
    }));
  }

  function updateLeadTaskWalletItem(
    taskId: string,
    itemId: string,
    field: keyof Omit<WalletDraftItem, "id">,
    value: string
  ) {
    setLeadTaskDrafts((current) => {
      const draft = current[taskId] ?? {
        notes: "",
        status: "in_progress" as TaskStatus,
        walletItems: defaultWalletItems.map((item) => ({ ...item })),
        installments: [],
      };

      return {
        ...current,
        [taskId]: {
          ...draft,
          walletItems: draft.walletItems.map((item) => (item.id === itemId ? { ...item, [field]: value } : item)),
        },
      };
    });
  }

  function addLeadTaskWalletItem(taskId: string) {
    setLeadTaskDrafts((current) => {
      const draft = current[taskId] ?? {
        notes: "",
        status: "in_progress" as TaskStatus,
        walletItems: defaultWalletItems.map((item) => ({ ...item })),
        installments: [],
      };

      return {
        ...current,
        [taskId]: {
          ...draft,
          walletItems: [
            ...draft.walletItems,
            { id: `wallet-${crypto.randomUUID()}`, description: "", cost: "", revenue: "" },
          ],
        },
      };
    });
  }

  function removeLeadTaskWalletItem(taskId: string, itemId: string) {
    setLeadTaskDrafts((current) => {
      const draft = current[taskId] ?? {
        notes: "",
        status: "in_progress" as TaskStatus,
        walletItems: defaultWalletItems.map((item) => ({ ...item })),
        installments: [],
      };
      const nextWalletItems = draft.walletItems.filter((item) => item.id !== itemId);

      return {
        ...current,
        [taskId]: {
          ...draft,
          walletItems:
            nextWalletItems.length > 0
              ? nextWalletItems
              : [{ id: "wallet-primary", description: "", cost: "", revenue: "" }],
        },
      };
    });
  }

  function updateLeadTaskInstallment(taskId: string, installmentId: string, patch: Partial<TaskInstallmentDraft>) {
    setLeadTaskDrafts((current) => {
      const draft = current[taskId] ?? {
        notes: "",
        status: "in_progress" as TaskStatus,
        walletItems: defaultWalletItems.map((item) => ({ ...item })),
        installments: [],
      };

      return {
        ...current,
        [taskId]: {
          ...draft,
          installments: draft.installments.map((item) => item.id === installmentId ? { ...item, ...patch } : item),
        },
      };
    });
  }

  function addLeadTaskInstallment(taskId: string) {
    setLeadTaskDrafts((current) => {
      const draft = current[taskId] ?? {
        notes: "",
        status: "in_progress" as TaskStatus,
        walletItems: defaultWalletItems.map((item) => ({ ...item })),
        installments: [],
      };

      return {
        ...current,
        [taskId]: {
          ...draft,
          installments: [
            ...draft.installments,
            { id: `installment-${crypto.randomUUID()}`, amount: "", dueDate: "", status: "pending" as const, paidAt: null },
          ],
        },
      };
    });
  }

  function removeLeadTaskInstallment(taskId: string, installmentId: string) {
    setLeadTaskDrafts((current) => {
      const draft = current[taskId];
      return draft ? { ...current, [taskId]: { ...draft, installments: draft.installments.filter((item) => item.id !== installmentId) } } : current;
    });
  }

  function toggleLeadTaskInstallmentPaid(taskId: string, installmentId: string) {
    const installment = leadTaskDrafts[taskId]?.installments.find((item) => item.id === installmentId);
    if (!installment) return;
    updateLeadTaskInstallment(taskId, installmentId, {
      status: installment.status === "paid" ? "pending" : "paid",
      paidAt: installment.status === "paid" ? null : new Date().toISOString(),
    });
  }

  function saveLeadTaskUpdate(laneId: string, taskId: string) {
    const draft = leadTaskDrafts[taskId];

    if (!draft) {
      return;
    }

    const nextLanes = lanes.map((lane) =>
      lane.id === laneId
        ? {
            ...lane,
            tasks: lane.tasks.map((task) =>
              task.id === taskId
                ? {
                    ...task,
                    notes: draft.notes.trim(),
                    status: draft.status,
                    walletItems: toWalletItems(draft.walletItems, task.title),
                    installments: toInstallments(draft.installments),
                  }
                : task
            ),
          }
        : lane
    );

    setLanesAndPersist(nextLanes);
    setExpandedLeadTaskId(null);
  }

  async function addLeadLog() {
    if (!selectedLead) {
      return;
    }

    setLeadLogMessage(null);

    try {
      const response = await createLeadLog(selectedLead.id, {
        title: "New log",
        description: "",
      });

      setLeadEditorLogs((current) => [response.log, ...current]);
      setCollapsedLogs((current) => ({ ...current, [response.log.id]: true }));
    } catch (error) {
      console.warn("[BoardShell] failed to create lead log:", error);
      setLeadLogMessage("We could not create this log yet.");
    }
  }

  async function updateLeadLogDraft(logId: string, patch: Partial<LeadLogRecord>) {
    setLeadLogMessage(null);
    const nextLogs = leadEditorLogs.map((log) => (log.id === logId ? { ...log, ...patch } : log));
    setLeadEditorLogs(nextLogs);

    if (!selectedLead) {
      return;
    }

    const nextLog = nextLogs.find((log) => log.id === logId);

    if (!nextLog) {
      return;
    }

    try {
      const response = await updateLeadLog(selectedLead.id, logId, {
        title: nextLog.title.trim() || "New log",
        description: nextLog.description?.trim() ?? "",
      });
      setLeadEditorLogs((current) => current.map((log) => (log.id === logId ? response.log : log)));
    } catch (error) {
      console.warn("[BoardShell] failed to update lead log:", error);
      setLeadLogMessage("We could not save this log yet.");
    }
  }

  async function removeLeadLog(logId: string) {
    if (!selectedLead) {
      return;
    }

    setLeadLogMessage(null);
    setLeadEditorLogs((current) => current.filter((log) => log.id !== logId));

    try {
      await deleteLeadLog(selectedLead.id, logId);
    } catch (error) {
      console.warn("[BoardShell] failed to delete lead log:", error);
      setLeadLogMessage("We could not delete this log yet.");
    }
  }

  async function addLeadInvoice() {
    if (!selectedLead) {
      return;
    }

    setLeadWalletMessage(null);
    const linkedTasks = getLeadTaskEntries(selectedLead.id)
      .filter(({ task }) => task.status !== "done")
      .map(({ task }) => task.id);
    const suggestedAmount = getLeadTaskEntries(selectedLead.id)
      .filter(({ task }) => task.status !== "done")
      .reduce((sum, { task }) => {
        const revenue = (task.walletItems ?? []).reduce((walletSum, item) => walletSum + parseMoney(String(item.revenue)), 0);
        return sum + revenue;
      }, 0);

    try {
      const response = await createLeadInvoice(selectedLead.id, {
        title: `${getFullName(selectedLead) || "Lead"} invoice ${leadEditorInvoices.length + 1}`,
        amount: suggestedAmount,
        status: "pending",
        issuedAt: new Date().toISOString().slice(0, 10),
        dueDate: "",
        notes: "",
        sourceTaskIds: linkedTasks,
      });
      setLeadEditorInvoices((current) => [response.invoice, ...current]);
    } catch (error) {
      console.warn("[BoardShell] failed to create invoice:", error);
      setLeadWalletMessage(error instanceof Error ? error.message : "We could not create this invoice yet.");
    }
  }

  async function updateInvoiceDraft(invoiceId: string, patch: Partial<LeadInvoiceRecord>) {
    if (!selectedLead) {
      return;
    }

    setLeadWalletMessage(null);
    const nextInvoices = leadEditorInvoices.map((invoice) =>
      invoice.id === invoiceId ? { ...invoice, ...patch } : invoice
    );
    setLeadEditorInvoices(nextInvoices);

    const nextInvoice = nextInvoices.find((invoice) => invoice.id === invoiceId);

    if (!nextInvoice) {
      return;
    }

    try {
      const response = await updateLeadInvoice(selectedLead.id, invoiceId, {
        title: nextInvoice.title.trim() || "Invoice",
        amount: Number(nextInvoice.amount ?? 0),
        status: nextInvoice.status,
        dueDate: nextInvoice.dueDate ?? "",
        issuedAt: nextInvoice.issuedAt ?? "",
        notes: nextInvoice.notes ?? "",
        sourceTaskIds: nextInvoice.sourceTaskIds ?? [],
      });
      setLeadEditorInvoices((current) =>
        current.map((invoice) =>
          invoice.id === invoiceId ? { ...response.invoice, installments: invoice.installments } : invoice
        )
      );
    } catch (error) {
      console.warn("[BoardShell] failed to update invoice:", error);
      setLeadWalletMessage(error instanceof Error ? error.message : "We could not save this invoice yet.");
    }
  }

  async function removeInvoice(invoiceId: string) {
    if (!selectedLead) {
      return;
    }

    setLeadWalletMessage(null);
    setLeadEditorInvoices((current) => current.filter((invoice) => invoice.id !== invoiceId));

    try {
      await deleteLeadInvoice(selectedLead.id, invoiceId);
    } catch (error) {
      console.warn("[BoardShell] failed to delete invoice:", error);
      setLeadWalletMessage(error instanceof Error ? error.message : "We could not delete this invoice yet.");
    }
  }

  async function addInstallment(invoiceId: string) {
    if (!selectedLead) {
      return;
    }

    setLeadWalletMessage(null);
    const invoice = leadEditorInvoices.find((item) => item.id === invoiceId);

    if (!invoice) {
      return;
    }

    try {
      const response = await createLeadInstallment(selectedLead.id, invoiceId, {
        amount: Number(invoice.amount ?? 0),
        dueDate: invoice.dueDate ?? "",
        status: "pending",
      });
      setLeadEditorInvoices((current) =>
        current.map((item) =>
          item.id === invoiceId ? { ...item, installments: [...item.installments, response.installment] } : item
        )
      );
    } catch (error) {
      console.warn("[BoardShell] failed to create installment:", error);
      setLeadWalletMessage(error instanceof Error ? error.message : "We could not create this installment yet.");
    }
  }

  async function updateInstallmentDraft(
    invoiceId: string,
    installmentId: string,
    patch: Partial<LeadInstallmentRecord>
  ) {
    if (!selectedLead) {
      return;
    }

    setLeadWalletMessage(null);
    const nextInvoices = leadEditorInvoices.map((invoice) =>
      invoice.id === invoiceId
        ? {
            ...invoice,
            installments: invoice.installments.map((installment) =>
              installment.id === installmentId ? { ...installment, ...patch } : installment
            ),
          }
        : invoice
    );
    setLeadEditorInvoices(nextInvoices);

    const nextInvoice = nextInvoices.find((invoice) => invoice.id === invoiceId);
    const nextInstallment = nextInvoice?.installments.find((installment) => installment.id === installmentId);

    if (!nextInstallment) {
      return;
    }

    try {
      const response = await updateLeadInstallment(selectedLead.id, invoiceId, installmentId, {
        amount: Number(nextInstallment.amount ?? 0),
        dueDate: nextInstallment.dueDate ?? "",
        status: nextInstallment.status,
        paidAt: nextInstallment.paidAt ?? "",
        paymentMethod: nextInstallment.paymentMethod ?? "",
        notes: nextInstallment.notes ?? "",
      });
      setLeadEditorInvoices((current) =>
        current.map((invoice) =>
          invoice.id === invoiceId
            ? {
                ...invoice,
                installments: invoice.installments.map((installment) =>
                  installment.id === installmentId ? response.installment : installment
                ),
              }
            : invoice
        )
      );
    } catch (error) {
      console.warn("[BoardShell] failed to update installment:", error);
      setLeadWalletMessage(error instanceof Error ? error.message : "We could not save this installment yet.");
    }
  }

  async function removeInstallment(invoiceId: string, installmentId: string) {
    if (!selectedLead) {
      return;
    }

    setLeadWalletMessage(null);
    setLeadEditorInvoices((current) =>
      current.map((invoice) =>
        invoice.id === invoiceId
          ? {
              ...invoice,
              installments: invoice.installments.filter((installment) => installment.id !== installmentId),
            }
          : invoice
      )
    );

    try {
      await deleteLeadInstallment(selectedLead.id, invoiceId, installmentId);
    } catch (error) {
      console.warn("[BoardShell] failed to delete installment:", error);
      setLeadWalletMessage(error instanceof Error ? error.message : "We could not delete this installment yet.");
    }
  }

  function getLeadSearchResults(search: string) {
    const normalized = search.trim().toLowerCase();

    if (normalized.length < 6) {
      return [];
    }

    return leads
      .filter((lead) => {
        const leadName = getFullName(lead).toLowerCase();
        const phone = lead.phoneNumber.replace(/\D/g, "");
        const queryPhone = normalized.replace(/\D/g, "");

        return leadName.includes(normalized) || Boolean(queryPhone && phone.includes(queryPhone));
      })
      .slice(0, 5);
  }

  function getTaskTitleSearchResults(search: string) {
    const normalized = search.trim().toLowerCase();

    if (normalized.length < 4) {
      return [];
    }

    const titles = new Map<string, { title: string; count: number }>();

    for (const lane of lanes) {
      for (const task of lane.tasks) {
        const title = task.title.trim();

        if (!title || !title.toLowerCase().includes(normalized)) {
          continue;
        }

        const titleKey = title.toLowerCase();
        const current = titles.get(titleKey);
        titles.set(titleKey, {
          title,
          count: (current?.count ?? 0) + 1,
        });
      }
    }

    return Array.from(titles.values()).slice(0, 6);
  }

  function selectTaskTitleForDraft(laneId: string, title: string) {
    setLaneDrafts((current) => ({
      ...current,
      [laneId]: {
        ...(current[laneId] ?? emptyTaskDraft),
        title,
        titleWasSelected: true,
      },
    }));
  }

  function removeTaskTitleFromDraft(laneId: string) {
    setLaneDrafts((current) => ({
      ...current,
      [laneId]: {
        ...(current[laneId] ?? emptyTaskDraft),
        title: "",
        titleWasSelected: false,
      },
    }));
  }

  function addLane() {
    const title = newLaneTitle.trim();
    if (!title) return;

    const nextLanes = [
      ...lanes,
      {
        id: `lane-${crypto.randomUUID()}`,
        title,
        tasks: [],
      },
    ];

    setLanesAndPersist(nextLanes);
    setNewLaneTitle("");
  }

  function updateLaneTitle(laneId: string, title: string) {
    setLanes((current) => current.map((lane) => (lane.id === laneId ? { ...lane, title } : lane)));
  }

  function commitLaneTitle(laneId: string, title: string) {
    const nextLanes = lanes.map((lane) =>
      lane.id === laneId ? { ...lane, title: title.trim() || "Untitled lane" } : lane
    );

    setLanesAndPersist(nextLanes);
  }

  function deleteLane(laneId: string) {
    const nextLanes = lanes.filter((lane) => lane.id !== laneId);

    setLanesAndPersist(nextLanes);
    setLaneDrafts((current) => {
      const next = { ...current };
      delete next[laneId];
      return next;
    });
    setActiveTaskModalLaneId((current) => (current === laneId ? null : current));
  }

  function updateLaneDraft(laneId: string, field: keyof DraftTask, value: string) {
    setLaneDrafts((current) => ({
      ...current,
      [laneId]: {
        ...(current[laneId] ?? emptyTaskDraft),
        [field]: value,
        ...(field === "title" ? { titleWasSelected: false } : null),
        ...(field === "leadSearch" ? { leadId: "" } : null),
      },
    }));
  }

  function attachLeadToDraft(laneId: string, lead: LeadRecord) {
    setLaneDrafts((current) => ({
      ...current,
      [laneId]: {
        ...(current[laneId] ?? emptyTaskDraft),
        leadId: lead.id,
        leadSearch: getFullName(lead),
      },
    }));
  }

  function removeLeadFromDraft(laneId: string) {
    setLaneDrafts((current) => ({
      ...current,
      [laneId]: {
        ...(current[laneId] ?? emptyTaskDraft),
        leadId: "",
        leadSearch: "",
      },
    }));
  }

  function updateDraftWalletItem(
    laneId: string,
    itemId: string,
    field: keyof Omit<WalletDraftItem, "id">,
    value: string
  ) {
    setLaneDrafts((current) => {
      const draft = current[laneId] ?? emptyTaskDraft;

      return {
        ...current,
        [laneId]: {
          ...draft,
          walletItems: draft.walletItems.map((item) =>
            item.id === itemId ? { ...item, [field]: value } : item
          ),
        },
      };
    });
  }

  function addDraftWalletItem(laneId: string) {
    setLaneDrafts((current) => {
      const draft = current[laneId] ?? emptyTaskDraft;

      return {
        ...current,
        [laneId]: {
          ...draft,
          walletItems: [
            ...draft.walletItems,
            { id: `wallet-${crypto.randomUUID()}`, description: "", cost: "", revenue: "" },
          ],
        },
      };
    });
  }

  function removeDraftWalletItem(laneId: string, itemId: string) {
    setLaneDrafts((current) => {
      const draft = current[laneId] ?? emptyTaskDraft;
      const nextWalletItems = draft.walletItems.filter((item) => item.id !== itemId);

      return {
        ...current,
        [laneId]: {
          ...draft,
          walletItems:
            nextWalletItems.length > 0
              ? nextWalletItems
              : [{ id: "wallet-primary", description: "", cost: "", revenue: "" }],
        },
      };
    });
  }

  function updateDraftInstallment(laneId: string, installmentId: string, patch: Partial<TaskInstallmentDraft>) {
    setLaneDrafts((current) => {
      const draft = current[laneId] ?? emptyTaskDraft;
      return {
        ...current,
        [laneId]: {
          ...draft,
          installments: draft.installments.map((item) => item.id === installmentId ? { ...item, ...patch } : item),
        },
      };
    });
  }

  function addDraftInstallment(laneId: string) {
    setLaneDrafts((current) => {
      const draft = current[laneId] ?? emptyTaskDraft;
      return {
        ...current,
        [laneId]: {
          ...draft,
          installments: [
            ...draft.installments,
            { id: `installment-${crypto.randomUUID()}`, amount: "", dueDate: "", status: "pending", paidAt: null },
          ],
        },
      };
    });
  }

  function removeDraftInstallment(laneId: string, installmentId: string) {
    setLaneDrafts((current) => {
      const draft = current[laneId] ?? emptyTaskDraft;
      return { ...current, [laneId]: { ...draft, installments: draft.installments.filter((item) => item.id !== installmentId) } };
    });
  }

  function toggleDraftInstallmentPaid(laneId: string, installmentId: string) {
    const installment = laneDrafts[laneId]?.installments.find((item) => item.id === installmentId);
    if (!installment) return;
    updateDraftInstallment(laneId, installmentId, {
      status: installment.status === "paid" ? "pending" : "paid",
      paidAt: installment.status === "paid" ? null : new Date().toISOString(),
    });
  }

  async function createLeadForDraft(laneId: string) {
    const draft = laneDrafts[laneId] ?? emptyTaskDraft;
    const { firstName, lastName } = splitLeadName(draft.newLeadName);
    const phoneNumber = draft.newLeadPhone.trim();

    if (!firstName) {
      return;
    }

    setLaneDrafts((current) => ({
      ...current,
      [laneId]: {
        ...(current[laneId] ?? emptyTaskDraft),
        isCreatingLead: true,
      },
    }));

    try {
      const response = await createLeadRequest({
        firstName,
        lastName,
        phoneNumber,
        createdAt: getTodayDate(),
      });
      const lead = response.lead as LeadRecord;
      const leadName = getFullName(lead);

      setLeads((current) => [lead, ...current]);
      setLaneDrafts((current) => ({
        ...current,
        [laneId]: {
          ...(current[laneId] ?? emptyTaskDraft),
          leadId: lead.id,
          leadSearch: leadName,
          newLeadName: "",
          newLeadPhone: "",
          isCreatingLead: false,
        },
      }));
    } catch (error) {
      console.warn("[BoardShell] failed to create lead from task modal:", error);
      setBoardMessage("We could not create this lead yet.");
      setLaneDrafts((current) => ({
        ...current,
        [laneId]: {
          ...(current[laneId] ?? emptyTaskDraft),
          isCreatingLead: false,
        },
      }));
    }
  }

  function openTaskModal(laneId: string) {
    setLaneDrafts((current) => ({
      ...current,
      [laneId]: current[laneId] ?? emptyTaskDraft,
    }));
    setActiveTaskModalLaneId(laneId);
  }

  function closeTaskModal() {
    setActiveTaskModalLaneId(null);
    onEmbeddedClose?.();
  }

  function switchEmbeddedLane(laneId: string) {
    if (!activeTaskModalLaneId || laneId === activeTaskModalLaneId) return;
    const currentDraft = laneDrafts[activeTaskModalLaneId] ?? emptyTaskDraft;
    setLaneDrafts((current) => ({ ...current, [laneId]: { ...currentDraft } }));
    setActiveTaskModalLaneId(laneId);
  }

  function closeTaskEditModal() {
    setEditingTask(null);
    if (embeddedTaskId) onEmbeddedClose?.();
  }

  function updateEditingWalletItem(
    itemId: string,
    field: keyof Omit<WalletDraftItem, "id">,
    value: string
  ) {
    setEditingTask((current) =>
      current
        ? {
            ...current,
            walletItems: current.walletItems.map((item) =>
              item.id === itemId ? { ...item, [field]: value } : item
            ),
          }
        : current
    );
  }

  function addEditingWalletItem() {
    setEditingTask((current) =>
      current
        ? {
            ...current,
            walletItems: [
              ...current.walletItems,
              { id: `wallet-${crypto.randomUUID()}`, description: "", cost: "", revenue: "" },
            ],
          }
        : current
    );
  }

  function removeEditingWalletItem(itemId: string) {
    setEditingTask((current) => {
      if (!current) {
        return current;
      }

      const nextWalletItems = current.walletItems.filter((item) => item.id !== itemId);

      return {
        ...current,
        walletItems:
          nextWalletItems.length > 0
            ? nextWalletItems
            : [{ id: "wallet-primary", description: "", cost: "", revenue: "" }],
      };
    });
  }

  function updateEditingInstallment(installmentId: string, patch: Partial<TaskInstallmentDraft>) {
    setEditingTask((current) => current ? {
      ...current,
      installments: current.installments.map((item) => item.id === installmentId ? { ...item, ...patch } : item),
    } : current);
  }

  function addEditingInstallment() {
    setEditingTask((current) => current ? {
      ...current,
      installments: [
        ...current.installments,
        { id: `installment-${crypto.randomUUID()}`, amount: "", dueDate: "", status: "pending", paidAt: null },
      ],
    } : current);
  }

  function removeEditingInstallment(installmentId: string) {
    setEditingTask((current) => current ? {
      ...current,
      installments: current.installments.filter((item) => item.id !== installmentId),
    } : current);
  }

  function toggleEditingInstallmentPaid(installmentId: string) {
    const installment = editingTask?.installments.find((item) => item.id === installmentId);
    if (!installment) return;
    updateEditingInstallment(installmentId, {
      status: installment.status === "paid" ? "pending" : "paid",
      paidAt: installment.status === "paid" ? null : new Date().toISOString(),
    });
  }

  function attachLeadToEditing(lead: LeadRecord) {
    setEditingTask((current) =>
      current
        ? {
            ...current,
            leadId: lead.id,
            leadSearch: getFullName(lead),
          }
        : current
    );
  }

  function removeLeadFromEditing() {
    setEditingTask((current) =>
      current
        ? {
            ...current,
            leadId: "",
            leadSearch: "",
          }
        : current
    );
  }

  function openTaskSearch(laneId: string) {
    setActiveTaskSearchLaneId(laneId);
    setTaskSearchQuery("");
    setTaskSearchStatus("all");
    setSelectedTaskIds([]);
  }

  function closeTaskSearch() {
    setActiveTaskSearchLaneId(null);
    setTaskSearchQuery("");
    setTaskSearchStatus("all");
    setSelectedTaskIds([]);
  }

  function addTask(laneId: string) {
    const draft = laneDrafts[laneId] ?? emptyTaskDraft;
    const title = draft.title.trim();
    const notes = draft.notes.trim();
    const leadName = getLeadName(draft.leadId);
    const walletItems = toWalletItems(draft.walletItems, title);

    if (!title) return;
    if (draft.leadSearch.trim() && !draft.leadId) return;

    const newTask: Task = {
      id: `task-${crypto.randomUUID()}`,
      title,
      createdAt: new Date().toISOString(),
      sortOrder: null,
      notes,
      leadId: draft.leadId || null,
      leadSearch: leadName || "",
      leadName: leadName || null,
      status: draft.status,
      includeInFinancialHealth: draft.includeInFinancialHealth,
      createdBy: auth.user?.id ? {
        id: auth.user.id,
        firstName: auth.user.firstName,
        lastName: auth.user.lastName,
        whatsappColor: auth.user.whatsappColor,
      } : null,
      walletItems,
      installments: toInstallments(draft.installments),
    };
    const nextLanes = lanes.map((lane) =>
      lane.id === laneId
        ? {
            ...lane,
            tasks: [newTask, ...lane.tasks],
          }
        : lane
    );

    setLanesAndPersist(nextLanes);
    setLaneDrafts((current) => ({
      ...current,
      [laneId]: emptyTaskDraft,
    }));
    setActiveTaskModalLaneId(null);
    onEmbeddedCreated?.(newTask);
    onEmbeddedClose?.();
  }

  function startEditingTask(laneId: string, taskId: string) {
    const lane = lanes.find((item) => item.id === laneId);
    const task = lane?.tasks.find((item) => item.id === taskId);
    if (!task) return;

    setEditingTask({
      laneId,
      taskId,
      title: task.title,
      createdAt: task.createdAt ? String(task.createdAt).slice(0, 10) : getTodayDate(),
      notes: task.notes,
      leadId: task.leadId,
      leadSearch: getTaskLeadName(task),
      status: normalizeTaskStatus(task.status),
      includeInFinancialHealth: task.includeInFinancialHealth !== false,
      createdById: task.createdBy?.id ?? "",
      walletItems: toWalletDraftItems(task.walletItems),
      installments: toInstallmentDrafts(task.installments),
    });
  }

  async function saveTaskEdit() {
    if (!editingTask?.title.trim()) return;

    const nextLanes = lanes.map((item) =>
      item.id === editingTask.laneId
        ? {
            ...item,
            tasks: item.tasks.map((taskItem) =>
              taskItem.id === editingTask.taskId
                ? {
                    ...taskItem,
                    title: editingTask.title.trim(),
                    createdAt: editingTask.createdAt || getTodayDate(),
                    notes: editingTask.notes.trim(),
                    leadId: editingTask.leadId || null,
                    leadName: editingTask.leadId ? getLeadName(editingTask.leadId) || editingTask.leadSearch : null,
                    status: editingTask.status,
                    includeInFinancialHealth: editingTask.includeInFinancialHealth,
                    createdBy: workspaceUsers.find((user) => user.id === editingTask.createdById) ?? taskItem.createdBy,
                    walletItems: toWalletItems(editingTask.walletItems, editingTask.title.trim()),
                    installments: toInstallments(editingTask.installments),
                  }
                : taskItem
            ),
          }
        : item
    );

    setLanes(nextLanes);
    if (embeddedTaskId) {
      await persistBoard(nextLanes);
    } else {
      void persistBoard(nextLanes);
    }
    setEditingTask(null);
    if (embeddedTaskId) onEmbeddedClose?.();
  }

  function deleteTask(laneId: string, taskId: string) {
    if (!window.confirm("Tem certeza de que deseja deletar este card?")) {
      return;
    }

    const nextLanes = lanes.map((lane) =>
      lane.id === laneId ? { ...lane, tasks: lane.tasks.filter((task) => task.id !== taskId) } : lane
    );

    setLanesAndPersist(nextLanes);
  }

  function changeTaskStatus(laneId: string, taskId: string, status: TaskStatus) {
    const sourceLane = lanes.find((lane) => lane.id === laneId);
    const sourceTask = sourceLane?.tasks.find((task) => task.id === taskId);

    if (!sourceLane || !sourceTask) {
      return;
    }

    const doneLane = lanes.find((lane) => isDoneLaneTitle(lane.title));
    const reopenedLane =
      lanes.find((lane) => lane.id !== laneId && !isDoneLaneTitle(lane.title)) ??
      lanes.find((lane) => !isDoneLaneTitle(lane.title));

    if (status === "done" && doneLane && doneLane.id !== laneId) {
      const nextLanes = lanes.map((lane) => {
        if (lane.id === laneId) {
          return {
            ...lane,
            tasks: lane.tasks.filter((task) => task.id !== taskId),
          };
        }

        if (lane.id === doneLane.id) {
          return {
            ...lane,
            tasks: [...lane.tasks, { ...sourceTask, status: "done" as TaskStatus, hidden: false }],
          };
        }

        return lane;
      });

      setLanesAndPersist(nextLanes);
      return;
    }

    if (status === "in_progress" && isDoneLaneTitle(sourceLane.title) && reopenedLane && reopenedLane.id !== laneId) {
      const nextLanes = lanes.map((lane) => {
        if (lane.id === laneId) {
          return {
            ...lane,
            tasks: lane.tasks.filter((task) => task.id !== taskId),
          };
        }

        if (lane.id === reopenedLane.id) {
          return {
            ...lane,
            tasks: [...lane.tasks, { ...sourceTask, status: "in_progress" as TaskStatus, hidden: false }],
          };
        }

        return lane;
      });

      setLanesAndPersist(nextLanes);
      return;
    }

    const nextLanes = lanes.map((lane) =>
      lane.id === laneId
        ? {
            ...lane,
            tasks: lane.tasks.map((task) =>
              task.id === taskId ? { ...task, status, hidden: status === "done" ? task.hidden : false } : task
            ),
          }
        : lane
    );

    setLanesAndPersist(nextLanes);
  }

  function hideTask(laneId: string, taskId: string) {
    const nextLanes = lanes.map((lane) =>
      lane.id === laneId
        ? {
            ...lane,
            tasks: lane.tasks.map((task) => (task.id === taskId ? { ...task, hidden: true } : task)),
          }
        : lane
    );

    setLanesAndPersist(nextLanes);
  }

  function getTaskSearchResults() {
    const normalizedQuery = taskSearchQuery.trim().toLowerCase();

    return lanes
      .flatMap((lane) =>
        lane.tasks.map((task) => ({
          laneId: lane.id,
          laneTitle: lane.title,
          leadName: getTaskLeadName(task),
          task,
        }))
      )
      .filter(({ leadName, task }) => {
        const matchesStatus = taskSearchStatus === "all" || task.status === taskSearchStatus;

        if (!normalizedQuery) {
          return matchesStatus;
        }

        const searchableText = [task.title, task.notes, leadName].filter(Boolean).join(" ").toLowerCase();
        return matchesStatus && searchableText.includes(normalizedQuery);
      });
  }

  function toggleTaskSelection(taskId: string) {
    setSelectedTaskIds((current) =>
      current.includes(taskId) ? current.filter((id) => id !== taskId) : [...current, taskId]
    );
  }

  function selectAllTaskResults() {
    setSelectedTaskIds(getTaskSearchResults().map((result) => result.task.id));
  }

  function moveSelectedTasksToLane() {
    if (!activeTaskSearchLaneId || selectedTaskIds.length === 0) {
      return;
    }

    const selectedIdSet = new Set(selectedTaskIds);
    const selectedTasks = lanes.flatMap((lane) =>
      lane.tasks
        .filter((task) => selectedIdSet.has(task.id))
        .map((task) => ({
          ...task,
          hidden: false,
        }))
    );
    const withoutSelectedTasks = lanes.map((lane) => ({
      ...lane,
      tasks: lane.tasks.filter((task) => !selectedIdSet.has(task.id)),
    }));
    const nextLanes = withoutSelectedTasks.map((lane) =>
      lane.id === activeTaskSearchLaneId
        ? {
            ...lane,
            tasks: [...lane.tasks, ...selectedTasks],
          }
        : lane
    );

    setLanesAndPersist(nextLanes);
    closeTaskSearch();
  }

  function moveTask(targetLaneId: string, targetIndex?: number) {
    if (!draggedTask) return;

    const sourceLane = lanes.find((lane) => lane.id === draggedTask.laneId);
    const sourceTask = sourceLane?.tasks.find((task) => task.id === draggedTask.taskId);
    const targetLane = lanes.find((lane) => lane.id === targetLaneId);
    if (!sourceLane || !sourceTask || !targetLane) return;

    const withoutTask = lanes.map((lane) =>
      lane.id === draggedTask.laneId
        ? { ...lane, tasks: lane.tasks.filter((task) => task.id !== draggedTask.taskId) }
        : lane
    );

    const nextLanes = withoutTask.map((lane) => {
      if (lane.id !== targetLaneId) return lane;

      const nextTasks = [...lane.tasks];
      const insertionIndex = targetIndex ?? nextTasks.length;
      nextTasks.splice(insertionIndex, 0, {
        ...sourceTask,
        status: (isDoneLaneTitle(targetLane.title) ? "done" : "in_progress") as TaskStatus,
        hidden: false,
      });
      return { ...lane, tasks: nextTasks };
    });

    setLanesAndPersist(nextLanes);
    setDraggedTask(null);
  }

  function reorderLane(targetLaneId: string) {
    if (!draggedLaneId || draggedLaneId === targetLaneId) return;

    const startIndex = lanes.findIndex((lane) => lane.id === draggedLaneId);
    const endIndex = lanes.findIndex((lane) => lane.id === targetLaneId);
    if (startIndex === -1 || endIndex === -1) return;

    setLanesAndPersist(reorder(lanes, startIndex, endIndex));
    setDraggedLaneId(null);
  }

  function reorderTaskWithinLane(laneId: string, taskId: string) {
    if (!draggedTask || draggedTask.laneId !== laneId || draggedTask.taskId === taskId) return;

    const nextLanes = lanes.map((lane) => {
      if (lane.id !== laneId) return lane;

      const startIndex = lane.tasks.findIndex((task) => task.id === draggedTask.taskId);
      const endIndex = lane.tasks.findIndex((task) => task.id === taskId);
      if (startIndex === -1 || endIndex === -1) return lane;

      return {
        ...lane,
        tasks: reorder(lane.tasks, startIndex, endIndex),
      };
    });

    setLanesAndPersist(nextLanes);
  }

  function renderWalletEditor({
    items,
    title,
    onUpdate,
    onAdd,
    onRemove,
  }: {
    items: WalletDraftItem[];
    title: string;
    onUpdate: (itemId: string, field: keyof Omit<WalletDraftItem, "id">, value: string) => void;
    onAdd: () => void;
    onRemove: (itemId: string) => void;
  }) {
    const totals = getWalletTotals(items);

    return (
      <section className={styles.walletPanel}>
        <div className={styles.walletHeader}>
          <h3>Wallet</h3>
          <button type="button" onClick={onAdd}>
            + New
          </button>
        </div>

        <div className={styles.walletRows}>
          {items.map((item, index) => (
            <div key={item.id} className={styles.walletRow}>
              <input
                value={item.description || (index === 0 ? title : "")}
                onChange={(event) => onUpdate(item.id, "description", event.target.value)}
                placeholder={index === 0 ? title || "Task name" : "Description"}
              />
              <input
                inputMode="decimal"
                value={item.cost}
                onChange={(event) => onUpdate(item.id, "cost", event.target.value)}
                placeholder="Cost"
              />
              <input
                inputMode="decimal"
                value={item.revenue}
                onChange={(event) => onUpdate(item.id, "revenue", event.target.value)}
                placeholder="Revenue"
              />
              <button type="button" onClick={() => onRemove(item.id)} aria-label="Remove wallet row">
                <X size={13} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>

        <div className={styles.walletTotals}>
          <div>
            <span>Total cost</span>
            <strong>{formatMoney(totals.cost)}</strong>
          </div>
          <div>
            <span>Revenue</span>
            <strong>{formatMoney(totals.revenue)}</strong>
          </div>
          <div>
            <span>Margin</span>
            <strong>{formatMoney(totals.margin)}</strong>
          </div>
          <div>
            <span>Margin %</span>
            <strong>{totals.marginPercent.toFixed(1)}%</strong>
          </div>
        </div>
      </section>
    );
  }

  function renderInstallmentEditor({
    items,
    onAdd,
    onUpdate,
    onRemove,
    onTogglePaid,
  }: {
    items: TaskInstallmentDraft[];
    onAdd: () => void;
    onUpdate: (id: string, patch: Partial<TaskInstallmentDraft>) => void;
    onRemove: (id: string) => void;
    onTogglePaid: (id: string) => void;
  }) {
    const paidCount = items.filter((item) => item.status === "paid").length;
    const paidTotal = items.filter((item) => item.status === "paid").reduce((sum, item) => sum + parseMoney(item.amount), 0);
    const total = items.reduce((sum, item) => sum + parseMoney(item.amount), 0);

    return (
      <section className={styles.installmentPanel}>
        <div className={styles.walletHeader}>
          <div>
            <h3>Installments paid</h3>
            <small>{paidCount}/{items.length} paid · {formatMoney(paidTotal)} of {formatMoney(total)}</small>
          </div>
          <button type="button" onClick={onAdd}>+ New</button>
        </div>
        <div className={styles.installmentEditorRows}>
          {items.map((item, index) => (
            <div key={item.id} className={`${styles.installmentEditorRow} ${item.status === "paid" ? styles.installmentEditorRowPaid : ""}`}>
              <span className={styles.installmentNumber}>{index + 1}</span>
              <input
                inputMode="decimal"
                value={item.amount}
                onChange={(event) => onUpdate(item.id, { amount: event.target.value })}
                placeholder="Amount"
                aria-label={`Installment ${index + 1} amount`}
              />
              <input
                type="date"
                value={item.dueDate}
                onChange={(event) => onUpdate(item.id, { dueDate: event.target.value })}
                aria-label={`Installment ${index + 1} date`}
              />
              <button type="button" className={item.status === "paid" ? styles.installmentPaidButton : styles.installmentPayButton} onClick={() => onTogglePaid(item.id)}>
                {item.status === "paid" ? "Paid" : "Mark paid"}
              </button>
              <button type="button" className={styles.installmentDeleteButton} onClick={() => onRemove(item.id)} aria-label={`Delete installment ${index + 1}`}>
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          {items.length === 0 ? <p className={styles.installmentEmpty}>No installments added yet.</p> : null}
        </div>
      </section>
    );
  }

  return (
    <main
      className={`${styles.page} ${embeddedLaneId || embeddedLeadId || embeddedTaskId ? styles.embeddedPage : ""}`}
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest(`.${styles.taskCard}`)) {
          setSelectedTaskCardId(null);
        }
      }}
    >
      <nav className={styles.globalNav} aria-label="Primary navigation">
        <Link href="/crm" className={styles.dashboardNavButton}>
          <ArrowLeft size={16} aria-hidden="true" />
          Task projects
        </Link>
      </nav>
      <header className={styles.header}>
        <div>
          <p className={styles.boardTitle}>{projects.find((project) => project.id === activeProjectId)?.title ?? "Task project"}</p>
          {isLoadingBoard || boardMessage ? (
            <p className={styles.boardStatus}>{isLoadingBoard ? "Loading saved board..." : boardMessage}</p>
          ) : null}
        </div>

        <div className={styles.headerActions}>
          <Link href="/leads" className={styles.addTaskButton}>
            New lead
          </Link>
          <div className={styles.laneActions}>
            <label htmlFor="new-lane-title">Add workflow lane</label>
            <div className={styles.addLaneBox}>
            <input
              id="new-lane-title"
              value={newLaneTitle}
              onChange={(event) => setNewLaneTitle(event.target.value)}
              placeholder="New lane title"
            />
            <button type="button" onClick={addLane}>
              Create lane
            </button>
            </div>
          </div>
        </div>
      </header>

      <section className={styles.boardViewport}>
        <div className={styles.board}>
          {lanes.map((lane) => (
            <article
              key={lane.id}
              className={styles.lane}
              style={
                laneColors[lane.id]
                  ? {
                      background: hexToRgba(
                        laneColors[lane.id].color,
                        laneColors[lane.id].opacity
                      ),
                    }
                  : undefined
              }
              onDragOver={(event) => {
                if (draggedLaneId) {
                  event.preventDefault();
                }
              }}
              onDrop={(event) => {
                if (!draggedLaneId || draggedTask) {
                  return;
                }

                event.preventDefault();
                reorderLane(lane.id);
              }}
            >
              <div
                className={styles.laneHeader}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => reorderLane(lane.id)}
              >
                <button
                  type="button"
                  className={styles.dragLaneButton}
                  draggable
                  onDragStart={(event) => {
                    event.stopPropagation();
                    event.dataTransfer.effectAllowed = "move";
                    setDraggedTask(null);
                    setDraggedLaneId(lane.id);
                  }}
                  onDragEnd={() => setDraggedLaneId(null)}
                  aria-label={`Move lane ${lane.title}`}
                  title="Drag lane"
                >
                  <GripVertical size={15} strokeWidth={2} aria-hidden="true" />
                </button>
                <input
                  className={styles.laneTitle}
                  value={lane.title}
                  onFocus={() => {
                    isEditingLaneTitleRef.current = true;
                  }}
                  onChange={(event) => updateLaneTitle(lane.id, event.target.value)}
                  onBlur={(event) => {
                    isEditingLaneTitleRef.current = false;
                    commitLaneTitle(lane.id, event.target.value);
                  }}
                />
                <button type="button" className={styles.deleteLaneButton} onClick={() => deleteLane(lane.id)}>
                  <Trash2 size={14} strokeWidth={2} aria-hidden="true" />
                  <span className={styles.srOnly}>Delete lane</span>
                </button>
              </div>
              <div className={styles.laneMetaRow}>
                <span>{lane.tasks.filter((task) => !task.hidden).length} cards</span>
                <div className={styles.laneQuickActions}>
                  <button
                    type="button"
                    className={styles.laneIconButton}
                    onClick={() => setActiveLaneColorId((current) => (current === lane.id ? null : lane.id))}
                    aria-label={`Change lane color for ${lane.title}`}
                  >
                    <Palette size={14} strokeWidth={2} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={styles.laneIconButton}
                    onClick={() => openTaskSearch(lane.id)}
                    aria-label={`Search tasks in ${lane.title}`}
                  >
                    <Search size={14} strokeWidth={2} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={styles.laneIconButton}
                    onClick={() => openTaskModal(lane.id)}
                    aria-label={`Create task in ${lane.title}`}
                  >
                    +
                  </button>
                </div>
              </div>

              {activeLaneColorId === lane.id ? (
                <div className={styles.laneColorPopover}>
                  <label className={styles.laneColorField}>
                    <span>Color</span>
                    <input
                      type="color"
                      value={laneColors[lane.id]?.color ?? defaultLaneColor.color}
                      onChange={(event) => updateLaneColorSettings(lane.id, { color: event.target.value })}
                    />
                  </label>

                  <label className={styles.laneColorField}>
                    <span>Transparency</span>
                    <input
                      type="range"
                      min="0.2"
                      max="1"
                      step="0.05"
                      value={laneColors[lane.id]?.opacity ?? defaultLaneColor.opacity}
                      onChange={(event) =>
                        updateLaneColorSettings(lane.id, { opacity: Number(event.target.value) })
                      }
                    />
                  </label>

                  <div className={styles.laneColorActions}>
                    <button type="button" className={styles.secondaryAction} onClick={() => resetLaneColorSettings(lane.id)}>
                      Reset
                    </button>
                    <button type="button" className={styles.secondaryAction} onClick={() => setActiveLaneColorId(null)}>
                      Close
                    </button>
                  </div>
                </div>
              ) : null}

              <div
                className={styles.taskList}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => moveTask(lane.id)}
              >
                {lane.tasks.filter((task) => !task.hidden).map((task) => {
                    const attachedLead = getLeadById(task.leadId);
                    const attachedLeadName = attachedLead ? getFullName(attachedLead) : task.leadName ?? "";
                    const attachedLeadInitials = getLeadInitials(attachedLeadName) || "L";
                    const creatorName = taskCreatorName(task.createdBy);

                    return (
                      <div
                        key={task.id}
                        className={`${styles.taskCard} ${selectedTaskCardId === task.id ? styles.taskCardSelected : ""}`}
                        draggable
                        onClick={() =>
                          setSelectedTaskCardId((current) => (current === task.id ? null : task.id))
                        }
                        onDragStart={(event) => {
                          event.stopPropagation();
                          event.dataTransfer.effectAllowed = "move";
                          setDraggedLaneId(null);
                          setDraggedTask({ laneId: lane.id, taskId: task.id });
                        }}
                        onDragEnd={() => setDraggedTask(null)}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.stopPropagation();
                          if (draggedTask?.laneId === lane.id) {
                            reorderTaskWithinLane(lane.id, task.id);
                          } else {
                            const targetIndex = lane.tasks.findIndex((item) => item.id === task.id);
                            moveTask(lane.id, targetIndex);
                          }
                        }}
                      >
                        <>
                            <strong className={styles.taskTitle}>{task.title}</strong>
                            {attachedLeadName ? (
                              <div className={styles.attachedLeadCard}>
                                <button
                                  type="button"
                                  className={`${styles.attachedLeadButton} ${styles.attachedLeadMain}`}
                                  onClick={() => {
                                    if (attachedLead) {
                                      void openLeadEditor(attachedLead);
                                    }
                                  }}
                                  disabled={!attachedLead}
                                >
                                  <span className={styles.leadAvatar}>
                                    {attachedLead?.leadPhotoDataUrl ? (
                                      <img src={attachedLead.leadPhotoDataUrl} alt={attachedLeadName} />
                                    ) : (
                                      attachedLeadInitials
                                    )}
                                  </span>
                                  <span className={styles.attachedLeadDetails}>
                                    <strong>{attachedLeadName}</strong>
                                    <small>Attached lead</small>
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  className={styles.taskOverflowButton}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    setOpenTaskMenuId((current) => (current === task.id ? null : task.id));
                                  }}
                                  aria-label="Task options"
                                  title="Task options"
                                >
                                  <MoreVertical size={16} strokeWidth={2.4} aria-hidden="true" />
                                </button>
                                {openTaskMenuId === task.id ? (
                                  <div className={styles.taskOverflowMenu} onClick={(event) => event.stopPropagation()}>
                                    {task.status === "done" ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          hideTask(lane.id, task.id);
                                          setOpenTaskMenuId(null);
                                        }}
                                      >
                                        Hide task
                                      </button>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            ) : null}
                            <div className={styles.taskFooter}>
                              <div className={styles.taskFooterActions}>
                                <button
                                  type="button"
                                  className={styles.taskIconAction}
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    deleteTask(lane.id, task.id);
                                  }}
                                  aria-label="Delete task"
                                  title="Delete task"
                                >
                                  <Trash2 size={12} strokeWidth={2} aria-hidden="true" />
                                </button>
                                <button type="button" className={styles.taskIconAction} onClick={() => startEditingTask(lane.id, task.id)} aria-label="Edit task" title="Edit task">
                                  <Pencil size={12} strokeWidth={2} aria-hidden="true" />
                                </button>
                                <span className={styles.taskCreatorAvatar} style={taskCreatorBadgeStyle(task.createdBy)} title={`Created by ${creatorName}`} aria-label={`Created by ${creatorName}`}>
                                  {taskCreatorInitial(task.createdBy)}
                                </span>
                              </div>
                              <time className={styles.taskCreatedDate} dateTime={task.createdAt ?? undefined}>
                                {formatTaskCreatedDate(task.createdAt)}
                              </time>
                            </div>
                        </>
                      </div>
                    );
                  })}
              </div>
            </article>
          ))}
        </div>
      </section>

      {activeTaskModalLaneId ? (
        <div
          className={styles.modalOverlay}
          data-embedded-task-modal="true"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeTaskModal();
            }
          }}
        >
          <aside className={styles.taskModal} onClick={(event) => event.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <p className={styles.eyebrow}>New task</p>
                <h2>Create task</h2>
              </div>
              <button type="button" className={styles.secondaryAction} onClick={closeTaskModal}>
                Close
              </button>
            </div>

            {embeddedLeadId ? (
              <label className={styles.embeddedLaneSelect}>
                <span>Column</span>
                <select value={activeTaskModalLaneId} onChange={(event) => switchEmbeddedLane(event.target.value)}>
                  {lanes.map((lane) => <option key={lane.id} value={lane.id}>{lane.title}</option>)}
                </select>
              </label>
            ) : null}

            <label>
              <span>New task title</span>
              <div className={styles.taskTitleSearchBox}>
                {laneDrafts[activeTaskModalLaneId]?.titleWasSelected ? (
                  <div className={styles.selectedTitleBox}>
                    <div>
                      <strong>{laneDrafts[activeTaskModalLaneId]?.title}</strong>
                      <span>Selected task title</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeTaskTitleFromDraft(activeTaskModalLaneId)}
                      aria-label="Remove selected task title"
                    >
                      <Trash2 size={14} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      value={laneDrafts[activeTaskModalLaneId]?.title ?? ""}
                      onChange={(event) => updateLaneDraft(activeTaskModalLaneId, "title", event.target.value)}
                      placeholder="New task title"
                    />
                    {getTaskTitleSearchResults(laneDrafts[activeTaskModalLaneId]?.title ?? "").length > 0 ? (
                      <div className={styles.taskTitleSearchResults}>
                        {getTaskTitleSearchResults(laneDrafts[activeTaskModalLaneId]?.title ?? "").map((result) => (
                          <button
                            key={result.title.toLowerCase()}
                            type="button"
                            onClick={() => selectTaskTitleForDraft(activeTaskModalLaneId, result.title)}
                          >
                            <strong>{result.title}</strong>
                            <span>{result.count} existing task{result.count === 1 ? "" : "s"}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </>
                )}
              </div>
              {!laneDrafts[activeTaskModalLaneId]?.leadId ? (
                <div className={styles.createLeadInline}>
                  <div>
                    <strong>Create a new lead</strong>
                    <span>Name is enough. Phone is optional, then attach automatically.</span>
                  </div>
                  <input
                    value={laneDrafts[activeTaskModalLaneId]?.newLeadName ?? ""}
                    onChange={(event) => updateLaneDraft(activeTaskModalLaneId, "newLeadName", event.target.value)}
                    placeholder="Lead name"
                  />
                  <input
                    value={laneDrafts[activeTaskModalLaneId]?.newLeadPhone ?? ""}
                    onChange={(event) => updateLaneDraft(activeTaskModalLaneId, "newLeadPhone", event.target.value)}
                    placeholder="Phone number (optional)"
                  />
                  <button
                    type="button"
                    onClick={() => createLeadForDraft(activeTaskModalLaneId)}
                    disabled={laneDrafts[activeTaskModalLaneId]?.isCreatingLead}
                  >
                    {laneDrafts[activeTaskModalLaneId]?.isCreatingLead ? "Creating..." : "Create lead"}
                  </button>
                </div>
              ) : null}
            </label>

            <label>
              <span>Attach lead</span>
              <div className={styles.leadSearchBox}>
                {laneDrafts[activeTaskModalLaneId]?.leadId ? (
                  <div className={styles.selectedLeadBox}>
                    <div>
                      <strong>{laneDrafts[activeTaskModalLaneId]?.leadSearch}</strong>
                      <span>Selected lead</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeLeadFromDraft(activeTaskModalLaneId)}
                      aria-label="Remove selected lead"
                    >
                      <Trash2 size={14} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      value={laneDrafts[activeTaskModalLaneId]?.leadSearch ?? ""}
                      onChange={(event) => updateLaneDraft(activeTaskModalLaneId, "leadSearch", event.target.value)}
                      placeholder="Type at least 6 letters"
                    />
                    {draftLeadSearchResults.length > 0 ? (
                      <div className={styles.leadSearchResults}>
                        {draftLeadSearchResults.map((lead) => (
                          <button
                            key={lead.id}
                            type="button"
                            onClick={() => attachLeadToDraft(activeTaskModalLaneId, lead)}
                          >
                            <strong>{getFullName(lead)}</strong>
                            <span>{formatPhoneNumber(lead.phoneNumber)}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {(laneDrafts[activeTaskModalLaneId]?.leadSearch ?? "").trim().length >= 3 ? (
                      <small>Select an existing lead from the results.</small>
                    ) : null}
                  </>
                )}
              </div>
            </label>

            <label>
              <span>Task details</span>
              <textarea
                value={laneDrafts[activeTaskModalLaneId]?.notes ?? ""}
                onChange={(event) => updateLaneDraft(activeTaskModalLaneId, "notes", event.target.value)}
                placeholder="Task details"
                rows={4}
              />
            </label>

            <label>
              <span>Created date</span>
              <input
                type="date"
                value={laneDrafts[activeTaskModalLaneId]?.createdAt ?? getTodayDate()}
                onChange={(event) => updateLaneDraft(activeTaskModalLaneId, "createdAt", event.target.value)}
              />
            </label>

            <label>
              <span>Status</span>
              <select
                value={laneDrafts[activeTaskModalLaneId]?.status ?? "todo"}
                onChange={(event) =>
                  updateLaneDraft(
                    activeTaskModalLaneId,
                    "status",
                    event.target.value === "done" ? "done" : event.target.value === "todo" ? "todo" : "in_progress"
                  )
                }
              >
                <option value="todo">TODO</option>
                <option value="in_progress">In progress</option>
                <option value="done">Done</option>
              </select>
            </label>

            {renderWalletEditor({
              items: laneDrafts[activeTaskModalLaneId]?.walletItems ?? emptyTaskDraft.walletItems,
              title: laneDrafts[activeTaskModalLaneId]?.title ?? "",
              onUpdate: (itemId, field, value) => updateDraftWalletItem(activeTaskModalLaneId, itemId, field, value),
              onAdd: () => addDraftWalletItem(activeTaskModalLaneId),
              onRemove: (itemId) => removeDraftWalletItem(activeTaskModalLaneId, itemId),
            })}

            <button
              type="button"
              className={styles.addTaskButton}
              disabled={Boolean(
                (laneDrafts[activeTaskModalLaneId]?.leadSearch ?? "").trim() &&
                  !laneDrafts[activeTaskModalLaneId]?.leadId
              )}
              onClick={() => addTask(activeTaskModalLaneId)}
            >
              Create task
            </button>
          </aside>
        </div>
      ) : null}

      {editingTask ? (
        <div
          className={styles.modalOverlay}
          data-embedded-task-modal="true"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              closeTaskEditModal();
            }
          }}
        >
          <aside className={styles.taskEditModal} onClick={(event) => event.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <p className={styles.eyebrow}>Edit task</p>
                <h2>{editingTask.title}</h2>
              </div>
              <button type="button" className={styles.secondaryAction} onClick={closeTaskEditModal}>
                Close
              </button>
            </div>

            <label>
              <span>Task title</span>
              <input
                value={editingTask.title}
                onChange={(event) =>
                  setEditingTask((current) => (current ? { ...current, title: event.target.value } : current))
                }
                placeholder="Task title"
              />
            </label>

            <label>
              <span>Created date</span>
              <input
                type="date"
                value={editingTask.createdAt}
                onChange={(event) =>
                  setEditingTask((current) => (current ? { ...current, createdAt: event.target.value } : current))
                }
              />
            </label>

            <label>
              <span>Created by</span>
              <select
                value={editingTask.createdById}
                onChange={(event) =>
                  setEditingTask((current) => (current ? { ...current, createdById: event.target.value } : current))
                }
              >
                <option value="">Not recorded</option>
                {(workspaceUsers.length > 0 ? workspaceUsers : auth.user ? [auth.user] : []).map((user) => (
                  <option key={user.id} value={user.id}>
                    {[user.firstName, user.lastName].filter(Boolean).join(" ") || user.email || "Workspace user"}
                  </option>
                ))}
              </select>
              <small>Use this to correct older tasks whose creator was not recorded.</small>
            </label>

            <section className={styles.richEditorPanel}>
              <span>Description</span>
              <TaskRichTextEditor
                value={editingTask.notes}
                onChange={(notes) =>
                  setEditingTask((current) => (current ? { ...current, notes } : current))
                }
                placeholder="Type here..."
              />
            </section>

            <label>
              <span>Attach lead</span>
              <div className={styles.leadSearchBox}>
                {editingTask.leadId ? (
                  <div className={styles.selectedLeadBox}>
                    <div>
                      <strong>{editingTask.leadSearch || getLeadName(editingTask.leadId)}</strong>
                      <span>Selected lead</span>
                    </div>
                    <button type="button" onClick={removeLeadFromEditing} aria-label="Remove selected lead">
                      <Trash2 size={14} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      value={editingTask.leadSearch}
                      onChange={(event) =>
                        setEditingTask((current) =>
                          current ? { ...current, leadId: "", leadSearch: event.target.value } : current
                        )
                      }
                      placeholder="Type at least 6 letters"
                    />
                    {editingLeadSearchResults.length > 0 ? (
                      <div className={styles.leadSearchResults}>
                        {editingLeadSearchResults.map((lead) => (
                          <button key={lead.id} type="button" onClick={() => attachLeadToEditing(lead)}>
                            <strong>{getFullName(lead)}</strong>
                            <span>{formatPhoneNumber(lead.phoneNumber)}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {editingTask.leadSearch.trim().length >= 3 ? (
                      <small>Select an existing lead from the results.</small>
                    ) : null}
                  </>
                )}
              </div>
            </label>

            <div className={styles.taskStatusActionRow}>
              <label>
                <span>Status</span>
                <select
                  value={editingTask.status}
                  onChange={(event) =>
                    setEditingTask((current) =>
                      current
                        ? {
                            ...current,
                            status:
                              event.target.value === "done"
                                ? "done"
                                : event.target.value === "todo"
                                  ? "todo"
                                  : "in_progress",
                          }
                        : current
                    )
                  }
                >
                  <option value="todo">TODO</option>
                  <option value="in_progress">In progress</option>
                  <option value="done">Done</option>
                </select>
              </label>
              <label className={styles.financialHealthToggle}>
                <input
                  type="checkbox"
                  checked={editingTask.includeInFinancialHealth}
                  onChange={(event) =>
                    setEditingTask((current) =>
                      current ? { ...current, includeInFinancialHealth: event.target.checked } : current
                    )
                  }
                />
                <span>
                  <strong>Include in Financial Health</strong>
                  <small>Count this task&apos;s Wallet revenue and costs.</small>
                </span>
              </label>
              {getLeadById(editingTask.leadId) ? (
                <button
                  type="button"
                  className={styles.engagementLetterButton}
                  onClick={() => {
                    const lead = getLeadById(editingTask.leadId);
                    if (lead) {
                      void openEngagementLetter(lead);
                    }
                  }}
                >
                  Prepare engagement letter
                </button>
              ) : null}
            </div>

            {renderWalletEditor({
              items: editingTask.walletItems,
              title: editingTask.title,
              onUpdate: updateEditingWalletItem,
              onAdd: addEditingWalletItem,
              onRemove: removeEditingWalletItem,
            })}

            <div className={styles.modalActionRow}>
              <button type="button" className={styles.secondaryAction} onClick={closeTaskEditModal}>
                Cancel
              </button>
              <button type="button" className={styles.addTaskButton} onClick={saveTaskEdit}>
                Save changes
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      {selectedLead ? (
        <div className={crmStyles.modalOverlay} onClick={() => setSelectedLead(null)}>
          <aside className={crmStyles.modalCard} onClick={(event) => event.stopPropagation()}>
            <div className={crmStyles.modalHeader}>
              <div>
                <p className={crmStyles.modalEyebrow}>Lead profile</p>
                <h2>Edit lead</h2>
              </div>
              <button type="button" className={crmStyles.modalCloseButton} onClick={() => setSelectedLead(null)}>
                Close
              </button>
            </div>

            <form className={crmStyles.modalForm} onSubmit={saveLeadUpdate}>
              <section className={crmStyles.intakeSection}>
                <label className={crmStyles.avatarPreview}>
                  <input type="file" accept="image/jpeg,image/png" onChange={handleLeadPhotoChange} />
                  {leadEditorForm.leadPhotoDataUrl ? (
                    <img src={leadEditorForm.leadPhotoDataUrl} alt="Lead preview" />
                  ) : (
                    <span>{leadEditorForm.firstName.slice(0, 1) || "L"}</span>
                  )}
                  <small>{photoFeedback ?? "Click to add photo"} JPG/PNG, max 300 KB.</small>
                </label>

                <div className={crmStyles.intakeGrid}>
                  <label className={crmStyles.field}>
                    <span>First name</span>
                    <div className={crmStyles.copyInputWrap}>
                      <input
                        value={leadEditorForm.firstName}
                        onBlur={() =>
                          setLeadEditorForm((current) => ({ ...current, firstName: current.firstName.trim() }))
                        }
                        onChange={(event) =>
                          setLeadEditorForm((current) => ({ ...current, firstName: event.target.value }))
                        }
                        placeholder="First name"
                      />
                      <button
                        type="button"
                        onClick={() => void copyLeadValue(leadEditorForm.firstName, "First name")}
                        aria-label="Copy first name"
                      >
                        <Copy size={17} />
                      </button>
                    </div>
                  </label>

                  <label className={crmStyles.field}>
                    <span>Last name</span>
                    <div className={crmStyles.copyInputWrap}>
                      <input
                        value={leadEditorForm.lastName}
                        onBlur={() =>
                          setLeadEditorForm((current) => ({ ...current, lastName: current.lastName.trim() }))
                        }
                        onChange={(event) =>
                          setLeadEditorForm((current) => ({ ...current, lastName: event.target.value }))
                        }
                        placeholder="Last name"
                      />
                      <button
                        type="button"
                        onClick={() => void copyLeadValue(leadEditorForm.lastName, "Last name")}
                        aria-label="Copy last name"
                      >
                        <Copy size={17} />
                      </button>
                    </div>
                  </label>

                  <label className={crmStyles.field}>
                    <span>Created date</span>
                    <input
                      type="date"
                      value={leadEditorForm.createdAt ?? ""}
                      onChange={(event) =>
                        setLeadEditorForm((current) => ({ ...current, createdAt: event.target.value }))
                      }
                    />
                  </label>

                  <label className={crmStyles.field}>
                    <span>Date of birth</span>
                    <input
                      type="date"
                      value={leadEditorForm.dateOfBirth}
                      onChange={(event) =>
                        setLeadEditorForm((current) => ({ ...current, dateOfBirth: event.target.value }))
                      }
                    />
                  </label>

                  <div className={crmStyles.field}>
                    <span>Tax ID</span>
                    <div className={crmStyles.copyInputWrap}>
                      <input
                        inputMode="numeric"
                        maxLength={11}
                        value={leadEditorForm.taxId}
                        onChange={(event) =>
                          setLeadEditorForm((current) => ({ ...current, taxId: formatTaxId(event.target.value) }))
                        }
                        placeholder="xxx-xx-xxxx"
                      />
                      <button type="button" onClick={copyTaxId} aria-label="Copy Tax ID">
                        <Copy size={17} />
                      </button>
                    </div>
                    {copyFeedback ? <small className={crmStyles.copyFeedback}>{copyFeedback}</small> : null}
                  </div>

                  <label className={crmStyles.field}>
                    <span>Tag</span>
                    <select
                      value={leadEditorForm.source}
                      onChange={(event) =>
                        setLeadEditorForm((current) => ({ ...current, source: event.target.value }))
                      }
                    >
                      {leadCategoryOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className={crmStyles.fieldWide}>
                    <span>Gender</span>
                    <select
                      value={leadEditorForm.gender}
                      onChange={(event) =>
                        setLeadEditorForm((current) => ({ ...current, gender: event.target.value }))
                      }
                    >
                      <option>Male</option>
                      <option>Female</option>
                      <option>Other</option>
                      <option>Prefer not to say</option>
                    </select>
                  </label>
                </div>
              </section>

              <section className={crmStyles.intakeSectionStack}>
                <h3>Spouse</h3>
                <div className={crmStyles.intakeGrid}>
                  <label className={crmStyles.field}>
                    <span>First name</span>
                    <input
                      value={leadEditorForm.spouseFirstName ?? ""}
                      onChange={(event) =>
                        setLeadEditorForm((current) => ({ ...current, spouseFirstName: event.target.value }))
                      }
                      placeholder="First name"
                    />
                  </label>
                  <label className={crmStyles.field}>
                    <span>Last name</span>
                    <input
                      value={leadEditorForm.spouseLastName ?? ""}
                      onChange={(event) =>
                        setLeadEditorForm((current) => ({ ...current, spouseLastName: event.target.value }))
                      }
                      placeholder="Last name"
                    />
                  </label>
                  <label className={crmStyles.field}>
                    <span>Date of birth</span>
                    <input
                      type="date"
                      value={leadEditorForm.spouseDateOfBirth ?? ""}
                      onChange={(event) =>
                        setLeadEditorForm((current) => ({ ...current, spouseDateOfBirth: event.target.value }))
                      }
                    />
                  </label>
                  <label className={crmStyles.field}>
                    <span>SSN / ITIN</span>
                    <input
                      inputMode="numeric"
                      maxLength={11}
                      value={leadEditorForm.spouseTaxId ?? ""}
                      onChange={(event) =>
                        setLeadEditorForm((current) => ({ ...current, spouseTaxId: formatTaxId(event.target.value) }))
                      }
                      placeholder="xxx-xx-xxxx"
                    />
                  </label>
                </div>
              </section>

              <section className={crmStyles.intakeSectionStack}>
                <h3>Contact</h3>
                <div className={crmStyles.contactGrid}>
                  <label className={crmStyles.field}>
                    <span>Phone number</span>
                    <div className={crmStyles.copyInputWrap}>
                      <input
                        value={leadEditorForm.phoneNumber}
                        onBlur={() =>
                          setLeadEditorForm((current) => ({
                            ...current,
                            phoneNumber: formatPhoneNumber((current.phoneNumber ?? "").trim()),
                          }))
                        }
                        onChange={(event) =>
                          setLeadEditorForm((current) => ({
                            ...current,
                            phoneNumber: formatPhoneNumber(event.target.value),
                          }))
                        }
                        placeholder="(000) 000-0000"
                      />
                      <button
                        type="button"
                        onClick={() => void copyLeadValue(leadEditorForm.phoneNumber, "Phone number")}
                        aria-label="Copy phone number"
                      >
                        <Copy size={17} />
                      </button>
                    </div>
                  </label>

                  <label className={crmStyles.field}>
                    <span>Email</span>
                    <div className={crmStyles.copyInputWrap}>
                      <input
                        type="email"
                        value={leadEditorForm.email}
                        onBlur={() =>
                          setLeadEditorForm((current) => ({ ...current, email: current.email?.trim() }))
                        }
                        onChange={(event) =>
                          setLeadEditorForm((current) => ({ ...current, email: event.target.value }))
                        }
                        placeholder="client@email.com"
                      />
                      <button
                        type="button"
                        onClick={() => void copyLeadValue(leadEditorForm.email, "Email")}
                        aria-label="Copy email"
                      >
                        <Copy size={17} />
                      </button>
                    </div>
                  </label>

                  <label className={crmStyles.fieldFull}>
                    <span>Address</span>
                    <div className={crmStyles.copyInputWrap}>
                      <AddressAutocomplete
                        value={leadEditorForm.address ?? ""}
                        onBlur={() =>
                          setLeadEditorForm((current) => ({ ...current, address: current.address?.trim() }))
                        }
                        onChange={(address) => setLeadEditorForm((current) => ({ ...current, address }))}
                        placeholder="Address"
                      />
                      <button
                        type="button"
                        onClick={() => void copyLeadValue(leadEditorForm.address, "Address")}
                        aria-label="Copy address"
                      >
                        <Copy size={17} />
                      </button>
                    </div>
                  </label>

                  <label className={crmStyles.fieldFull}>
                    <span>Lead Source</span>
                    <div className={styles.leadSearchBox}>
                      {leadEditorForm.leadSourceId ? (
                        <div className={styles.selectedLeadBox}>
                          <div>
                            <strong>{leadEditorForm.leadSourceName}</strong>
                            <span>Referring lead from your base</span>
                          </div>
                          <button type="button" onClick={removeLeadSource} aria-label="Remove selected lead source">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <input
                            value={leadEditorForm.leadSourceName ?? ""}
                            onChange={(event) =>
                              setLeadEditorForm((current) => ({
                                ...current,
                                leadSourceId: "",
                                leadSourceName: event.target.value,
                              }))
                            }
                            placeholder="Search lead who referred this client"
                          />
                          {leadSourceResults.length > 0 ? (
                            <div className={styles.leadSearchResults}>
                              {leadSourceResults.map((lead) => (
                                <button key={lead.id} type="button" onClick={() => selectLeadSource(lead)}>
                                  <strong>{getFullName(lead)}</strong>
                                  <span>{formatPhoneNumber(lead.phoneNumber) || "Lead record"}</span>
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>
                  </label>
                </div>
              </section>

              <section className={crmStyles.intakeSectionStack}>
                <div className={crmStyles.sectionTitleRow}>
                  <h3>Logs</h3>
                  <button type="button" onClick={addLeadLog} aria-label="Add lead log">
                    <Plus size={19} />
                  </button>
                </div>
                {leadLogMessage ? <p className={crmStyles.resourceMessage}>{leadLogMessage}</p> : null}
                <div className={styles.leadLogStack}>
                  {leadEditorLogs.map((log) => {
                    const isCollapsed = collapsedLogs[log.id] ?? true;

                    return (
                      <article key={log.id} className={styles.leadLogCard}>
                        <div className={styles.leadLogHeader}>
                          <button
                            type="button"
                            onClick={() => setCollapsedLogs((current) => ({ ...current, [log.id]: !isCollapsed }))}
                            aria-label={isCollapsed ? "Open log details" : "Close log details"}
                          >
                            {isCollapsed ? <ChevronRight size={18} /> : <ChevronDown size={18} />}
                          </button>
                          <input
                            value={log.title}
                            onChange={(event) =>
                              setLeadEditorLogs((current) =>
                                current.map((item) =>
                                  item.id === log.id ? { ...item, title: event.target.value } : item
                                )
                              )
                            }
                            onBlur={(event) => void updateLeadLogDraft(log.id, { title: event.target.value })}
                            placeholder="Log title"
                          />
                          <button type="button" onClick={() => void removeLeadLog(log.id)} aria-label="Delete log">
                            <Trash2 size={18} />
                          </button>
                        </div>

                        {!isCollapsed ? (
                          <TaskRichTextEditor
                            compact
                            value={log.description ?? ""}
                            onChange={(description) =>
                                setLeadEditorLogs((current) =>
                                  current.map((item) =>
                                    item.id === log.id ? { ...item, description } : item
                                  )
                                )
                              }
                            onBlur={(description) =>
                              void updateLeadLogDraft(log.id, { description })
                              }
                            placeholder="Type log details..."
                          />
                        ) : null}
                      </article>
                    );
                  })}

                  {leadEditorLogs.length === 0 ? (
                    <p className={styles.leadEmptyState}>No logs for this lead yet.</p>
                  ) : null}
                </div>
              </section>

              <LeadResources
                leadId={selectedLead.id}
                companies={leadEditorCompanies}
                files={leadEditorFiles}
                onCompaniesChange={setLeadEditorCompanies}
                onFilesChange={setLeadEditorFiles}
                sections={["files"]}
              />

              <section className={crmStyles.intakeSectionStack}>
                <h3>Task log</h3>
                <div className={styles.leadTaskLogStack}>
                  {getLeadTaskEntries(selectedLead.id).map(({ laneId, laneTitle, task }) => {
                    const draft = leadTaskDrafts[task.id] ?? {
                      notes: task.notes,
                      status: normalizeTaskStatus(task.status),
                      walletItems: toWalletDraftItems(task.walletItems),
                      installments: toInstallmentDrafts(task.installments),
                    };
                    const isExpanded = expandedLeadTaskId === task.id;

                    return (
                      <article key={task.id} className={styles.leadTaskLogCard}>
                        <button type="button" onClick={() => toggleLeadTaskEditor(task)}>
                          <div>
                            <strong>{task.title}</strong>
                            <span>{laneTitle}</span>
                          </div>
                          <small>{getTaskStatusLabel(draft.status)}</small>
                          {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                        </button>

                        {isExpanded ? (
                          <div className={styles.leadTaskEditor}>
                            <div className={styles.leadTaskStatusRow}>
                              <label>
                                <span>Status</span>
                                <select
                                  value={draft.status}
                                  onChange={(event) =>
                                    updateLeadTaskDraft(task.id, {
                                      status:
                                        event.target.value === "done"
                                          ? "done"
                                          : event.target.value === "todo"
                                            ? "todo"
                                            : "in_progress",
                                    })
                                  }
                                >
                                  <option value="todo">TODO</option>
                                  <option value="in_progress">In progress</option>
                                  <option value="done">Done</option>
                                </select>
                              </label>
                              <button
                                type="button"
                                className={styles.engagementLetterButton}
                                onClick={() => void openEngagementLetter(selectedLead)}
                              >
                                Prepare engagement letter
                              </button>
                            </div>
                            <label>
                              <span>Description</span>
                              <TaskRichTextEditor
                                compact
                                value={draft.notes}
                                onChange={(notes) => updateLeadTaskDraft(task.id, { notes })}
                                placeholder="Task description"
                              />
                            </label>
                            {renderWalletEditor({
                              items: draft.walletItems,
                              title: task.title,
                              onUpdate: (itemId, field, value) =>
                                updateLeadTaskWalletItem(task.id, itemId, field, value),
                              onAdd: () => addLeadTaskWalletItem(task.id),
                              onRemove: (itemId) => removeLeadTaskWalletItem(task.id, itemId),
                            })}
                            <button type="button" onClick={() => saveLeadTaskUpdate(laneId, task.id)}>
                              Save changes
                            </button>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}

                  {getLeadTaskEntries(selectedLead.id).length === 0 ? (
                    <p className={styles.leadEmptyState}>No tasks attached to this lead yet.</p>
                  ) : null}
                </div>
              </section>

              <LeadResources
                leadId={selectedLead.id}
                companies={leadEditorCompanies}
                files={leadEditorFiles}
                onCompaniesChange={setLeadEditorCompanies}
                onFilesChange={setLeadEditorFiles}
                sections={["companies"]}
              />

              <section className={crmStyles.intakeSectionStack}>
                <h3>Customer acquisition</h3>
                <div className={crmStyles.contactGrid}>
                  <label className={crmStyles.field}>
                    <span>Type</span>
                    <input
                      value={leadEditorForm.customerAcquisitionType ?? ""}
                      onBlur={() =>
                        setLeadEditorForm((current) => ({
                          ...current,
                          customerAcquisitionType: current.customerAcquisitionType?.trim(),
                        }))
                      }
                      onChange={(event) =>
                        setLeadEditorForm((current) => ({
                          ...current,
                          customerAcquisitionType: event.target.value,
                        }))
                      }
                      placeholder="Referral, Campaign, Walk-in..."
                    />
                  </label>

                  <label className={crmStyles.field}>
                    <span>Source / company</span>
                    <input
                      value={leadEditorForm.customerAcquisitionName ?? ""}
                      onBlur={() =>
                        setLeadEditorForm((current) => ({
                          ...current,
                          customerAcquisitionName: current.customerAcquisitionName?.trim(),
                        }))
                      }
                      onChange={(event) =>
                        setLeadEditorForm((current) => ({
                          ...current,
                          customerAcquisitionName: event.target.value,
                        }))
                      }
                      placeholder="Who sent this client or where they came from"
                    />
                  </label>
                </div>
              </section>

              <LeadWalletPanel
                leadName={getFullName(selectedLead)}
                tasks={getLeadTaskEntries(selectedLead.id).map(({ task }) => ({
                  ...task,
                  status: task.status === "done" ? "done" : "in_progress",
                }))}
                invoices={leadEditorInvoices}
                message={leadWalletMessage}
                onAddInvoice={addLeadInvoice}
                onUpdateInvoice={updateInvoiceDraft}
                onDeleteInvoice={removeInvoice}
                onAddInstallment={addInstallment}
                onUpdateInstallment={updateInstallmentDraft}
                onDeleteInstallment={removeInstallment}
              />

              <div className={crmStyles.modalActions}>
                <button type="button" className={crmStyles.secondaryModalButton} onClick={() => setSelectedLead(null)}>
                  Cancel
                </button>
                <button type="submit" className={crmStyles.primaryModalButton}>
                  Save changes
                </button>
              </div>
            </form>
          </aside>
        </div>
      ) : null}

      {engagementLead ? (
        <EngagementLetterModal
          lead={engagementLead}
          companies={leadEditorCompanies}
          currentUserName={[auth.user?.firstName, auth.user?.lastName].filter(Boolean).join(" ")}
          onClose={() => setEngagementLead(null)}
        />
      ) : null}

      {activeTaskSearchLaneId ? (
        <div className={styles.modalOverlay} onClick={closeTaskSearch}>
          <aside className={styles.taskSearchModal} onClick={(event) => event.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <p className={styles.eyebrow}>Search tasks</p>
                <h2>{lanes.find((lane) => lane.id === activeTaskSearchLaneId)?.title ?? "Lane"}</h2>
              </div>
              <button type="button" className={styles.secondaryAction} onClick={closeTaskSearch}>
                Close
              </button>
            </div>

            <div className={styles.taskSearchFilters}>
              <label>
                <span>Status</span>
                <select
                  value={taskSearchStatus}
                  onChange={(event) => setTaskSearchStatus(event.target.value as TaskStatusFilter)}
                >
                  <option value="all">All status</option>
                  <option value="todo">TODO</option>
                  <option value="in_progress">In progress</option>
                  <option value="done">Done</option>
                </select>
              </label>

              <label>
                <span>Lead or task</span>
                <input
                  value={taskSearchQuery}
                  onChange={(event) => setTaskSearchQuery(event.target.value)}
                  placeholder="Search lead name, task title, or details"
                />
              </label>
            </div>

            <div className={styles.taskSearchToolbar}>
              <span>{getTaskSearchResults().length} tasks found</span>
              <button type="button" onClick={selectAllTaskResults}>
                Select all
              </button>
            </div>

            <div className={styles.taskSearchResults}>
              {getTaskSearchResults().map(({ laneTitle, leadName, task }) => (
                <label key={task.id} className={styles.taskSearchResult}>
                  <input
                    type="checkbox"
                    checked={selectedTaskIds.includes(task.id)}
                    onChange={() => toggleTaskSelection(task.id)}
                  />
                  <div>
                    <strong>{task.title}</strong>
                    <span>{leadName || "No attached lead"}</span>
                    <small>
                      {laneTitle} - {getTaskStatusLabel(normalizeTaskStatus(task.status))}
                      {task.hidden ? " - Hidden" : " - Live"}
                    </small>
                  </div>
                </label>
              ))}
            </div>

            <button
              type="button"
              className={styles.addTaskButton}
              disabled={selectedTaskIds.length === 0}
              onClick={moveSelectedTasksToLane}
            >
              Move selected tasks to this lane as live
            </button>
          </aside>
        </div>
      ) : null}
    </main>
  );
}
