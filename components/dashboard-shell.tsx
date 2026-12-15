"use client";

import Link from "next/link";
import styles from "./dashboard-shell.module.css";
import { LogoutButton } from "./auth/logout-button";
import { useAuth } from "../contexts/AuthContext";

const tools = [
  {
    name: "CRM",
    href: "/crm",
    description: "Manage leads, clients, workflows, and document follow-up.",
    status: "Core module",
  },
  {
    name: "Tax Calendar",
    href: "/dashboard",
    description: "Track deadlines, appointments, and filing season milestones.",
    status: "Coming soon",
  },
  {
    name: "Atendimento",
    href: "/atendimento/whatsapp",
    description: "Centralize conversas do WhatsApp, equipe e primeiros atendimentos com IA.",
    status: "Novo",
  },
  {
    name: "Reports",
    href: "/dashboard",
    description: "Review office performance, payment status, and bottlenecks.",
    status: "Coming soon",
  },
  {
    name: "Financial Health",
    href: "/financial-health",
    description: "Track fixed costs, variable costs, task revenue, and your net result.",
    status: "New",
  },
  {
    name: "Wallet",
    href: "/wallet",
    description: "Combine task services into Bills and manage installments.",
    status: "New",
  },
  {
    name: "Quotes",
    href: "/quotes",
    description: "Build and print the latest client estimate with services, prices, and installments.",
    status: "New",
  },
  {
    name: "Smart Blog",
    href: "/blog",
    description: "Write, review, and publish articles for Smart Tax Returns.",
    status: "Publishing",
  },
];

export function DashboardShell() {
  const auth = useAuth();
  const displayName = auth.user?.firstName ?? auth.user?.email ?? "Office user";

  return (
    <main className={styles.page}>
      <aside className={styles.sidebar}>
        <div>
          <p className={styles.brandEyebrow}>Smart CRM</p>
          <h1>Dashboard</h1>
          <p className={styles.sidebarCopy}>
            Operational control for tax preparers, staff, and office managers.
          </p>
        </div>

        <nav className={styles.nav}>
          <Link href="/dashboard" className={styles.navLink}>Dashboard</Link>
          <Link href="/profile" className={styles.navLink}>Profile</Link>
          <Link href="/leads" className={styles.navLink}>Leads</Link>
          <Link href="/atendimento/whatsapp" className={styles.navLink}>Atendimento</Link>
          <LogoutButton className={styles.logoutButton} />
        </nav>
      </aside>

      <section className={styles.content}>
        <header className={styles.header}>
          <div>
            <p className={styles.headerEyebrow}>Today&apos;s pulse</p>
            <h2>Tools</h2>
            <p className={styles.userLine}>Signed in as {displayName}</p>
          </div>
        </header>

        <section className={styles.toolsGrid}>
          {tools.map((tool) => {
            const content = (
              <>
                <div className={styles.toolTop}>
                  <h3>{tool.name}</h3>
                  <span>{tool.status}</span>
                </div>
                <p>{tool.description}</p>
              </>
            );

            return tool.href !== "/dashboard" ? (
              <Link key={tool.name} href={tool.href} className={styles.toolCard}>{content}</Link>
            ) : (
              <div key={tool.name} className={`${styles.toolCard} ${styles.toolCardDisabled}`} aria-disabled="true">
                {content}
              </div>
            );
          })}
        </section>
      </section>
    </main>
  );
}
