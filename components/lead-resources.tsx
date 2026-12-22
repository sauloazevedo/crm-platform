"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Copy, Download, Eye, FileText, Plus, Trash2 } from "lucide-react";
import {
  createLeadCompany,
  createLeadFile,
  deleteLeadCompany,
  deleteLeadFile,
  getLeadFiles,
  getLeadFile,
  requestLeadFileUpload,
  updateLeadCompany,
  updateLeadFile,
  type LeadCompanyInput,
  type LeadCompanyRecord,
  type LeadFileRecord,
} from "../lib/crm-api";
import { AddressAutocomplete } from "./address-autocomplete";
import { compressImageFile, isCompressibleImage } from "../lib/image-compression";
import styles from "./crm-shell.module.css";

const entityTypeOptions = [
  "PARTNERSHIP",
  "LLC (LIMITED LIABILITY COMPANY)",
  "S CORPORATION (S-CORP)",
  "C CORPORATION (C-CORP OR INC.)",
  "NONPROFIT ORGANIZATION",
  "OTHER",
];

const businessTypeOptions = [
  "Construction",
  "Real estate",
  "Rental & leasing",
  "Manufacturing",
  "Transportation & warehousing",
  "Finance & Insurance",
  "Health care & social assistance",
  "Accommodation & food service",
  "Wholesale-agent/broker",
  "Wholesale-other",
  "Retail",
  "Other",
];

const allowedLeadFileTypes = ["application/pdf", "image/jpeg", "image/png"];
const MAX_STORED_FILE_BYTES = 5_000_000;
const MAX_SOURCE_FILE_BYTES = 20_000_000;

const emptyCompany: LeadCompanyInput = {
  companyName: "",
  ein: "",
  filingDate: "",
  principalAddress: "",
  mailingAddress: "",
  entityType: "",
  businessType: "",
  otherDescription: "",
  partners: {},
};

type DraftFile = LeadFileRecord & {
  fileDataBase64?: string;
  uploadKey?: string;
};

type Props = {
  leadId?: string;
  companies: LeadCompanyRecord[];
  files: DraftFile[];
  onCompaniesChange: (companies: LeadCompanyRecord[]) => void;
  onFilesChange: (files: DraftFile[]) => void;
  sections?: Array<"companies" | "files">;
};

function formatDate(value?: string | null) {
  return value ? String(value).slice(0, 10) : "";
}

function formatDateTime(value?: string | null) {
  if (!value) {
    return "Pending upload";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatFileSize(value?: number | null) {
  const bytes = Number(value);

  if (!Number.isFinite(bytes) || bytes <= 0) {
    return "Size unavailable";
  }
  if (bytes < 1_000) {
    return `${bytes} B`;
  }
  if (bytes < 1_000_000) {
    return `${(bytes / 1_000).toFixed(bytes < 10_000 ? 1 : 0)} KB`;
  }
  return `${(bytes / 1_000_000).toFixed(1)} MB`;
}

function fileExtension(file: Pick<LeadFileRecord, "fileName" | "originalFileName" | "contentType">) {
  const name = file.originalFileName || file.fileName || "";
  const match = name.match(/\.([^.]+)$/);

  if (match?.[1]) {
    return match[1].toUpperCase();
  }

  const extensionByType: Record<string, string> = {
    "application/pdf": "PDF",
    "image/jpeg": "JPG",
    "image/png": "PNG",
  };
  return extensionByType[file.contentType || ""] || "FILE";
}

function getPartnerValues(partners?: Record<string, string> | string[] | null) {
  if (Array.isArray(partners)) {
    return partners;
  }

  return Object.values(partners ?? {});
}

function addPartnerValue(partners: Record<string, string> | string[] | undefined, partner: string) {
  const values = [...getPartnerValues(partners), partner.trim()].filter(Boolean);

  return values.reduce<Record<string, string>>((acc, value, index) => {
    acc[`partner_${index + 1}`] = value;
    return acc;
  }, {});
}

function buildFileDataUrl(file: { contentType?: string | null; fileDataBase64?: string }) {
  if (!file.fileDataBase64) {
    return null;
  }

  return `data:${file.contentType || "application/octet-stream"};base64,${file.fileDataBase64}`;
}

function buildFileBlobUrl(file: { contentType?: string | null; fileDataBase64?: string }) {
  if (!file.fileDataBase64) {
    return null;
  }

  const byteCharacters = atob(file.fileDataBase64);
  const byteNumbers = new Array(byteCharacters.length);

  for (let index = 0; index < byteCharacters.length; index += 1) {
    byteNumbers[index] = byteCharacters.charCodeAt(index);
  }

  const blob = new Blob([new Uint8Array(byteNumbers)], {
    type: file.contentType || "application/octet-stream",
  });

  return URL.createObjectURL(blob);
}

function removePartnerValue(partners: Record<string, string> | string[] | undefined, partnerIndex: number) {
  return getPartnerValues(partners)
    .filter((_, index) => index !== partnerIndex)
    .reduce<Record<string, string>>((acc, value, index) => {
      acc[`partner_${index + 1}`] = value;
      return acc;
    }, {});
}

export function LeadResources({
  leadId,
  companies,
  files,
  onCompaniesChange,
  onFilesChange,
  sections = ["companies", "files"],
}: Props) {
  const [resourceMessage, setResourceMessage] = useState<string | null>(null);
  const [partnerDrafts, setPartnerDrafts] = useState<Record<string, string>>({});
  const [collapsedCompanies, setCollapsedCompanies] = useState<Record<string, boolean>>({});

  async function getFileWithData(fileId: string) {
    const existing = files.find((item) => item.id === fileId);

    if (!existing) {
      throw new Error("File not found.");
    }

    if (existing.fileDataBase64 || !leadId || fileId.startsWith("draft-")) {
      return existing;
    }

    try {
      const response = await getLeadFile(leadId, fileId);
      const hydrated = { ...existing, ...response.file };
      onFilesChange(files.map((item) => (item.id === fileId ? hydrated : item)));
      return hydrated;
    } catch (error) {
      // Recover from deployments where the single-file route is unavailable.
      const response = await getLeadFiles(leadId);
      const listedFile = response.files.find((item) => item.id === fileId);
      if (!listedFile?.fileDataBase64) {
        throw error;
      }

      const hydrated = { ...existing, ...listedFile };
      onFilesChange(files.map((item) => (item.id === fileId ? hydrated : item)));
      return hydrated;
    }
  }

  async function viewFile(fileId: string) {
    setResourceMessage(null);
    // Open the tab synchronously while this still counts as a user gesture.
    // Opening it after the API request is commonly blocked as a pop-up.
    const previewWindow = window.open("", "_blank");

    if (!previewWindow) {
      setResourceMessage("Your browser blocked the file preview. Allow pop-ups and try again.");
      return;
    }

    previewWindow.opener = null;
    previewWindow.document.title = "Loading file preview…";

    try {
      const file = await getFileWithData(fileId);
      const objectUrl = buildFileBlobUrl(file);

      if (!objectUrl) {
        previewWindow.document.body.textContent = "We could not open this file preview.";
        setResourceMessage("We could not open this file preview.");
        return;
      }

      previewWindow.document.title = file.originalFileName || file.fileName || "File preview";
      previewWindow.document.body.replaceChildren();
      previewWindow.document.body.style.margin = "0";
      previewWindow.document.body.style.background = "#1f2933";

      const preview = document.createElement(file.contentType?.startsWith("image/") ? "img" : "embed");
      preview.setAttribute("src", objectUrl);
      preview.setAttribute("aria-label", previewWindow.document.title);
      preview.style.width = "100%";
      preview.style.height = "100vh";
      if (preview instanceof HTMLImageElement) {
        preview.style.objectFit = "contain";
      } else {
        preview.setAttribute("type", file.contentType || "application/octet-stream");
      }
      previewWindow.document.body.appendChild(preview);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    } catch (error) {
      previewWindow.document.body.textContent = "We could not open this file preview.";
      console.warn("[LeadResources] failed to preview file:", error);
      setResourceMessage("We could not open this file preview.");
    }
  }

  async function downloadFile(fileId: string) {
    setResourceMessage(null);

    try {
      const file = await getFileWithData(fileId);
      const objectUrl = buildFileBlobUrl(file) ?? buildFileDataUrl(file);

      if (!objectUrl) {
        setResourceMessage("We could not download this file.");
        return;
      }

      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = file.originalFileName || file.fileName || "file";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (objectUrl.startsWith("blob:")) {
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      }
    } catch (error) {
      console.warn("[LeadResources] failed to download file:", error);
      setResourceMessage("We could not download this file.");
    }
  }

  function updateCompanyLocally(companyId: string, patch: Partial<LeadCompanyInput>) {
    onCompaniesChange(companies.map((company) => (company.id === companyId ? { ...company, ...patch } : company)));
  }

  async function addCompany() {
    setResourceMessage(null);
    const draft = { ...emptyCompany, companyName: "New company" };

    if (!leadId) {
      onCompaniesChange([
        { ...draft, id: `draft-${crypto.randomUUID()}`, leadId: "draft", createdAt: new Date().toISOString() },
        ...companies,
      ]);
      return;
    }

    try {
      const response = await createLeadCompany(leadId, draft);
      onCompaniesChange([response.company, ...companies]);
      setResourceMessage("Company saved and linked to this lead.");
    } catch (error) {
      console.warn("[LeadResources] failed to create company:", error);
      setResourceMessage("We could not create this company yet. Please try again.");
    }
  }

  async function updateCompany(companyId: string, patch: Partial<LeadCompanyInput>) {
    setResourceMessage(null);
    const nextCompanies = companies.map((company) => (company.id === companyId ? { ...company, ...patch } : company));
    onCompaniesChange(nextCompanies);

    if (!leadId || companyId.startsWith("draft-")) {
      return;
    }

    const nextCompany = nextCompanies.find((company) => company.id === companyId);

    if (!nextCompany) {
      return;
    }

    try {
      const response = await updateLeadCompany(leadId, companyId, nextCompany);
      onCompaniesChange(nextCompanies.map((company) => (company.id === companyId ? response.company : company)));
      setResourceMessage("Company changes saved.");
    } catch (error) {
      console.warn("[LeadResources] failed to update company:", error);
      setResourceMessage("We could not save the company update yet.");
    }
  }

  async function removeCompany(companyId: string) {
    setResourceMessage(null);
    onCompaniesChange(companies.filter((company) => company.id !== companyId));

    if (leadId && !companyId.startsWith("draft-")) {
      try {
        await deleteLeadCompany(leadId, companyId);
      } catch (error) {
        console.warn("[LeadResources] failed to delete company:", error);
        setResourceMessage("We could not delete this company yet.");
      }
    }
  }

  async function copyCompanyAddress(address?: string) {
    if (address) {
      await navigator.clipboard.writeText(address);
    }
  }

  async function addPartner(companyId: string) {
    const partner = partnerDrafts[companyId]?.trim();

    if (!partner) {
      return;
    }

    const company = companies.find((item) => item.id === companyId);

    if (!company) {
      return;
    }

    setPartnerDrafts((current) => ({ ...current, [companyId]: "" }));
    await updateCompany(companyId, {
      partners: addPartnerValue(company.partners, partner),
    });
  }

  async function removePartner(companyId: string, partnerIndex: number) {
    const company = companies.find((item) => item.id === companyId);

    if (!company) {
      return;
    }

    await updateCompany(companyId, {
      partners: removePartnerValue(company.partners, partnerIndex),
    });
  }

  function toggleCompany(companyId: string) {
    setCollapsedCompanies((current) => ({ ...current, [companyId]: !current[companyId] }));
  }

  async function addFile(event: React.ChangeEvent<HTMLInputElement>) {
    setResourceMessage(null);
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    if (!allowedLeadFileTypes.includes(file.type)) {
      setResourceMessage("Upload only PDF, JPG, or PNG files.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_SOURCE_FILE_BYTES) {
      setResourceMessage("Upload files smaller than 20 MB.");
      event.target.value = "";
      return;
    }

    let fileDataBase64 = "";
    let contentType = file.type;
    let fileSize = file.size;
    const draftName = file.name.replace(/\.[^.]+$/, "") || file.name;

    try {
      if (isCompressibleImage(file)) {
        setResourceMessage("Optimizing image before upload...");
        const compressed = await compressImageFile(file, {
          maxBytes: MAX_STORED_FILE_BYTES,
          maxDimension: 1800,
          initialQuality: 0.86,
          minQuality: 0.58,
        });

        fileDataBase64 = compressed.base64;
        contentType = compressed.contentType;
        fileSize = compressed.size;
      } else {
        setResourceMessage("Sending PDF for secure optimization...");
        const upload = await requestLeadFileUpload({
          contentType: file.type,
          fileSize: file.size,
        });
        const uploadResponse = await fetch(upload.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type },
          body: file,
        });

        if (!uploadResponse.ok) {
          throw new Error(`PDF source upload failed: ${uploadResponse.status}`);
        }

        if (!leadId) {
          onFilesChange([
            {
              id: `draft-${crypto.randomUUID()}`,
              leadId: "draft",
              fileName: draftName,
              originalFileName: file.name,
              contentType: file.type,
              fileSize: file.size,
              uploadedAt: new Date().toISOString(),
              uploadKey: upload.objectKey,
            },
            ...files,
          ]);
          event.target.value = "";
          setResourceMessage("PDF ready to be optimized when the lead is saved.");
          return;
        }

        const response = await createLeadFile(leadId, {
          fileName: draftName,
          originalFileName: file.name,
          contentType: file.type,
          fileSize: file.size,
          uploadKey: upload.objectKey,
        });
        onFilesChange([response.file, ...files]);
        event.target.value = "";
        setResourceMessage("PDF optimized and uploaded.");
        return;
      }
    } catch (error) {
      console.warn("[LeadResources] failed to prepare file upload:", error);
      setResourceMessage(error instanceof Error ? error.message : "We could not prepare this file for upload.");
      event.target.value = "";
      return;
    }

    if (!leadId) {
      onFilesChange([
        {
          id: `draft-${crypto.randomUUID()}`,
          leadId: "draft",
          fileName: draftName,
          originalFileName: file.name,
          contentType,
          fileSize,
          uploadedAt: new Date().toISOString(),
          fileDataBase64,
        },
        ...files,
      ]);
      event.target.value = "";
      return;
    }

    try {
      const response = await createLeadFile(leadId, {
        fileName: draftName,
        originalFileName: file.name,
        contentType,
        fileSize,
        fileDataBase64,
      });

      onFilesChange([response.file, ...files]);
      event.target.value = "";
      setResourceMessage("Image optimized and uploaded.");
    } catch (error) {
      console.warn("[LeadResources] failed to upload file:", error);
      setResourceMessage(error instanceof Error ? error.message : "We could not upload this file yet.");
    }
  }

  async function renameFile(fileId: string, fileName: string) {
    setResourceMessage(null);
    const nextFiles = files.map((file) => (file.id === fileId ? { ...file, fileName } : file));
    onFilesChange(nextFiles);

    if (leadId && !fileId.startsWith("draft-")) {
      try {
        const response = await updateLeadFile(leadId, fileId, { fileName });
        onFilesChange(nextFiles.map((file) => (file.id === fileId ? response.file : file)));
      } catch (error) {
        console.warn("[LeadResources] failed to rename file:", error);
        setResourceMessage("We could not rename this file yet.");
      }
    }
  }

  async function removeFile(fileId: string) {
    setResourceMessage(null);
    onFilesChange(files.filter((file) => file.id !== fileId));

    if (leadId && !fileId.startsWith("draft-")) {
      try {
        await deleteLeadFile(leadId, fileId);
      } catch (error) {
        console.warn("[LeadResources] failed to delete file:", error);
        setResourceMessage("We could not delete this file yet.");
      }
    }
  }

  return (
    <>
      {sections.includes("companies") ? (
        <section className={styles.intakeSectionStack}>
          <div className={styles.sectionTitleRow}>
            <h3>Company</h3>
            <button type="button" onClick={addCompany} aria-label="Add company">
              <Plus size={19} />
            </button>
          </div>
          {resourceMessage ? <p className={styles.resourceMessage}>{resourceMessage}</p> : null}

          <div className={styles.companyStack}>
            {companies.map((company) => {
              const isCollapsed = collapsedCompanies[company.id] ?? true;

              return (
                <article key={company.id} className={styles.companyCard}>
                  <div className={styles.companyHeader}>
                    <button
                      type="button"
                      className={styles.companyToggleButton}
                      onClick={() => toggleCompany(company.id)}
                      aria-label={isCollapsed ? "Open company details" : "Close company details"}
                    >
                      {isCollapsed ? <ChevronRight size={19} /> : <ChevronDown size={19} />}
                    </button>
                    <input
                      value={company.companyName}
                      onBlur={(event) =>
                        updateCompany(company.id, { companyName: event.target.value.trim() || "New company" })
                      }
                      onChange={(event) =>
                        onCompaniesChange(
                          companies.map((item) =>
                            item.id === company.id ? { ...item, companyName: event.target.value } : item
                          )
                        )
                      }
                      placeholder="Company"
                    />
                    <select
                      value={company.entityType ?? ""}
                      onChange={(event) => updateCompany(company.id, { entityType: event.target.value })}
                      aria-label="Type of entity"
                    >
                      <option value="">Type of entity</option>
                      {entityTypeOptions.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                    <button type="button" onClick={() => removeCompany(company.id)} aria-label="Delete company">
                      <Trash2 size={18} />
                    </button>
                  </div>

                  {!isCollapsed ? (
                    <>
                      <div className={styles.companyGrid}>
                        <label>
                          <span>EIN</span>
                          <input
                            value={company.ein ?? ""}
                            onChange={(event) => updateCompanyLocally(company.id, { ein: event.target.value })}
                            onBlur={(event) => void updateCompany(company.id, { ein: event.target.value })}
                            placeholder="EIN"
                          />
                        </label>
                        <label>
                          <span>Filing Date</span>
                          <input
                            type="date"
                            value={formatDate(company.filingDate)}
                            onChange={(event) => updateCompany(company.id, { filingDate: event.target.value })}
                          />
                        </label>
                        <label className={styles.companyFull}>
                          <span>Principal Address</span>
                          <div className={styles.copyInputWrap}>
                            <AddressAutocomplete
                              value={company.principalAddress ?? ""}
                              onChange={(principalAddress) => updateCompanyLocally(company.id, { principalAddress })}
                              onBlur={() =>
                                void updateCompany(company.id, { principalAddress: company.principalAddress ?? "" })
                              }
                              placeholder="Principal Address"
                            />
                            <button
                              type="button"
                              onClick={() => copyCompanyAddress(company.principalAddress)}
                              aria-label="Copy principal address"
                            >
                              <Copy size={17} />
                            </button>
                          </div>
                        </label>
                        <label className={styles.companyFull}>
                          <span>Mailing Address</span>
                          <div className={styles.copyInputWrap}>
                            <AddressAutocomplete
                              value={company.mailingAddress ?? ""}
                              onChange={(mailingAddress) => updateCompanyLocally(company.id, { mailingAddress })}
                              onBlur={() =>
                                void updateCompany(company.id, { mailingAddress: company.mailingAddress ?? "" })
                              }
                              placeholder="Mailing Address"
                            />
                            <button
                              type="button"
                              onClick={() => copyCompanyAddress(company.mailingAddress)}
                              aria-label="Copy mailing address"
                            >
                              <Copy size={17} />
                            </button>
                          </div>
                        </label>
                        <label>
                          <span>Business Type</span>
                          <select
                            value={company.businessType ?? ""}
                            onChange={(event) => updateCompany(company.id, { businessType: event.target.value })}
                          >
                            <option value="">Select one</option>
                            {businessTypeOptions.map((option) => (
                              <option key={option} value={option}>{option}</option>
                            ))}
                          </select>
                        </label>
                        <label>
                          <span>Other (Specify)</span>
                          <input
                            value={company.otherDescription ?? ""}
                            onChange={(event) =>
                              updateCompanyLocally(company.id, { otherDescription: event.target.value })
                            }
                            onBlur={(event) =>
                              void updateCompany(company.id, { otherDescription: event.target.value })
                            }
                            placeholder="Other"
                          />
                        </label>
                      </div>

                      <div className={styles.partnersBlock}>
                        <h4>Partners</h4>
                        <div className={styles.partnerInputRow}>
                          <input
                            value={partnerDrafts[company.id] ?? ""}
                            onBlur={(event) =>
                              setPartnerDrafts((current) => ({ ...current, [company.id]: event.target.value.trim() }))
                            }
                            onChange={(event) =>
                              setPartnerDrafts((current) => ({ ...current, [company.id]: event.target.value }))
                            }
                            placeholder="Select clients"
                          />
                          <button type="button" onClick={() => addPartner(company.id)}>
                            Add
                          </button>
                        </div>
                        {getPartnerValues(company.partners).map((partner, index) => (
                          <span key={`${partner}-${index}`}>
                            {partner}
                            <button
                              type="button"
                              onClick={() => removePartner(company.id, index)}
                              aria-label={`Remove ${partner}`}
                            >
                              <Trash2 size={15} />
                            </button>
                          </span>
                        ))}
                      </div>
                    </>
                  ) : null}
                </article>
              );
            })}

            {companies.length === 0 ? <p className={styles.fileHint}>No companies attached yet.</p> : null}
          </div>
        </section>
      ) : null}

      {sections.includes("files") ? (
        <section className={styles.intakeSectionStack}>
          <h3>Uploaded files</h3>
          {resourceMessage && !sections.includes("companies") ? (
            <p className={styles.resourceMessage}>{resourceMessage}</p>
          ) : null}
          <div className={styles.filePreview}>
            <label className={styles.uploadButton}>
              Click to upload a file
              <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={addFile} />
            </label>
            <button type="button" aria-label="File upload helper">
              <FileText size={17} />
              Add
            </button>
          </div>

          <p className={styles.fileHint}>Files List ({files.length})</p>
          <div className={styles.filesList}>
            {files.map((file) => (
              <div key={file.id} className={styles.fileRow}>
                <input
                  value={file.fileName}
                  onBlur={(event) =>
                    renameFile(file.id, event.target.value.trim() || file.originalFileName || "Uploaded file")
                  }
                  onChange={(event) =>
                    onFilesChange(
                      files.map((item) => (item.id === file.id ? { ...item, fileName: event.target.value } : item))
                    )
                  }
                  aria-label="File name"
                />
                <div className={styles.fileDetails}>
                  <span>{formatDateTime(file.uploadedAt)}</span>
                  <span className={styles.fileMeta}>{fileExtension(file)} · {formatFileSize(file.fileSize)}</span>
                </div>
                <div className={styles.fileActionGroup}>
                  <button type="button" onClick={() => void viewFile(file.id)} aria-label="View file">
                    <Eye size={17} />
                  </button>
                  <button type="button" onClick={() => void downloadFile(file.id)} aria-label="Download file">
                    <Download size={17} />
                  </button>
                </div>
                <button type="button" onClick={() => removeFile(file.id)} aria-label="Delete file">
                  <Trash2 size={17} />
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
