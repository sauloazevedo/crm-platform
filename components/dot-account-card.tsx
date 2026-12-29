"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { manageDotAccount } from "../lib/crm-api";
import styles from "./profile-shell.module.css";

type AccountStatus = { active: boolean; expiresAt?: string };

export function DotAccountCard() {
  const [account, setAccount] = useState<AccountStatus | null>(null);
  const [credential, setCredential] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let mounted = true;
    void manageDotAccount()
      .then((result) => {
        if (mounted && result) setAccount({ active: result.active, expiresAt: result.expiresAt });
      })
      .catch((cause) => { if (mounted) setError(cause instanceof Error ? cause.message : "Could not load Dot access."); });
    return () => { mounted = false; };
  }, []);

  async function changeAccess(action: "issue" | "revoke") {
    if (account?.active) {
      const approved = window.confirm(action === "issue"
        ? "Replace the current credential? The existing Dot session will lose access."
        : "Revoke this Dot session's access?");
      if (!approved) return;
    }
    setBusy(true);
    setCredential("");
    setNotice("");
    setError("");
    try {
      const result = await manageDotAccount(action);
      setAccount({ active: result.active, expiresAt: result.expiresAt });
      setCredential(result.credential ?? "");
      setNotice(action === "revoke" ? "Dot access revoked." : "Credential issued.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not manage Dot access.");
    } finally {
      setBusy(false);
    }
  }

  async function copyCredential() {
    try {
      await navigator.clipboard.writeText(credential);
      setNotice("Credential copied. Paste it into Dot's browser while you control it.");
    } catch {
      setError("Could not copy the credential. Select and copy it from the field.");
    }
  }

  if (!account && !error) return null;

  return (
    <section className={styles.card}>
      <div>
        <h2>Dot access</h2>
        <p className={styles.cardCopy}>Give Dot a separate credential for creating tasks, Bills, and installments.</p>
      </div>
      {account?.active && account.expiresAt && <p className={styles.cardCopy}>Expires {new Date(account.expiresAt).toLocaleDateString()}.</p>}
      {account && (
        <div className={styles.buttonRow}>
          <button className={styles.primaryButton} disabled={busy} onClick={() => void changeAccess("issue")}>
            {account.active ? "Replace credential" : "Issue credential"}
          </button>
          {account.active && (
            <button className={styles.secondaryButton} disabled={busy} onClick={() => void changeAccess("revoke")}>Revoke access</button>
          )}
          <Link className={styles.backLink} href="/dot">Open Dot intake</Link>
        </div>
      )}
      {credential && (
        <>
          <label className={styles.field}>
            <span>Credential shown once</span>
            <input type="password" value={credential} readOnly autoComplete="off" onFocus={(event) => event.target.select()} />
          </label>
          <button className={styles.secondaryButton} onClick={() => void copyCredential()}>Copy credential</button>
        </>
      )}
      {notice && <p className={styles.successNotice} role="status">{notice}</p>}
      {error && <p className={styles.errorNotice} role="alert">{error}</p>}
    </section>
  );
}
