"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Archive, Bot, Check, CheckCheck, ChevronLeft, CircleAlert, Download, FileText, ImagePlus, LoaderCircle, MessageCircle, MoreHorizontal, Paperclip, Phone, RefreshCw, Reply, Search, Send, Smile, Star, Tag, Trash2, UserRound, Volume2, X } from "lucide-react";
import { assignWhatsAppConversation, claimWhatsAppConversation, completeWhatsAppOnboarding, createLeadFile, createWhatsAppMediaUpload, createWhatsAppQuickReply, deleteWhatsAppConversation, deleteWhatsAppMessage, deleteWhatsAppQuickReply, getWhatsAppConversation, getWhatsAppConversations, getWhatsAppMedia, getWhatsAppOnboardingConfig, getWhatsAppQuickReplies, getWorkspaceAccessUsers, inviteWorkspaceUser, releaseWhatsAppConversationToAi, removeWorkspaceAccessUser, resolveWhatsAppConversation, sendWhatsAppMedia, sendWhatsAppMessage, toggleWhatsAppConversationArchive, toggleWhatsAppConversationPriority, toggleWhatsAppConversationStar, waitWhatsAppConversationUpdates, type WhatsAppAutomationLog, type WhatsAppConversation, type WhatsAppMessage, type WhatsAppQuickReply, type WhatsAppOnboardingConfig, type WorkspaceAccessUser } from "../lib/crm-api";
import styles from "./whatsapp-inbox-shell.module.css";
import overrideStyles from "./whatsapp-inbox-overrides.module.css";
import { WhatsAppCrmPanel } from "./whatsapp-crm-panel";
import { useAuth } from "../contexts/AuthContext";

const statusLabel: Record<WhatsAppConversation["status"], string> = { open: "Em atendimento", pending_ai: "IA disponível", pending_human: "Aguardando equipe", resolved: "Resolvida" };

function initials(name: string) { return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "WA"; }
function formatTime(value: string | null) { if (!value) return ""; const date = new Date(value); return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(date); }
function normalizedMime(file: File) { return file.type.toLowerCase().split(";", 1)[0].trim(); }
function mediaTypeFor(file: File): "image" | "sticker" | "video" | "audio" | "document" { const mime = normalizedMime(file); if (mime === "image/webp") return "sticker"; if (mime.startsWith("image/")) return "image"; if (mime.startsWith("video/")) return "video"; if (mime.startsWith("audio/")) return "audio"; return "document"; }
function validateOutgoingFile(file: File) {
  const mime = normalizedMime(file);
  const messageType = mediaTypeFor(file);
  const limits: Record<string, number> = { image: 5 * 1024 * 1024, sticker: 500 * 1024, video: 16 * 1024 * 1024, audio: 16 * 1024 * 1024, document: 32 * 1024 * 1024 };
  const supported = messageType === "image" ? ["image/jpeg", "image/png"] : messageType === "sticker" ? ["image/webp"] : messageType === "video" ? ["video/mp4", "video/3gpp"] : messageType === "audio" ? ["audio/aac", "audio/mp4", "audio/mpeg", "audio/amr", "audio/ogg", "audio/opus"] : null;
  if (supported && !supported.includes(mime)) return `Formato não suportado pelo WhatsApp: ${mime || "desconhecido"}.`;
  if (file.size > limits[messageType]) return messageType === "sticker" ? "O sticker precisa ter no máximo 500 KB." : `O arquivo precisa ter no máximo ${messageType === "image" ? "5" : "16"} MB.`;
  return null;
}
function isRenderableMedia(message: WhatsAppMessage) { return ["image", "sticker", "video", "audio", "document"].includes(message.messageType || ""); }
function deliveryNotice(message: WhatsAppMessage) {
  if (message.direction !== "outbound") return null;
  const status = message.deliveryStatus || message.status;
  if (status === "failed" || message.deliveryErrorCode) {
    if (message.deliveryErrorCode === 131047) return "Não enviada: a janela de atendimento de 24 horas expirou. O cliente precisa responder novamente ou será necessário usar um template aprovado.";
    if (message.deliveryErrorCode === 131005) return "Não enviada (Meta 131005): autorização recusada. Verifique o token, as permissões do app, a WABA e o Phone Number ID no Secrets Manager.";
    return `Não enviada${message.deliveryError ? `: ${message.deliveryError}` : "."}`;
  }
  return null;
}
function deliverySucceeded(message: WhatsAppMessage) { return message.direction === "outbound" && ["delivered", "read"].includes(message.deliveryStatus || message.status || ""); }
function deliveryFailed(message: WhatsAppMessage) { return message.direction === "outbound" && ((message.deliveryStatus || message.status) === "failed" || Boolean(message.deliveryErrorCode)); }
function mediaFailureNotice(message: WhatsAppMessage) {
  if (!message.mediaError) return null;
  if (message.mediaError.includes("code 190") || message.mediaError.includes("401")) return "Token do WhatsApp expirado ou inválido. Atualize o token no Secrets Manager.";
  return message.mediaError;
}

function workspaceUserName(user: WorkspaceAccessUser) {
  return [user.firstName, user.lastName].filter(Boolean).join(" ") || user.email;
}

const responsiblePalette: Record<string, string> = {
  blue: "#168aaf",
  pink: "#d85c93",
  green: "#3c9b72",
  orange: "#d9823b",
  purple: "#7a69b8",
  teal: "#3a9e9a",
};

function responsibleColor(user?: WorkspaceAccessUser | null) {
  return responsiblePalette[user?.whatsappColor || "blue"] || responsiblePalette.blue;
}

function responsibleForConversation(conversation: WhatsAppConversation, users: WorkspaceAccessUser[]) {
  const assignedName = conversation.assignedName?.trim().toLowerCase();
  return users.find((user) => user.id === conversation.assignedTo || (assignedName && workspaceUserName(user).toLowerCase() === assignedName)) || null;
}

function ResponsibleDock({ selected, users, onUsersChange, onAssigned }: { selected: WhatsAppConversation; users: WorkspaceAccessUser[]; onUsersChange: (users: WorkspaceAccessUser[]) => void; onAssigned: (conversation: WhatsAppConversation) => void }) {
  const [open, setOpen] = useState(false); const [inviteOpen, setInviteOpen] = useState(false); const [inviteEmail, setInviteEmail] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  async function assign(userId: string | null) { setBusy(true); try { const response = await assignWhatsAppConversation(selected.id, userId); onAssigned(response.conversation); setOpen(false); setError(null); } catch (assignError) { setError(assignError instanceof Error ? assignError.message : "Não foi possível atribuir o atendimento."); } finally { setBusy(false); } }
  async function invite(event: React.FormEvent) { event.preventDefault(); if (!inviteEmail.trim()) return; setBusy(true); try { await inviteWorkspaceUser({ email: inviteEmail.trim().toLowerCase(), role: "preparer" }); const response = await getWorkspaceAccessUsers(); onUsersChange(response.users); setInviteEmail(""); setInviteOpen(false); setError(null); } catch (inviteError) { setError(inviteError instanceof Error ? inviteError.message : "Não foi possível adicionar o atendente."); } finally { setBusy(false); } }
  async function remove(user: WorkspaceAccessUser) { if (user.isCurrentUser || user.role === "owner" || !window.confirm(`Remover ${workspaceUserName(user)} do workspace?`)) return; setBusy(true); try { await removeWorkspaceAccessUser(user.id); onUsersChange(users.filter((item) => item.id !== user.id)); if (selected.assignedTo === user.id) await assign(null); } catch (removeError) { setError(removeError instanceof Error ? removeError.message : "Não foi possível remover o atendente."); } finally { setBusy(false); } }
  const selectedUser = responsibleForConversation(selected, users);
  return <div className={styles.responsibleDock}><button type="button" className={styles.responsibleTrigger} style={{ "--responsible-color": responsibleColor(selectedUser) } as Record<string, string>} onClick={() => setOpen((value) => !value)} title="Escolher responsável"><span className={styles.responsibleDot} /> <UserRound size={14} /> Responsável: {selected.assignedName || "Não atribuído"}<ChevronLeft size={14} className={open ? styles.rotate : ""} /></button>{open ? <div className={styles.responsibleMenu}><strong>Quem está atendendo?</strong><button type="button" onClick={() => void assign(null)} disabled={busy}>Não atribuído</button>{users.map((user) => <div key={user.id} className={styles.responsibleItem}><button type="button" onClick={() => void assign(user.id)} disabled={busy}><span className={styles.responsibleUserLine}><i className={styles.responsibleDot} style={{ background: responsibleColor(user) }} />{workspaceUserName(user)}</span><small>{user.email}</small></button>{!user.isCurrentUser && user.role !== "owner" ? <button type="button" className={styles.deleteMember} onClick={() => void remove(user)} disabled={busy} title={`Excluir ${workspaceUserName(user)}`}><Trash2 size={14} /></button> : null}</div>)}<button type="button" className={styles.addMember} onClick={() => setInviteOpen(true)}>＋ Adicionar atendente</button>{error ? <small className={styles.inlineError}>{error}</small> : null}</div> : null}{inviteOpen ? <div className={styles.modalBackdrop} onClick={() => setInviteOpen(false)}><form className={styles.modalCard} onSubmit={invite} onClick={(event) => event.stopPropagation()}><button type="button" className={styles.modalClose} onClick={() => setInviteOpen(false)} aria-label="Fechar popup">×</button><h3>Adicionar atendente</h3><p>Envie um convite para um novo membro do workspace.</p><input type="email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} placeholder="email@empresa.com" required /><button type="submit" disabled={busy}>{busy ? "Adicionando…" : "Adicionar"}</button></form></div> : null}</div>;
}

function QuickReplyDock({ onInsert }: { onInsert: (body: string) => void }) {
  const [open, setOpen] = useState(false); const [replies, setReplies] = useState<WhatsAppQuickReply[]>([]); const [modalOpen, setModalOpen] = useState(false); const [title, setTitle] = useState(""); const [body, setBody] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  async function load() { try { const response = await getWhatsAppQuickReplies(); setReplies(response.quickReplies); } catch { setError("Não foi possível carregar as respostas rápidas."); } }
  useEffect(() => { void load(); }, []);
  async function add(event: React.FormEvent) { event.preventDefault(); if (!title.trim() || !body.trim()) return; setBusy(true); try { const response = await createWhatsAppQuickReply(title.trim(), body.trim()); setReplies((current) => [...current, response.quickReply]); setTitle(""); setBody(""); setModalOpen(false); setError(null); } catch (addError) { setError(addError instanceof Error ? addError.message : "Não foi possível salvar a resposta rápida."); } finally { setBusy(false); } }
  async function remove(reply: WhatsAppQuickReply) { if (!window.confirm(`Excluir a resposta “${reply.title}”?`)) return; setBusy(true); try { await deleteWhatsAppQuickReply(reply.id); setReplies((current) => current.filter((item) => item.id !== reply.id)); } catch (deleteError) { setError(deleteError instanceof Error ? deleteError.message : "Não foi possível excluir a resposta rápida."); } finally { setBusy(false); } }
  return <div className={styles.quickReplyDock}><button type="button" className={styles.quickReplyTrigger} onClick={() => setOpen((value) => !value)} title="Abrir respostas rápidas"><MessageCircle size={15} /> Respostas rápidas</button>{open ? <div className={`${styles.quickReplyMenu} ${overrideStyles.quickReplyMenu}`}><div className={styles.quickReplyMenuHeader}><strong>Mensagens prontas</strong><button type="button" onClick={() => setModalOpen(true)}>＋ Add</button></div>{replies.length === 0 ? <p className={styles.quickReplyEmpty}>Nenhuma mensagem cadastrada.</p> : replies.map((reply) => <div className={styles.quickReplyItem} key={reply.id}><button type="button" onClick={() => { onInsert(reply.body); setOpen(false); }}>{reply.title}<span>{reply.body}</span></button><button type="button" className={styles.deleteReply} onClick={() => void remove(reply)} disabled={busy} title={`Excluir ${reply.title}`}><Trash2 size={14} /></button></div>)}{error ? <small className={styles.inlineError}>{error}</small> : null}</div> : null}{modalOpen ? <div className={styles.modalBackdrop} onClick={() => setModalOpen(false)}><form className={styles.modalCard} onSubmit={add} onClick={(event) => event.stopPropagation()}><button type="button" className={styles.modalClose} onClick={() => setModalOpen(false)} aria-label="Fechar popup">×</button><h3>Adicionar resposta rápida</h3><p>Escreva uma mensagem que poderá ser revisada e usada nos atendimentos.</p><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Nome da mensagem" maxLength={120} required /><textarea value={body} onChange={(event) => setBody(event.target.value)} placeholder="Texto da mensagem" maxLength={4096} rows={6} required /><button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar mensagem"}</button></form></div> : null}</div>;
}

type FacebookLoginResponse = { authResponse?: { code?: string } };
type FacebookSdk = { init: (options: { appId: string; autoLogAppEvents: boolean; xfbml: boolean; version: string }) => void; login: (callback: (response: FacebookLoginResponse) => void, options: Record<string, unknown>) => void };
type SignupSession = { waba_id?: string; phone_number_id?: string; business_id?: string };

declare global {
  interface Window { FB?: FacebookSdk; fbAsyncInit?: () => void; }
}

function WhatsAppOnboardingButton() {
  const [config, setConfig] = useState<WhatsAppOnboardingConfig | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const sessionRef = useRef<SignupSession | null>(null);
  const codeRef = useRef<string | null>(null);
  const finishingRef = useRef(false);

  useEffect(() => {
    void getWhatsAppOnboardingConfig().then(setConfig).catch(() => setConfig(null));
  }, []);

  useEffect(() => {
    if (!config?.enabled || !config.appId) return;
    const initialize = () => window.FB?.init({ appId: config.appId, autoLogAppEvents: true, xfbml: true, version: config.graphApiVersion });
    if (window.FB) { initialize(); return; }
    const existing = document.querySelector<HTMLScriptElement>("script[data-meta-facebook-sdk]");
    if (existing) { existing.addEventListener("load", initialize, { once: true }); return () => existing.removeEventListener("load", initialize); };
    window.fbAsyncInit = initialize;
    const script = document.createElement("script");
    script.async = true; script.defer = true; script.crossOrigin = "anonymous"; script.src = "https://connect.facebook.net/en_US/sdk.js"; script.dataset.metaFacebookSdk = "true";
    document.body.appendChild(script);
    return () => { if (window.fbAsyncInit === initialize) window.fbAsyncInit = undefined; };
  }, [config]);

  async function finishIfReady() {
    const session = sessionRef.current;
    const code = codeRef.current;
    if (!session?.waba_id || !session.phone_number_id || !code || finishingRef.current) return;
    finishingRef.current = true;
    setBusy(true);
    setNotice("Concluindo a conexão segura com a Meta…");
    try {
      await completeWhatsAppOnboarding({ code, wabaId: session.waba_id, phoneNumberId: session.phone_number_id, businessId: session.business_id, event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" });
      setNotice("WhatsApp conectado. Mantenha o aplicativo do celular aberto enquanto a sincronização termina.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Não foi possível concluir a conexão do WhatsApp.");
    } finally {
      setBusy(false);
      finishingRef.current = false;
    }
  }

  useEffect(() => {
    if (!config?.enabled) return;
    const onMessage = (event: MessageEvent) => {
      if (!event.origin.endsWith("facebook.com")) return;
      try {
        const data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
        if (data?.type !== "WA_EMBEDDED_SIGNUP") return;
        const session = data.data as SignupSession | undefined;
        if (session) sessionRef.current = session;
        void finishIfReady();
      } catch {
        // Ignore unrelated postMessage payloads from the Meta popup.
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  });

  function launch() {
    if (!config || !window.FB) { setNotice("A janela de conexão ainda está carregando. Tente novamente em alguns segundos."); return; }
    setNotice(null); sessionRef.current = null; codeRef.current = null;
    window.FB.login((response) => {
      const code = response.authResponse?.code;
      if (!code) { setNotice("A conexão foi cancelada ou não retornou autorização."); return; }
      codeRef.current = code;
      void finishIfReady();
    }, {
      config_id: config.configId,
      response_type: "code",
      override_default_response_type: true,
      extras: { setup: {}, featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" },
    });
  }

  if (!config?.enabled) return null;
  return <div className={styles.onboardingDock}><button type="button" className={styles.connectWhatsAppButton} onClick={launch} disabled={busy} title="Conectar o número do WhatsApp Business ao CRM mantendo o app do celular">{busy ? <LoaderCircle size={15} className={styles.spin} /> : <MessageCircle size={15} />} {busy ? "Conectando…" : "Conectar WhatsApp"}</button>{notice ? <small>{notice}</small> : null}</div>;
}

function WhatsAppMedia({ message, onImageClick }: { message: WhatsAppMessage; onImageClick?: (message: WhatsAppMessage, src: string) => void }) {
  const [src, setSrc] = useState<string | null>(null); const [unavailable, setUnavailable] = useState(false); const [attempt, setAttempt] = useState(0); const [effectiveLeadId, setEffectiveLeadId] = useState<string | null>(null); const [linkedLeadName, setLinkedLeadName] = useState<string | null>(null); const [saving, setSaving] = useState(false); const [saved, setSaved] = useState(false); const [saveError, setSaveError] = useState<string | null>(null);
  useEffect(() => {
    const handleLeadChange = (event: Event) => { const detail = (event as CustomEvent<{ id?: string | null; name?: string | null } | null>).detail; setEffectiveLeadId(detail?.id || null); setLinkedLeadName(detail?.name || null); };
    window.addEventListener("whatsapp-lead-change", handleLeadChange);
    return () => window.removeEventListener("whatsapp-lead-change", handleLeadChange);
  }, []);
  useEffect(() => { setAttempt(0); }, [message.id, message.messageType]);
  useEffect(() => {
    if (!isRenderableMedia(message)) return;
    let active = true;
    let retryTimer: number | undefined;
    setSrc(null);
    setUnavailable(false);
    void getWhatsAppMedia(message.id).then((url) => { if (active) setSrc(url); }).catch(() => {
      if (!active) return;
      if (attempt < 5) {
        retryTimer = window.setTimeout(() => setAttempt((current) => current + 1), Math.min(1000 * (attempt + 1), 5000));
      } else setUnavailable(true);
    });
    return () => { active = false; if (retryTimer) window.clearTimeout(retryTimer); };
  }, [message.id, message.messageType, attempt]);
  function retryAfterMediaError() {
    if (attempt < 5) { setSrc(null); setAttempt((current) => current + 1); } else setUnavailable(true);
  }
  async function saveToLead() {
    if (!effectiveLeadId || !src || saving || saved) return;
    setSaving(true); setSaveError(null);
    try {
      const downloadUrl = await getWhatsAppMedia(message.id, true);
      const response = await fetch(downloadUrl);
      if (!response.ok) throw new Error("download_failed");
      const blob = await response.blob();
      const buffer = await blob.arrayBuffer();
      let binary = "";
      const bytes = new Uint8Array(buffer);
      for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index]);
      const mime = message.mediaMimeType || blob.type || "application/octet-stream";
      const extension = mime.split("/")[1]?.split(";")[0] || (message.messageType || "file");
      await createLeadFile(effectiveLeadId, { fileName: `whatsapp-${message.id}.${extension}`, originalFileName: `WhatsApp ${message.messageType || "arquivo"}`, contentType: mime, fileSize: blob.size, fileDataBase64: btoa(binary) });
      setSaved(true);
    } catch { setSaveError("Não foi possível salvar no lead."); } finally { setSaving(false); }
  }
  const saveButton = effectiveLeadId ? <><small className={styles.mediaLeadName}>Lead: {linkedLeadName || "Cadastro encontrado"}</small><button type="button" className={overrideStyles.mediaSaveButton} onClick={() => void saveToLead()} disabled={saving || saved} title="Salvar arquivo no cadastro do lead">{saving ? "Salvando…" : saved ? "Salvo" : "Salvar"}</button>{saveError ? <small className={styles.mediaSaveError}>{saveError}</small> : null}</> : null;
  if (unavailable) return <p className={styles.mediaUnavailable}>[mídia indisponível]{mediaFailureNotice(message) ? ` — ${mediaFailureNotice(message)}` : ""}</p>;
  if (!src) return <p className={styles.mediaLoading}>Carregando mídia…</p>;
  if (message.messageType === "video") return <><video src={src} controls preload="metadata" onError={retryAfterMediaError} />{saveButton}<p>{message.mediaCaption || null}</p></>;
  if (message.messageType === "audio") return <><audio src={src} controls preload="metadata" onError={retryAfterMediaError} />{saveButton}<p>{message.mediaCaption || null}</p></>;
  if (message.messageType === "document") return <p className={styles.documentMessage}><FileText size={18} /><a href={src} target="_blank" rel="noreferrer">Abrir documento</a>{saveButton}{message.mediaCaption ? ` — ${message.mediaCaption}` : ""}</p>;
  return <><button type="button" className={overrideStyles.mediaImageButton} onClick={() => onImageClick?.(message, src)} title="Abrir imagem em tamanho original"><img src={src} alt={message.mediaCaption || "Mídia recebida no WhatsApp"} onError={retryAfterMediaError} /></button>{saveButton}<p>{message.mediaCaption || null}</p></>;
}

export function WhatsAppInboxShell() {
  const auth = useAuth();
  const [conversations, setConversations] = useState<WhatsAppConversation[]>([]); const [selected, setSelected] = useState<WhatsAppConversation | null>(null); const [messages, setMessages] = useState<WhatsAppMessage[]>([]); const [automationLogs, setAutomationLogs] = useState<WhatsAppAutomationLog[]>([]); const [workspaceUsers, setWorkspaceUsers] = useState<WorkspaceAccessUser[]>([]); const [draft, setDraft] = useState(""); const [search, setSearch] = useState(""); const [attachment, setAttachment] = useState<File | null>(null); const [replyingTo, setReplyingTo] = useState<WhatsAppMessage | null>(null); const [previewImage, setPreviewImage] = useState<{ message: WhatsAppMessage; src: string } | null>(null); const [loading, setLoading] = useState(true); const [working, setWorking] = useState(false); const [recording, setRecording] = useState(false); const [showDetails, setShowDetails] = useState(true); const [menuOpen, setMenuOpen] = useState(false); const [error, setError] = useState<string | null>(null);
  const refreshingRef = useRef(false); const selectedIdRef = useRef<string | null>(null); const fileInputRef = useRef<HTMLInputElement>(null); const mediaRecorderRef = useRef<MediaRecorder | null>(null); const recordingChunksRef = useRef<Blob[]>([]); const messagesEndRef = useRef<HTMLDivElement>(null);
  selectedIdRef.current = selected?.id || null;
  useEffect(() => { if (!selected) return; const frame = window.requestAnimationFrame(() => messagesEndRef.current?.scrollIntoView({ block: "end" })); return () => window.cancelAnimationFrame(frame); }, [selected?.id, messages]);

  async function loadConversations(preferredId?: string, silently = false) {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    if (!silently) setLoading(true);
    try {
      const response = await getWhatsAppConversations();
      setConversations(response.conversations);
      setError(null);
      const next = preferredId
        ? response.conversations.find((item) => item.id === preferredId) ?? preferredId
        : response.conversations.find((item) => item.id === selectedIdRef.current) ?? response.conversations[0];
      if (next) {
        await selectConversation(next);
      } else {
        setSelected(null);
        setMessages([]);
        setAutomationLogs([]);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Não foi possível carregar as conversas.");
    } finally {
      refreshingRef.current = false;
      if (!silently) setLoading(false);
    }
  }
  async function selectConversation(conversation: WhatsAppConversation | string) {
    const id = typeof conversation === "string" ? conversation : conversation.id;
    if (typeof conversation !== "string") setSelected(conversation);
    try {
      const response = await getWhatsAppConversation(id);
      setSelected(response.conversation);
      setMessages(response.messages);
      setAutomationLogs(response.automationLogs || []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Não foi possível carregar a conversa.");
    }
  }
  useEffect(() => {
    const conversationId = new URLSearchParams(window.location.search).get("conversa");
    void loadConversations(conversationId || undefined);
  }, []);
  useEffect(() => {
    void getWorkspaceAccessUsers().then((response) => {
      const users = response.users.map((user) => user.id === auth.user?.id && auth.user?.whatsappColor ? { ...user, whatsappColor: auth.user.whatsappColor } : user);
      if (auth.user?.id && !users.some((user) => user.id === auth.user?.id)) users.unshift({ id: auth.user.id, email: auth.user.email || "", firstName: auth.user.firstName ?? null, lastName: auth.user.lastName ?? null, role: auth.user.role ?? "preparer", whatsappColor: auth.user.whatsappColor || "blue", invitationStatus: "active", isCurrentUser: true });
      setWorkspaceUsers(users);
    }).catch(() => setError("Não foi possível carregar os atendentes."));
  }, [auth.user?.id, auth.user?.whatsappColor]);
  useEffect(() => {
    let active = true;
    let cursor: string | null = null;
    async function watchForWebhookUpdates() {
      while (active) {
        try {
          const update = await waitWhatsAppConversationUpdates(cursor);
          if (!active) return;
          if (update.changed) await loadConversations(selectedIdRef.current || undefined, true);
          cursor = update.lastMessageAt || cursor;
        } catch {
          if (active) await new Promise((resolve) => window.setTimeout(resolve, 2000));
        }
      }
    }
    void watchForWebhookUpdates();
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const handlePanelClose = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (target?.closest("[aria-label='Fechar painel']")) setShowDetails(false);
    };
    document.addEventListener("click", handlePanelClose);
    return () => document.removeEventListener("click", handlePanelClose);
  }, []);
  useEffect(() => {
    document.querySelectorAll<HTMLButtonElement>("button[aria-label]").forEach((button) => {
      if (!button.title) button.title = button.getAttribute("aria-label") || "Ação";
    });
  }, []);

  async function updateConversation(action: "claim" | "release" | "resolve" | "priority" | "star" | "archive") { if (!selected) return; setWorking(true); try { const response = action === "claim" ? await claimWhatsAppConversation(selected.id) : action === "release" ? await releaseWhatsAppConversationToAi(selected.id) : action === "resolve" ? await resolveWhatsAppConversation(selected.id) : action === "priority" ? await toggleWhatsAppConversationPriority(selected.id) : action === "star" ? await toggleWhatsAppConversationStar(selected.id) : await toggleWhatsAppConversationArchive(selected.id); setSelected(response.conversation); setConversations((current) => current.map((conversation) => conversation.id === response.conversation.id ? response.conversation : conversation)); setError(null); if (action === "archive") await loadConversations(); } catch (actionError) { setError(actionError instanceof Error ? actionError.message : "Não foi possível atualizar a conversa."); } finally { setWorking(false); } }
  function mergeWorkspaceUsers(users: WorkspaceAccessUser[]) { const merged = users.map((user) => user.id === auth.user?.id && auth.user?.whatsappColor ? { ...user, whatsappColor: auth.user.whatsappColor } : user); if (auth.user?.id && !merged.some((user) => user.id === auth.user?.id)) merged.unshift({ id: auth.user.id, email: auth.user.email || "", firstName: auth.user.firstName ?? null, lastName: auth.user.lastName ?? null, role: auth.user.role ?? "preparer", whatsappColor: auth.user.whatsappColor || "blue", invitationStatus: "active", isCurrentUser: true }); setWorkspaceUsers(merged); }
  async function removeConversation() { if (!selected || !window.confirm("Excluir esta conversa e todo o histórico? Esta ação não pode ser desfeita.")) return; setWorking(true); try { await deleteWhatsAppConversation(selected.id); setSelected(null); setMessages([]); await loadConversations(); } catch (deleteError) { setError(deleteError instanceof Error ? deleteError.message : "Não foi possível excluir a conversa."); } finally { setWorking(false); } }
  async function removeMessage(message: WhatsAppMessage) { if (!selected || !window.confirm("Apagar esta mensagem somente do CRM? Ela continuará visível no WhatsApp do cliente.")) return; setWorking(true); try { await deleteWhatsAppMessage(selected.id, message.id); setMessages((current) => current.filter((item) => item.id !== message.id)); setError(null); } catch (deleteError) { setError(deleteError instanceof Error ? deleteError.message : "Não foi possível apagar a mensagem."); } finally { setWorking(false); } }
  function chooseFile(file: File | undefined) { if (!file) return; const validationError = validateOutgoingFile(file); if (validationError) { setError(validationError); return; } setAttachment(file); setError(null); }
  async function send(event: React.FormEvent) { event.preventDefault(); if (!selected || (!draft.trim() && !attachment)) return; setWorking(true); try { const replyToMessageId = replyingTo?.id || null; if (attachment) { const uploaded = await createWhatsAppMediaUpload(selected.id, attachment, mediaTypeFor(attachment)); const response = await sendWhatsAppMedia(selected.id, { ...uploaded, messageType: mediaTypeFor(attachment), replyToMessageId, caption: draft.trim() || undefined }); setMessages((current) => [...current, response.message]); setAttachment(null); setDraft(""); } else { const response = await sendWhatsAppMessage(selected.id, draft.trim(), replyToMessageId); setMessages((current) => [...current, response.message]); setDraft(""); } setReplyingTo(null); await loadConversations(selected.id); } catch (sendError) { setError(sendError instanceof Error ? sendError.message : "Não foi possível enviar a mensagem."); } finally { setWorking(false); } }
  async function toggleRecording() { if (recording && mediaRecorderRef.current) { mediaRecorderRef.current.stop(); setRecording(false); return; } try { const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const preferredType = ["audio/ogg;codecs=opus", "audio/mp4"].find((type) => MediaRecorder.isTypeSupported(type)); if (!preferredType) { stream.getTracks().forEach((track) => track.stop()); setError("Este navegador grava áudio em um formato que o WhatsApp não aceita. Escolha um arquivo MP3, M4A ou OGG/Opus."); return; } const recorder = new MediaRecorder(stream, { mimeType: preferredType }); recordingChunksRef.current = []; recorder.ondataavailable = (event) => recordingChunksRef.current.push(event.data); recorder.onstop = () => { stream.getTracks().forEach((track) => track.stop()); const blob = new Blob(recordingChunksRef.current, { type: recorder.mimeType || preferredType }); const extension = blob.type.includes("ogg") ? "ogg" : "m4a"; setAttachment(new File([blob], `mensagem-${Date.now()}.${extension}`, { type: blob.type })); }; mediaRecorderRef.current = recorder; recorder.start(); setRecording(true); } catch { setError("Não foi possível acessar o microfone neste navegador."); } }

  const visibleConversations = conversations.filter((conversation) => { const query = search.trim().toLowerCase(); return !query || conversation.contact.name.toLowerCase().includes(query) || conversation.contact.phone.includes(query); });
  return <main className={styles.page}>
    <header className={styles.topbar}><div className={styles.channelTabs}><Link href="/dashboard" className={styles.back}><ChevronLeft size={16} /> Dashboard</Link><button type="button" className={styles.tabActive}>Todas as mensagens <span>{conversations.length}</span></button><button type="button" className={styles.tab}>Messenger</button><button type="button" className={styles.tab}>Instagram</button><button type="button" className={styles.tab}>WhatsApp <span>{conversations.length}</span></button><Link href="/atendimento/funil" className={styles.tab}>Funil de atendimento</Link></div><div className={styles.topbarActions}><WhatsAppOnboardingButton /><button type="button" onClick={() => void loadConversations()} className={styles.refresh} disabled={loading}><RefreshCw size={15} /> Atualizar</button></div></header>
    {error ? <p className={styles.error}><CircleAlert size={16} /> {error}<button type="button" onClick={() => setError(null)}><X size={14} /></button></p> : null}
    <section className={`${styles.workspace} ${showDetails ? "" : styles.detailsClosed}`}>
      <aside className={styles.list}><div className={styles.searchRow}><div className={styles.searchBox}><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Pesquisar" /></div><button type="button" className={styles.squareButton} aria-label="Nova mensagem"><MessageCircle size={17} /></button><button type="button" className={styles.manageButton}><Tag size={15} /> Gerenciar</button></div><div className={styles.filters}><button type="button" className={styles.filterActive}>Não lidas</button><button type="button">Prioridade</button><button type="button">Respostas a anúncios</button><button type="button" aria-label="Filtros"><MoreHorizontal size={16} /></button></div><div className={styles.inboxNotice}><Star size={15} /><div><strong>Do more with messaging</strong><a href="#more">Ver mais</a></div><X size={16} /></div><div className={styles.conversationList}>{loading ? <p className={styles.placeholder}>Carregando conversas…</p> : null}{!loading && visibleConversations.length === 0 ? <p className={styles.placeholder}>Ainda não há mensagens neste canal.</p> : null}{visibleConversations.map((conversation) => <button key={conversation.id} type="button" onClick={() => void selectConversation(conversation)} className={`${styles.conversation} ${selected?.id === conversation.id ? styles.active : ""}`} style={{ "--responsible-color": responsibleColor(workspaceUsers.find((user) => user.id === conversation.assignedTo)) } as Record<string, string>}><span className={styles.avatar}>{initials(conversation.contact.name)}<i><MessageCircle size={10} /></i></span><span className={styles.conversationText}><strong>{conversation.contact.name}</strong><span className={`${styles.automationBadge} ${conversation.needsHuman ? styles.automationHuman : conversation.lockedBy === "human" ? styles.automationHuman : conversation.lockedBy === "app" ? styles.automationApp : styles.automationAi}`}>{conversation.needsHuman ? "PRECISA HUMANO" : conversation.lockedBy === "human" ? "HUMANO" : conversation.lockedBy === "app" ? "APP" : "IA"}</span><span>{conversation.lastMessage || "Nenhuma mensagem ainda"}</span></span><time>{formatTime(conversation.lastMessageAt)}</time></button>)}</div></aside>
      <section className={styles.chat}>{selected ? <><header className={styles.chatHeader}><div className={styles.contact}><span className={styles.avatar}>{initials(selected.contact.name)}<i><MessageCircle size={10} /></i></span><div><h2>{selected.contact.name}</h2><p>{selected.contact.phone}</p><button type="button" className={styles.assignButton} onClick={() => void updateConversation(selected.lockedBy === "human" ? "release" : "claim")}><span className={styles.statusDot} /> {selected.lockedBy === "human" ? "Atendimento humano" : selected.lockedBy === "ai" ? "Atribuir esta conversa" : "App do celular"}</button></div></div><div className={styles.chatTools}><button type="button" className={selected.isPriority ? styles.iconActive : ""} aria-label="Sinalizar como prioridade" onClick={() => void updateConversation("priority")}><CircleAlert size={17} /></button><button type="button" aria-label="Excluir conversa" onClick={() => void removeConversation()} disabled={working}><Trash2 size={17} /></button><button type="button" className={selected.isStarred ? styles.iconActive : ""} aria-label="Favoritar conversa" onClick={() => void updateConversation("star")}><Star size={17} /></button><button type="button" className={selected.archivedAt ? styles.iconActive : ""} aria-label="Arquivar conversa" onClick={() => void updateConversation("archive")}><Archive size={17} /></button><button type="button" aria-label="Resolver conversa" onClick={() => void updateConversation("resolve")}><Check size={17} /></button><button type="button" aria-label="Mais opções" onClick={() => setMenuOpen((value) => !value)}><MoreHorizontal size={17} /></button>{menuOpen ? <div className={styles.actionMenu}><button type="button" onClick={() => { void navigator.clipboard?.writeText(selected.contact.phone); setMenuOpen(false); }}>Copiar telefone</button><button type="button" onClick={() => { setShowDetails((value) => !value); setMenuOpen(false); }}>{showDetails ? "Ocultar dados do contato" : "Mostrar dados do contato"}</button></div> : null}</div></header><div className={styles.messages}>{messages.map((message) => <div key={message.id} className={`${styles.row} ${message.direction === "outbound" ? styles.outbound : ""}`}><article className={styles.message}>{message.replyToMessageId ? <small className={overrideStyles.replyQuote}>Respondendo a: {messages.find((item) => item.id === message.replyToMessageId)?.bodyText || "mídia"}</small> : null}{message.senderType === "app" ? <small>Enviada pelo App do celular</small> : null}{isRenderableMedia(message) ? <WhatsAppMedia message={message} onImageClick={(selectedMessage, src) => setPreviewImage({ message: selectedMessage, src })} /> : <p>{message.bodyText || `[${message.mediaType || "Mensagem"}]`}</p>}{deliveryNotice(message) ? <small className={styles.deliveryError}>{deliveryNotice(message)}</small> : null}<span>{formatTime(message.createdAt)} {deliverySucceeded(message) ? <CheckCheck className={overrideStyles.deliveryCheck} size={13} /> : deliveryFailed(message) ? <CircleAlert className={overrideStyles.deliveryErrorIcon} size={13} /> : message.direction === "outbound" ? <CheckCheck size={13} /> : null}</span><button type="button" className={overrideStyles.replyAction} onClick={() => setReplyingTo(message)} title="Responder esta mensagem"><Reply size={12} /> Responder</button><button type="button" className={overrideStyles.messageDeleteAction} onClick={() => void removeMessage(message)} title="Apagar somente do CRM" disabled={working}><Trash2 size={12} /></button></article></div>)}<div ref={messagesEndRef} aria-hidden="true" /></div><form onSubmit={send} className={styles.composer}>{replyingTo ? <div className={overrideStyles.replyPreview}><Reply size={14} /><span>Respondendo a: {replyingTo.bodyText || replyingTo.mediaCaption || "mídia"}</span><button type="button" onClick={() => setReplyingTo(null)} aria-label="Cancelar resposta"><X size={14} /></button></div> : null}{attachment ? <div className={styles.attachmentPreview}><FileText size={16} /><span>{attachment.name}</span><button type="button" onClick={() => setAttachment(null)} aria-label="Remover anexo"><X size={14} /></button></div> : null}<div className={styles.composerRow}><span className={styles.composerAvatar}>{initials(selected.contact.name)}</span><input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={attachment ? "Adicionar uma legenda…" : "Responder no WhatsApp…"} disabled={working || selected.status === "resolved"} /><button type="button" className={styles.composerIcon} onClick={() => fileInputRef.current?.click()} aria-label="Anexar arquivo"><Paperclip size={19} /></button><button type="button" className={styles.composerIcon} onClick={() => setDraft((value) => `${value}${value ? " " : ""}🙂`)} aria-label="Adicionar emoji"><Smile size={19} /></button><button type="button" className={`${styles.composerIcon} ${recording ? styles.recording : ""}`} onClick={() => void toggleRecording()} aria-label={recording ? "Parar gravação" : "Gravar áudio"}>{recording ? <LoaderCircle size={19} /> : <Volume2 size={19} />}</button><button type="submit" className={styles.sendButton} disabled={working || (!draft.trim() && !attachment) || selected.status === "resolved"} aria-label="Enviar mensagem">{working ? <LoaderCircle size={18} /> : <Send size={18} />}</button></div><input ref={fileInputRef} type="file" hidden accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip" onChange={(event) => { chooseFile(event.target.files?.[0]); event.currentTarget.value = ""; }} /><div className={styles.composerHint}><ImagePlus size={13} /> Fotos e vídeos <FileText size={13} /> Documentos <Volume2 size={13} /> Áudios · até 32 MB</div></form></> : <div className={styles.emptyChat}><MessageCircle size={30} /><p>Selecione uma conversa para ver o histórico.</p></div>}</section>
      <aside className={styles.details}>{selected ? <><div className={styles.detailsHeader}><span className={styles.avatarLarge}>{initials(selected.contact.name)}</span><strong>{selected.contact.name}</strong><div><button type="button" aria-label="Mais opções"><MoreHorizontal size={18} /></button><button type="button" aria-label="Fechar painel"><ChevronLeft size={18} /></button></div></div><div className={styles.about}><div className={styles.sectionTitle}><h3>Sobre</h3><button type="button">Editar</button></div><p>{selected.contact.phone}</p><a href={`tel:+${selected.contact.phone}`}><Phone size={14} /> Ligar para contato</a></div><div className={styles.detailSection}><div className={styles.sectionTitle}><h3>Etiquetas <span>i</span></h3><button type="button">Gerenciar etiquetas</button></div><input className={styles.tagInput} placeholder="Adicionar etiqueta" /><label className={styles.suggestedTag}><input type="checkbox" /> <span>Novo cliente</span></label><label className={styles.suggestedTag}><input type="checkbox" /> <span>Data de hoje</span></label></div><WhatsAppCrmPanel phone={selected.contact.phone} /><div className={styles.detailSection}><div className={styles.sectionTitle}><h3>Atendimento</h3>{selected.needsHuman ? <span className={`${styles.automationBadge} ${styles.automationHuman}`}>PRECISA HUMANO</span> : <span className={`${styles.automationBadge} ${selected.lockedBy === "app" ? styles.automationApp : selected.lockedBy === "human" ? styles.automationHuman : styles.automationAi}`}>{selected.lockedBy === "app" ? "APP" : selected.lockedBy === "human" ? "HUMANO" : "IA"}</span>}</div><dl><div><dt>Status</dt><dd>{statusLabel[selected.status]}</dd></div><div><dt>Responsável</dt><dd>{selected.assignedName || "Não atribuído"}</dd></div><div><dt>Controle</dt><dd>{selected.lockedBy === "ai" ? "IA" : selected.lockedBy === "app" ? "App do celular" : "Humano"}</dd></div></dl>{automationLogs.length ? <div className={styles.automationLogs}><strong>Últimas decisões da automação</strong>{automationLogs.slice(0, 5).map((log) => <p key={log.id}>{log.action === "transfer" ? "Transferiu para humano" : log.action === "reply" ? "Resposta prevista" : "Sem resposta"} · {log.reason}</p>)}</div> : null}<div className={styles.actions}><button type="button" onClick={() => void updateConversation("claim")} disabled={working || selected.status === "resolved"}><UserRound size={14} /> Assumir atendimento</button><button type="button" onClick={() => void updateConversation("release")} disabled={working || selected.status === "resolved"}><Bot size={14} /> Liberar para IA</button><button type="button" onClick={() => void updateConversation("resolve")} disabled={working || selected.status === "resolved"}><Check size={14} /> Resolver conversa</button></div></div></> : <p className={styles.placeholder}>Selecione uma conversa.</p>}</aside>
    </section>
    {previewImage ? <div className={styles.modalBackdrop} onClick={() => setPreviewImage(null)}><div className={overrideStyles.lightboxCard} onClick={(event) => event.stopPropagation()}><button type="button" className={overrideStyles.lightboxClose} onClick={() => setPreviewImage(null)} aria-label="Fechar imagem"><X size={16} /></button><img className={overrideStyles.lightboxImage} src={previewImage.src} alt="Imagem ampliada" /><a className={overrideStyles.lightboxDownload} href={previewImage.src} download onClick={async (event) => { event.preventDefault(); const url = await getWhatsAppMedia(previewImage.message.id, true); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "whatsapp-media"; anchor.click(); }}><Download size={15} /> Baixar imagem</a></div></div> : null}
    {selected ? <ResponsibleDock selected={selected} users={workspaceUsers} onUsersChange={mergeWorkspaceUsers} onAssigned={(conversation) => { setSelected(conversation); setConversations((current) => current.map((item) => item.id === conversation.id ? conversation : item)); }} /> : null}
    {selected ? <QuickReplyDock onInsert={(body) => setDraft((current) => current ? `${current}\n${body}` : body)} /> : null}
  </main>;
}
