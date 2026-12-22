"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, RefreshCw, Search } from "lucide-react";
import { getWhatsAppConversations, setWhatsAppPipelineStage, type WhatsAppConversation, type WhatsAppPipelineStage } from "../lib/crm-api";
import styles from "./whatsapp-pipeline.module.css";

const stages = [
  { id: "new", label: "Em análise", color: "#2975a5" },
  { id: "waiting", label: "Aguardando retorno", color: "#8c660e" },
  { id: "qualified", label: "Qualificado", color: "#5a4b9a" },
  { id: "lost", label: "Não convertido", color: "#9e4944" },
  { id: "converted", label: "Convertido", color: "#187058" },
  { id: "existing_customer", label: "Cliente atual", color: "#287382" },
] as const;

export function WhatsAppPipeline() {
  const [conversations, setConversations] = useState<WhatsAppConversation[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nextOffset, setNextOffset] = useState<number | null>(null);

  async function load(offset = 0) {
    setLoading(true);
    setError(null);
    try {
      const result = await getWhatsAppConversations(offset);
      setConversations((current) => {
        if (offset === 0) return result.conversations;
        const knownIds = new Set(current.map((item) => item.id));
        return [...current, ...result.conversations.filter((item) => !knownIds.has(item.id))];
      });
      setNextOffset(result.hasMore ? offset + result.conversations.length : null);
    } catch {
      setError("Não foi possível carregar o funil. Tente atualizar.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function move(id: string, stage: WhatsAppPipelineStage) {
    setSavingId(id);
    setError(null);
    try {
      const updated = await setWhatsAppPipelineStage(id, stage);
      setConversations((current) => current.map((item) => (
        item.id === id ? { ...item, pipelineStage: updated.stage } : item
      )));
    } catch {
      setError("Não foi possível salvar a classificação. A etapa anterior foi mantida.");
    } finally {
      setSavingId(null);
    }
  }

  const query = search.trim().toLowerCase();
  const visible = conversations.filter(({ contact }) => (
    contact.name.toLowerCase().includes(query) || contact.phone.includes(query)
  ));

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <Link className={styles.back} href="/atendimento/whatsapp"><ArrowLeft size={16} /> Mensagens</Link>
          <h1>Funil de atendimento</h1>
          <p>Classifique as conversas do WhatsApp conforme avançam no atendimento.</p>
        </div>
        <div className={styles.tools}>
          <label className={styles.search}>
            <Search size={17} aria-hidden="true" />
            <input aria-label="Buscar contato no funil" placeholder="Nome ou telefone" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
          <button className={styles.refresh} type="button" onClick={() => void load()} disabled={loading || savingId !== null}>
            <RefreshCw size={16} /> Atualizar
          </button>
        </div>
      </header>

      {error && <p className={styles.error} role="alert">{error}</p>}
      {loading && <p className={styles.loading} role="status">Carregando conversas…</p>}
      {(visible.length > 0 || (!loading && !error)) && (
        <section className={styles.board} aria-label="Etapas do funil" tabIndex={0}>
          {stages.map((stage) => {
            const items = visible.filter((item) => (item.pipelineStage ?? "new") === stage.id);
            return (
              <section key={stage.id} className={styles.lane} aria-labelledby={`stage-${stage.id}`}>
                <header className={styles.laneHeader} style={{ borderTopColor: stage.color }}>
                  <h2 id={`stage-${stage.id}`}>{stage.label}</h2>
                  <span aria-label={`${items.length} conversas`}>{items.length}</span>
                </header>
                {items.length === 0 && <p className={styles.empty}>Nenhuma conversa</p>}
                {items.map((item) => (
                  <article className={styles.card} key={item.id}>
                    <Link href={`/atendimento/whatsapp?conversa=${encodeURIComponent(item.id)}`}>
                      <span>{item.contact.name}</span><ArrowUpRight size={16} aria-hidden="true" />
                    </Link>
                    <p>{item.lastMessage || item.contact.phone}</p>
                    <div className={styles.meta}>
                      <span>{item.hasAdReferral ? "Anúncio detectado" : "Origem não identificada"}</span>
                      {item.assignedName && <span>{item.assignedName}</span>}
                    </div>
                    <select value={stage.id} aria-label={`Etapa de ${item.contact.name}`} disabled={savingId !== null}
                      onChange={(event) => void move(item.id, event.target.value as WhatsAppPipelineStage)}>
                      {stages.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                    </select>
                    {savingId === item.id && <span className={styles.feedback} role="status">Salvando…</span>}
                  </article>
                ))}
              </section>
            );
          })}
        </section>
      )}
      {nextOffset !== null && (
        <button className={styles.refresh} type="button" disabled={loading || savingId !== null}
          onClick={() => void load(nextOffset)}>Carregar mais conversas</button>
      )}
    </main>
  );
}
