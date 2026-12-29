import { getAuthHeaders } from "./authHeaders";

async function readApiError(response: Response, fallback: string) {
  const errorBody = await response.json().catch(() => null);
  return errorBody?.message || fallback;
}

function getApiBaseUrl(): string {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

  if (!apiBaseUrl) {
    throw new Error("Missing NEXT_PUBLIC_API_BASE_URL environment variable.");
  }

  return apiBaseUrl.replace(/\/$/, "");
}

export type CreateLeadInput = {
  firstName: string;
  middleName?: string;
  lastName: string;
  createdAt?: string;
  leadPhotoDataUrl?: string;
  dateOfBirth?: string;
  taxId?: string;
  taxIdLast4?: string;
  spouseFirstName?: string;
  spouseLastName?: string;
  spouseDateOfBirth?: string;
  spouseTaxId?: string;
  spouseTaxIdLast4?: string;
  gender?: string;
  situation?: string;
  phoneNumber?: string;
  email?: string;
  address?: string;
  source?: string;
  customerAcquisitionType?: string;
  customerAcquisitionName?: string;
  leadSourceId?: string;
  leadSourceName?: string;
  serviceInterest?: string;
  preferredLanguage?: string;
  taxYear?: number;
  notes?: string;
  companies?: LeadCompanyInput[];
};

export type UpdateLeadInput = CreateLeadInput;

export type LeadRecord = {
  id: string;
  firstName: string;
  middleName?: string | null;
  lastName: string;
  leadPhotoDataUrl?: string | null;
  dateOfBirth?: string | null;
  taxId?: string | null;
  taxIdLast4?: string | null;
  spouseFirstName?: string | null;
  spouseLastName?: string | null;
  spouseDateOfBirth?: string | null;
  spouseTaxId?: string | null;
  spouseTaxIdLast4?: string | null;
  gender?: string | null;
  situation?: string | null;
  phoneNumber: string;
  email?: string | null;
  address?: string | null;
  source?: string | null;
  customerAcquisitionType?: string | null;
  customerAcquisitionName?: string | null;
  leadSourceId?: string | null;
  leadSourceName?: string | null;
  serviceInterest?: string | null;
  preferredLanguage?: string | null;
  taxYear?: number | null;
  status: string;
  ownerId?: string | null;
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type LeadCompanyInput = {
  companyName: string;
  ein?: string;
  filingDate?: string;
  principalAddress?: string;
  mailingAddress?: string;
  entityType?: string;
  businessType?: string;
  otherDescription?: string;
  partners?: Record<string, string>;
};

export type LeadCompanyRecord = LeadCompanyInput & {
  id: string;
  leadId: string;
  createdAt?: string;
  updatedAt?: string;
};

export type LeadFileInput = {
  fileName: string;
  originalFileName?: string;
  contentType?: string;
  fileSize?: number;
  fileDataBase64?: string;
  uploadKey?: string;
};

export type LeadFileRecord = {
  id: string;
  leadId: string;
  fileName: string;
  originalFileName?: string | null;
  contentType?: string | null;
  fileSize?: number | null;
  fileDataBase64?: string;
  uploadKey?: string;
  uploadedAt?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type LeadFileUpload = {
  uploadUrl: string;
  objectKey: string;
  expiresIn: number;
};

export type LeadLogInput = {
  title: string;
  description?: string;
};

export type LeadLogRecord = LeadLogInput & {
  id: string;
  leadId: string;
  createdAt?: string;
  updatedAt?: string;
};

export type InvoiceStatus = "draft" | "pending" | "partial" | "paid" | "overdue" | "cancelled";
export type InstallmentStatus = "pending" | "paid" | "overdue";

export type LeadInstallmentInput = {
  amount: number;
  dueDate?: string;
  status?: InstallmentStatus;
  paidAt?: string;
  paymentMethod?: string;
  notes?: string;
};

export type LeadInstallmentRecord = LeadInstallmentInput & {
  id: string;
  invoiceId: string;
  leadId: string;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type LeadInvoiceInput = {
  title: string;
  amount: number;
  status?: InvoiceStatus;
  dueDate?: string;
  issuedAt?: string;
  notes?: string;
  sourceTaskIds?: string[];
};

export type LeadInvoiceRecord = LeadInvoiceInput & {
  id: string;
  leadId: string;
  workspaceId?: string | null;
  installments: LeadInstallmentRecord[];
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type WalletBillStatus = InvoiceStatus;

export type WalletBillInstallment = {
  id: string;
  billId: string;
  amount: number;
  dueDate?: string | null;
  status: InstallmentStatus;
  paidAt?: string | null;
  paymentMethod?: string | null;
  notes?: string | null;
};

export type WalletBillCatalogTask = {
  id: string;
  title: string;
  leadId?: string | null;
  leadName?: string | null;
  walletItems?: Array<{ id: string; description: string; cost: number; revenue: number }>;
};

export type WalletBill = {
  id: string;
  title: string;
  amount: number;
  status: WalletBillStatus;
  dueDate?: string | null;
  notes?: string | null;
  leadIds: string[];
  leads: Array<{ id: string; name: string }>;
  taskIds: string[];
  tasks: WalletBillCatalogTask[];
  installments: WalletBillInstallment[];
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type WalletBillInput = {
  title: string;
  /** Calculated server-side from revenue in the linked task Wallet services. */
  amount?: number;
  status?: WalletBillStatus;
  dueDate?: string;
  notes?: string;
  leadIds?: string[];
  taskIds?: string[];
  installments?: Array<{
    id?: string;
    amount: number;
    dueDate?: string | null;
    status?: InstallmentStatus;
    paidAt?: string | null;
    paymentMethod?: string | null;
    notes?: string | null;
  }>;
};

export type TaskInstallment = {
  id: string;
  amount: number;
  dueDate?: string | null;
  status?: "pending" | "paid";
  paidAt?: string | null;
};

export type TaskBoardTask = {
  id: string;
  title: string;
  createdAt?: string | null;
  notes: string;
  leadId?: string | null;
  leadName?: string | null;
  status?: "todo" | "in_progress" | "done";
  hidden?: boolean;
  includeInFinancialHealth?: boolean;
  createdBy?: {
    id: string;
    firstName?: string | null;
    lastName?: string | null;
    whatsappColor?: string | null;
  } | null;
  walletItems?: Array<{
    id: string;
    description: string;
    cost: number;
    revenue: number;
  }>;
  installments?: TaskInstallment[];
};

export type TaskBoardLane = {
  id: string;
  title: string;
  tasks: TaskBoardTask[];
};

export type TaskProject = {
  id: string;
  title: string;
};

export type FinancialEntryKind = "fixed_cost" | "variable_cost" | "revenue";

export type FinancialEntry = {
  id: string;
  kind: FinancialEntryKind;
  description: string;
  amount: number;
  entryDate: string | null;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
};

export type TaskFinancialSummary = {
  taskId: string;
  taskTitle: string;
  taskDate: string | null;
  cost: number;
  revenue: number;
  services: Array<{ description: string; cost: number; revenue: number }>;
};

export type CurrentUserProfile = {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  role: string;
  workspaceId?: string | null;
  whatsappColor?: string | null;
};

export type UpdateCurrentUserProfileInput = {
  firstName: string;
  lastName: string;
  whatsappColor?: string;
};

export type CreateBlogPostInput = {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  youtubeEmbedUrl: string;
  category?: string;
  image?: string;
  readingTime?: string;
  publishedAt?: string;
  published?: boolean;
  relatedServiceSlug?: string;
  keywords?: string[];
};

export type BlogPostRecord = CreateBlogPostInput & {
  createdAt: string;
  updatedAt: string;
  publicationStatus: "DRAFT" | "PUBLISHED";
};

export type InviteWorkspaceUserInput = {
  email: string;
  role?: string;
};

export type WorkspaceAccessUser = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
  whatsappColor?: string | null;
  invitationStatus: string;
  invitedBy?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  isCurrentUser?: boolean;
};

function normalizeTimestampInput(value: unknown) {
  const text = typeof value === "string" ? value.trim() : value instanceof Date ? value.toISOString() : String(value ?? "").trim();

  if (!text) {
    return null;
  }

  const directDate = text.slice(0, 10);

  if (/^\d{4}-\d{2}-\d{2}$/.test(directDate)) {
    return directDate;
  }

  const parsed = new Date(text);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed.toISOString().slice(0, 10);
}

function normalizeTimestampValue(value: unknown) {
  const text = typeof value === "string" ? value.trim() : value instanceof Date ? value.toISOString() : String(value ?? "").trim();
  if (!text) return null;

  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export async function getCurrentUserProfile(options?: {
  headers?: HeadersInit;
  signal?: AbortSignal;
}): Promise<{ user: CurrentUserProfile }> {
  const headers = options?.headers ?? await getAuthHeaders({ includeJsonContentType: true });

  if (!headers) {
    throw new Error("Missing authenticated user token.");
  }

  const response = await fetch(`${getApiBaseUrl()}/users/me`, {
    method: "GET",
    headers,
    signal: options?.signal,
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch current user: ${response.status}`);
  }

  return response.json();
}

export async function updateCurrentUserProfile(
  input: UpdateCurrentUserProfileInput
): Promise<{ user: CurrentUserProfile }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  if (!headers) {
    throw new Error("Missing authenticated user token.");
  }

  const response = await fetch(`${getApiBaseUrl()}/users/me`, {
    method: "PATCH",
    headers,
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(`Failed to update current user: ${response.status}`);
  }

  return response.json();
}

export async function inviteWorkspaceUser(
  input: InviteWorkspaceUserInput
): Promise<{ invitation: { email: string; role: string; workspaceId: string }; message: string }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  if (!headers) {
    throw new Error("Missing authenticated user token.");
  }

  const response = await fetch(`${getApiBaseUrl()}/users/invite`, {
    method: "POST",
    headers,
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw new Error(errorBody?.message || `Failed to invite workspace user: ${response.status}`);
  }

  return response.json();
}

type DotAccount = { active: boolean; expiresAt?: string; credential?: string };

export function manageDotAccount(): Promise<DotAccount | null>;
export function manageDotAccount(action: "issue" | "revoke"): Promise<DotAccount>;
export async function manageDotAccount(action?: "issue" | "revoke"): Promise<DotAccount | null> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  if (!headers) throw new Error("Missing authenticated user token.");

  const response = await fetch(`${getApiBaseUrl()}/dot/account`, {
    method: action ? "POST" : "GET",
    headers,
    body: action ? JSON.stringify({ action }) : undefined,
    cache: "no-store",
  });
  if (!action && response.status === 403) return null;
  if (!response.ok) throw new Error(await readApiError(response, "Could not manage Dot access."));
  return response.json();
}

export async function getWorkspaceAccessUsers(): Promise<{ users: WorkspaceAccessUser[] }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  if (!headers) {
    throw new Error("Missing authenticated user token.");
  }

  const response = await fetch(`${getApiBaseUrl()}/users/workspace-access`, {
    method: "GET",
    headers,
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to fetch workspace users: ${response.status}`));
  }

  return response.json();
}

export async function removeWorkspaceAccessUser(userId: string): Promise<{ id: string }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  if (!headers) {
    throw new Error("Missing authenticated user token.");
  }

  const response = await fetch(`${getApiBaseUrl()}/users/workspace-access/${userId}`, {
    method: "DELETE",
    headers,
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to remove workspace user: ${response.status}`));
  }

  return response.json();
}

export async function getLeads(options?: {
  limit?: number;
  offset?: number;
  search?: string;
}): Promise<{
  leads: LeadRecord[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
}> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const params = new URLSearchParams();

  if (options?.limit) {
    params.set("limit", String(options.limit));
  }

  if (typeof options?.offset === "number") {
    params.set("offset", String(options.offset));
  }

  if (options?.search?.trim()) {
    // Send both names while API deployments are being rolled forward.
    // Different published stages currently recognize different contracts.
    const normalizedSearch = options.search.trim();
    params.set("q", normalizedSearch);
    params.set("search", normalizedSearch);
  }

  const query = params.toString();

  const response = await fetch(`${getApiBaseUrl()}/leads${query ? `?${query}` : ""}`, {
    method: "GET",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch leads: ${response.status}`);
  }

  return response.json();
}

export async function createLead(input: CreateLeadInput) {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads`, {
    method: "POST",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to create lead: ${response.status}`));
  }

  return response.json();
}

export async function createBlogPost(input: CreateBlogPostInput): Promise<{ post: BlogPostRecord }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  if (!headers) {
    throw new Error("Missing authenticated user token.");
  }

  const response = await fetch(`${getApiBaseUrl()}/blog/posts`, {
    method: "POST",
    headers,
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to save blog post: ${response.status}`));
  }

  return response.json();
}

export async function importLeadsCsv(input: {
  csvBase64: string;
  importYear: number;
  columnMapping?: {
    leadName: string;
    taskTitle: string;
    revenue: string;
    cost: string;
  };
}): Promise<{
  message: string;
  processedRows: number;
  createdLeads: number;
  createdTasks: number;
  updatedTasks: number;
}> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/import`, {
    method: "POST",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to import leads CSV: ${response.status}`));
  }

  return response.json();
}

export async function updateLead(id: string, input: UpdateLeadInput): Promise<{ lead: LeadRecord }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const normalizedInput = {
    ...input,
    createdAt: normalizeTimestampInput(input.createdAt) ?? "",
    dateOfBirth: normalizeTimestampInput(input.dateOfBirth) ?? "",
    spouseDateOfBirth: normalizeTimestampInput(input.spouseDateOfBirth) ?? "",
  };

  const response = await fetch(`${getApiBaseUrl()}/leads/${id}`, {
    method: "PATCH",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(normalizedInput),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to update lead: ${response.status}`));
  }

  return response.json();
}

export async function deleteLead(id: string): Promise<{ id: string }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${id}`, {
    method: "DELETE",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to delete lead: ${response.status}`);
  }

  return response.json();
}

export async function getLeadCompanies(leadId: string): Promise<{ companies: LeadCompanyRecord[] }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/companies`, {
    method: "GET",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch lead companies: ${response.status}`);
  }

  return response.json();
}

export async function createLeadCompany(
  leadId: string,
  input: LeadCompanyInput
): Promise<{ company: LeadCompanyRecord }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/companies`, {
    method: "POST",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(`Failed to create lead company: ${response.status}`);
  }

  return response.json();
}

export async function updateLeadCompany(
  leadId: string,
  companyId: string,
  input: LeadCompanyInput
): Promise<{ company: LeadCompanyRecord }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/companies/${companyId}`, {
    method: "PATCH",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(`Failed to update lead company: ${response.status}`);
  }

  return response.json();
}

export async function deleteLeadCompany(leadId: string, companyId: string): Promise<{ id: string }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/companies/${companyId}`, {
    method: "DELETE",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to delete lead company: ${response.status}`);
  }

  return response.json();
}

export async function getLeadFiles(leadId: string): Promise<{ files: LeadFileRecord[] }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/files`, {
    method: "GET",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch lead files: ${response.status}`);
  }

  return response.json();
}

export async function getLeadFile(leadId: string, fileId: string): Promise<{ file: LeadFileRecord }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/files/${fileId}`, {
    method: "GET",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch lead file: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

export async function createLeadFile(leadId: string, input: LeadFileInput): Promise<{ file: LeadFileRecord }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/files`, {
    method: "POST",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to create lead file: ${response.status}`));
  }

  return response.json();
}

export async function requestLeadFileUpload(input: {
  contentType: string;
  fileSize: number;
}): Promise<LeadFileUpload> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/lead-file-uploads`, {
    method: "POST",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, "Failed to prepare the PDF upload."));
  }

  return response.json();
}

export async function updateLeadFile(
  leadId: string,
  fileId: string,
  input: { fileName: string }
): Promise<{ file: LeadFileRecord }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/files/${fileId}`, {
    method: "PATCH",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(`Failed to update lead file: ${response.status}`);
  }

  return response.json();
}

export async function deleteLeadFile(leadId: string, fileId: string): Promise<{ id: string }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/files/${fileId}`, {
    method: "DELETE",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to delete lead file: ${response.status}`);
  }

  return response.json();
}

export async function getLeadLogs(leadId: string): Promise<{ logs: LeadLogRecord[] }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/logs`, {
    method: "GET",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch lead logs: ${response.status}`);
  }

  return response.json();
}

export async function createLeadLog(leadId: string, input: LeadLogInput): Promise<{ log: LeadLogRecord }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/logs`, {
    method: "POST",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(`Failed to create lead log: ${response.status}`);
  }

  return response.json();
}

export async function updateLeadLog(
  leadId: string,
  logId: string,
  input: LeadLogInput
): Promise<{ log: LeadLogRecord }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/logs/${logId}`, {
    method: "PATCH",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(`Failed to update lead log: ${response.status}`);
  }

  return response.json();
}

export async function deleteLeadLog(leadId: string, logId: string): Promise<{ id: string }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/logs/${logId}`, {
    method: "DELETE",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to delete lead log: ${response.status}`);
  }

  return response.json();
}

export type WhatsAppMessage = {
  id: string;
  whatsappMessageId: string;
  direction: "inbound" | "outbound";
  senderType: "customer" | "ai" | "human" | "app";
  bodyText: string | null;
  mediaType: string | null;
  mediaMimeType?: string | null;
  mediaId: string | null;
  replyToMessageId?: string | null;
  messageType?: "image" | "sticker" | "video" | "audio" | "document" | null;
  mediaCaption?: string | null;
  status: string | null;
  deliveryStatus?: string | null;
  deliveryErrorCode?: number | null;
  deliveryError?: string | null;
  mediaStatus?: string | null;
  mediaError?: string | null;
  createdAt: string;
};

export type WhatsAppPipelineStage = "new" | "waiting" | "qualified" | "lost" | "converted" | "existing_customer";

export type WhatsAppConversation = {
  id: string;
  status: "open" | "pending_ai" | "pending_human" | "resolved";
  pipelineStage?: WhatsAppPipelineStage;
  hasAdReferral?: boolean;
  assignedTo: string | null;
  assignedName: string | null;
  lockedBy: "ai" | "human" | "app" | null;
  lockedAt: string | null;
  needsHuman: boolean;
  lastAutomationAction: string | null;
  isPriority: boolean;
  isStarred: boolean;
  archivedAt: string | null;
  lastMessageAt: string | null;
  contact: {
    id: string;
    waId: string;
    name: string;
    phone: string;
  };
  lastMessage: string | null;
};

export type WhatsAppAutomationLog = {
  id: string;
  ruleKey: string;
  action: "reply" | "transfer" | "no_reply";
  responseText: string | null;
  confidence: number;
  reason: string;
  mode: "shadow" | "active";
  executionStatus: "planned" | "queued" | "blocked" | "failed";
  createdAt: string;
};

async function whatsappRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  if (!headers) throw new Error("Missing authenticated user token.");

  const response = await fetch(`${getApiBaseUrl()}${path}`, { ...init, headers: { ...headers, ...init?.headers } });
  if (!response.ok) throw new Error(await readApiError(response, `WhatsApp request failed: ${response.status}`));
  return response.json() as Promise<T>;
}

export function getWhatsAppConversations(offset?: number) {
  const query = offset === undefined ? "" : `?offset=${offset}`;
  return whatsappRequest<{ conversations: WhatsAppConversation[]; hasMore?: boolean }>(`/whatsapp/conversations${query}`);
}

export function setWhatsAppPipelineStage(id: string, stage: WhatsAppPipelineStage) {
  return whatsappRequest<{ stage: WhatsAppPipelineStage }>(`/whatsapp/conversations/${encodeURIComponent(id)}/pipeline-stage`, {
    method: "POST",
    body: JSON.stringify({ stage }),
  });
}

export type WhatsAppOnboardingConfig = {
  enabled: boolean;
  appId: string;
  configId: string;
  graphApiVersion: string;
};

export function getWhatsAppOnboardingConfig() {
  return whatsappRequest<WhatsAppOnboardingConfig>("/whatsapp/onboarding");
}

export function completeWhatsAppOnboarding(input: {
  code: string;
  wabaId: string;
  phoneNumberId: string;
  businessId?: string | null;
  event?: string | null;
}) {
  return whatsappRequest<{ connected: boolean; wabaId: string; phoneNumberId: string; sync: Record<string, unknown> }>("/whatsapp/onboarding", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function waitWhatsAppConversationUpdates(since: string | null) {
  const query = since ? `?since=${encodeURIComponent(since)}` : "";
  return whatsappRequest<{ changed: boolean; lastMessageAt: string | null }>(`/whatsapp/updates${query}`);
}

export async function getWhatsAppMedia(messageId: string, download = false) {
  const headers = await getAuthHeaders({ includeJsonContentType: false });
  if (!headers) throw new Error("Missing authenticated user token.");
  const response = await fetch(`${getApiBaseUrl()}/atendimento/whatsapp/media/${encodeURIComponent(messageId)}?format=json${download ? "&download=1" : ""}`, { headers: { ...headers, Accept: "application/json" } });
  if (!response.ok) throw new Error(await readApiError(response, "Could not retrieve WhatsApp media."));
  const payload = await response.json() as { url?: string };
  if (!payload.url) throw new Error("WhatsApp media URL was not returned.");
  return payload.url;
}

export function getWhatsAppConversation(id: string) {
  return whatsappRequest<{ conversation: WhatsAppConversation; messages: WhatsAppMessage[]; automationLogs: WhatsAppAutomationLog[] }>(`/whatsapp/conversations/${encodeURIComponent(id)}`);
}

export function sendWhatsAppMessage(id: string, body: string, replyToMessageId?: string | null) {
  return whatsappRequest<{ message: WhatsAppMessage }>(`/whatsapp/conversations/${id}/messages`, {
    method: "POST",
    body: JSON.stringify({ body, replyToMessageId: replyToMessageId || undefined }),
  });
}

export type WhatsAppOutgoingMedia = {
  objectKey: string;
  mimeType: string;
  messageType: "image" | "sticker" | "video" | "audio" | "document";
  size?: number;
  caption?: string;
  replyToMessageId?: string | null;
};

export async function createWhatsAppMediaUpload(id: string, file: File, messageType?: WhatsAppOutgoingMedia["messageType"]) {
  const mimeType = file.type.toLowerCase().split(";", 1)[0].trim();
  const response = await whatsappRequest<{ uploadUrl: string; objectKey: string; expiresIn: number }>(`/whatsapp/conversations/${id}/media-upload`, {
    method: "POST",
    body: JSON.stringify({ media: { mimeType, size: file.size, messageType } }),
  });
  const upload = await fetch(response.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": mimeType },
    body: file,
  });
  if (!upload.ok) throw new Error(`Não foi possível enviar o arquivo para o armazenamento seguro (HTTP ${upload.status}). Verifique o formato e tente novamente.`);
  return { objectKey: response.objectKey, mimeType, size: file.size };
}

export function sendWhatsAppMedia(id: string, media: WhatsAppOutgoingMedia) {
  return whatsappRequest<{ message: WhatsAppMessage }>(`/whatsapp/conversations/${id}/messages`, {
    method: "POST",
    body: JSON.stringify({ media, replyToMessageId: media.replyToMessageId || undefined }),
  });
}

export function deleteWhatsAppMessage(conversationId: string, messageId: string) {
  return whatsappRequest<{ deleted: boolean; messageId: string; scope: "crm" }>(`/whatsapp/conversations/${conversationId}/messages/${encodeURIComponent(messageId)}`, { method: "DELETE" });
}

export function claimWhatsAppConversation(id: string) {
  return whatsappRequest<{ conversation: WhatsAppConversation }>(`/whatsapp/conversations/${id}/claim`, { method: "POST" });
}

export function releaseWhatsAppConversationToAi(id: string) {
  return whatsappRequest<{ conversation: WhatsAppConversation }>(`/whatsapp/conversations/${id}/release-ai`, { method: "POST" });
}

export function resolveWhatsAppConversation(id: string) {
  return whatsappRequest<{ conversation: WhatsAppConversation }>(`/whatsapp/conversations/${id}/resolve`, { method: "POST" });
}

export function assignWhatsAppConversation(id: string, userId: string | null) {
  return whatsappRequest<{ conversation: WhatsAppConversation }>(`/whatsapp/conversations/${id}/assign`, {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
}

export type WhatsAppQuickReply = { id: string; title: string; body: string; createdAt: string | null };

export function getWhatsAppQuickReplies() {
  return whatsappRequest<{ quickReplies: WhatsAppQuickReply[] }>("/whatsapp/quick-replies");
}

export function createWhatsAppQuickReply(title: string, body: string) {
  return whatsappRequest<{ quickReply: WhatsAppQuickReply }>("/whatsapp/quick-replies", {
    method: "POST",
    body: JSON.stringify({ title, body }),
  });
}

export function deleteWhatsAppQuickReply(id: string) {
  return whatsappRequest<{ deleted: boolean; id: string }>(`/whatsapp/quick-replies/${id}`, { method: "DELETE" });
}

export function toggleWhatsAppConversationPriority(id: string) {
  return whatsappRequest<{ conversation: WhatsAppConversation }>(`/whatsapp/conversations/${id}/priority`, { method: "POST" });
}

export function toggleWhatsAppConversationStar(id: string) {
  return whatsappRequest<{ conversation: WhatsAppConversation }>(`/whatsapp/conversations/${id}/star`, { method: "POST" });
}

export function toggleWhatsAppConversationArchive(id: string) {
  return whatsappRequest<{ conversation: WhatsAppConversation }>(`/whatsapp/conversations/${id}/archive`, { method: "POST" });
}

export function deleteWhatsAppConversation(id: string) {
  return whatsappRequest<{ deleted: boolean; conversationId: string }>(`/whatsapp/conversations/${id}`, { method: "DELETE" });
}

export async function getLeadInvoices(leadId: string): Promise<{ invoices: LeadInvoiceRecord[] }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/invoices`, {
    method: "GET",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch lead invoices: ${response.status}`);
  }

  return response.json();
}

export async function createLeadInvoice(
  leadId: string,
  input: LeadInvoiceInput
): Promise<{ invoice: LeadInvoiceRecord }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/invoices`, {
    method: "POST",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to create lead invoice: ${response.status}`));
  }

  return response.json();
}

export async function updateLeadInvoice(
  leadId: string,
  invoiceId: string,
  input: LeadInvoiceInput
): Promise<{ invoice: LeadInvoiceRecord }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/invoices/${invoiceId}`, {
    method: "PATCH",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to update lead invoice: ${response.status}`));
  }

  return response.json();
}

export async function deleteLeadInvoice(leadId: string, invoiceId: string): Promise<{ id: string }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/invoices/${invoiceId}`, {
    method: "DELETE",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to delete lead invoice: ${response.status}`));
  }

  return response.json();
}

export async function createLeadInstallment(
  leadId: string,
  invoiceId: string,
  input: LeadInstallmentInput
): Promise<{ installment: LeadInstallmentRecord }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/leads/${leadId}/invoices/${invoiceId}/installments`, {
    method: "POST",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to create installment: ${response.status}`));
  }

  return response.json();
}

export async function updateLeadInstallment(
  leadId: string,
  invoiceId: string,
  installmentId: string,
  input: LeadInstallmentInput
): Promise<{ installment: LeadInstallmentRecord }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(
    `${getApiBaseUrl()}/leads/${leadId}/invoices/${invoiceId}/installments/${installmentId}`,
    {
      method: "PATCH",
      headers: headers ?? { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }
  );

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to update installment: ${response.status}`));
  }

  return response.json();
}

export async function deleteLeadInstallment(
  leadId: string,
  invoiceId: string,
  installmentId: string
): Promise<{ id: string }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(
    `${getApiBaseUrl()}/leads/${leadId}/invoices/${invoiceId}/installments/${installmentId}`,
    {
      method: "DELETE",
      headers: headers ?? { "Content-Type": "application/json" },
    }
  );

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to delete installment: ${response.status}`));
  }

  return response.json();
}

export async function getWalletBills(page = 1, pageSize = 6, filters?: { name?: string; date?: string; task?: string }): Promise<{
  bills: WalletBill[];
  catalog: { leads: Array<{ id: string; name: string }>; tasks: WalletBillCatalogTask[] };
  pagination: { page: number; pageSize: number; total: number; totalPages: number; hasNext: boolean };
}> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  if (filters?.name?.trim()) params.set("name", filters.name.trim());
  if (filters?.date?.trim()) params.set("date", filters.date.trim());
  if (filters?.task?.trim()) params.set("task", filters.task.trim());
  const response = await fetch(`${getApiBaseUrl()}/wallet/bills?${params.toString()}`, {
    method: "GET",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to fetch wallet bills: ${response.status}`));
  }

  return response.json();
}

export async function createWalletBill(input: WalletBillInput): Promise<{ bill: WalletBill }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const normalizedInput: WalletBillInput = {
    ...input,
    dueDate: normalizeTimestampInput(input.dueDate) ?? "",
    installments: input.installments?.map((installment) => ({
      ...installment,
      dueDate: normalizeTimestampInput(installment.dueDate),
      paidAt: normalizeTimestampValue(installment.paidAt),
    })),
  };
  const response = await fetch(`${getApiBaseUrl()}/wallet/bills`, {
    method: "POST",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(normalizedInput),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to create wallet bill: ${response.status}`));
  }

  return response.json();
}

export async function updateWalletBill(billId: string, input: WalletBillInput): Promise<{ bill: WalletBill }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const normalizedInput: WalletBillInput = {
    ...input,
    dueDate: normalizeTimestampInput(input.dueDate) ?? "",
    installments: input.installments?.map((installment) => ({
      ...installment,
      dueDate: normalizeTimestampInput(installment.dueDate),
      paidAt: normalizeTimestampValue(installment.paidAt),
    })),
  };
  const response = await fetch(`${getApiBaseUrl()}/wallet/bills/${billId}`, {
    method: "PATCH",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(normalizedInput),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to update wallet bill: ${response.status}`));
  }

  return response.json();
}

export async function deleteWalletBill(billId: string): Promise<{ id: string }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const response = await fetch(`${getApiBaseUrl()}/wallet/bills/${billId}`, {
    method: "DELETE",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to delete wallet bill: ${response.status}`));
  }

  return response.json();
}

export async function createWalletBillInstallment(
  billId: string,
  input: Omit<WalletBillInstallment, "id" | "billId">
): Promise<{ installment: WalletBillInstallment }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const normalizedInput = {
    ...input,
    dueDate: normalizeTimestampInput(input.dueDate),
    paidAt: normalizeTimestampValue(input.paidAt),
  };
  const response = await fetch(`${getApiBaseUrl()}/wallet/bills/${billId}/installments`, {
    method: "POST",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(normalizedInput),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to create bill installment: ${response.status}`));
  }

  return response.json();
}

export async function updateWalletBillInstallment(
  billId: string,
  installmentId: string,
  input: Omit<WalletBillInstallment, "id" | "billId">
): Promise<{ installment: WalletBillInstallment }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const normalizedInput = {
    ...input,
    dueDate: normalizeTimestampInput(input.dueDate),
    paidAt: normalizeTimestampValue(input.paidAt),
  };
  const response = await fetch(`${getApiBaseUrl()}/wallet/bills/${billId}/installments/${installmentId}`, {
    method: "PATCH",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify(normalizedInput),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to update bill installment: ${response.status}`));
  }

  return response.json();
}

export async function deleteWalletBillInstallment(billId: string, installmentId: string): Promise<{ id: string }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const response = await fetch(`${getApiBaseUrl()}/wallet/bills/${billId}/installments/${installmentId}`, {
    method: "DELETE",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to delete bill installment: ${response.status}`));
  }

  return response.json();
}

export async function getTaskBoard(projectId?: string): Promise<{ lanes: TaskBoardLane[]; projects: TaskProject[]; projectId: string; intakeRevision?: string }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const query = projectId ? `?projectId=${encodeURIComponent(projectId)}` : "";

  const response = await fetch(`${getApiBaseUrl()}/task-board${query}`, {
    method: "GET",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch task board: ${response.status}`);
  }

  const payload = (await response.json()) as {
    lanes?: TaskBoardLane[];
    projects?: TaskProject[];
    projectId?: string;
    intakeRevision?: string;
  };

  // Older environments return only `lanes`. Keep the current board usable
  // while the Task Projects API is being deployed.
  const legacyProject: TaskProject = { id: "legacy-general", title: "General" };
  const projects = payload.projects?.length ? payload.projects : [legacyProject];

  return {
    lanes: payload.lanes ?? [],
    projects,
    projectId: payload.projectId && projects.some((project) => project.id === payload.projectId)
      ? payload.projectId
      : projects[0].id,
    intakeRevision: payload.intakeRevision,
  };
}

export async function saveTaskBoard(lanes: TaskBoardLane[], projectId?: string, intakeRevision?: string): Promise<{ lanes: TaskBoardLane[] }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const normalizedLanes = lanes.map((lane) => ({
    ...lane,
    tasks: lane.tasks.map((task) => ({
      ...task,
      createdAt: normalizeTimestampInput(task.createdAt),
    })),
  }));

  const response = await fetch(`${getApiBaseUrl()}/task-board`, {
    method: "PUT",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify({ lanes: normalizedLanes, projectId, intakeRevision }),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to save task board: ${response.status}`));
  }

  return response.json();
}

export async function createTaskProject(title: string): Promise<{ project: TaskProject }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });

  const response = await fetch(`${getApiBaseUrl()}/task-board`, {
    method: "POST",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to create task project: ${response.status}`));
  }

  return response.json();
}

export async function deleteTaskProject(projectId: string): Promise<{ projectId: string }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const response = await fetch(`${getApiBaseUrl()}/task-board?projectId=${encodeURIComponent(projectId)}`, {
    method: "DELETE",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to delete task project: ${response.status}`));
  }

  return response.json();
}

export async function getFinancialHealth(): Promise<{
  entries: FinancialEntry[];
  taskFinancials: TaskFinancialSummary[];
}> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const response = await fetch(`${getApiBaseUrl()}/financial-health`, {
    method: "GET",
    headers: headers ?? { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch financial health: ${response.status}`);
  }

  return response.json();
}

export async function saveFinancialHealth(entries: FinancialEntry[]): Promise<{ entries: FinancialEntry[] }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const response = await fetch(`${getApiBaseUrl()}/financial-health`, {
    method: "PUT",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify({ entries }),
  });

  if (!response.ok) {
    throw new Error(await readApiError(response, `Failed to save financial health: ${response.status}`));
  }

  return response.json();
}

export type QuoteService = { id: string; amount: number; description: string };
export type QuoteDraft = {
  clientName: string;
  quoteDate: string;
  services: QuoteService[];
  installments: number;
  installmentAmount: number;
  paymentPlan: string;
  paymentMethods: string;
  notes: string;
};

export type QuoteTemplateContent = Pick<QuoteDraft, "installments" | "installmentAmount" | "paymentPlan" | "paymentMethods"> & {
  services: Array<Omit<QuoteService, "id">>;
};

export type QuoteTemplate = { id: string; name: string; content: QuoteTemplateContent };

export async function getQuoteDraft(): Promise<{ draft: QuoteDraft }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const response = await fetch(`${getApiBaseUrl()}/quote-draft`, { headers: headers ?? { "Content-Type": "application/json" } });
  if (!response.ok) throw new Error(await readApiError(response, `Failed to fetch quote draft: ${response.status}`));
  return response.json();
}

export async function saveQuoteDraft(draft: QuoteDraft): Promise<{ draft: QuoteDraft }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const response = await fetch(`${getApiBaseUrl()}/quote-draft`, {
    method: "PUT",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify({ draft }),
  });
  if (!response.ok) throw new Error(await readApiError(response, `Failed to save quote draft: ${response.status}`));
  return response.json();
}

export async function listQuoteTemplates(): Promise<{ templates: QuoteTemplate[] }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const response = await fetch(`${getApiBaseUrl()}/quote-templates`, {
    headers: headers ?? { "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(await readApiError(response, `Failed to load quote templates: ${response.status}`));
  return response.json();
}

export async function createQuoteTemplate(name: string, content: QuoteTemplateContent): Promise<{ template: QuoteTemplate }> {
  const headers = await getAuthHeaders({ includeJsonContentType: true });
  const response = await fetch(`${getApiBaseUrl()}/quote-templates`, {
    method: "POST",
    headers: headers ?? { "Content-Type": "application/json" },
    body: JSON.stringify({ name, content }),
  });
  if (!response.ok) throw new Error(await readApiError(response, `Failed to save quote template: ${response.status}`));
  return response.json();
}
