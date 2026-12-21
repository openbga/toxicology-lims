import { Plus, ScanBarcode } from "lucide-react";
import { useContext } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { Page, PageHeader } from "@/components/Page";
import type { LaboratoryProfileView } from "@/generated/LaboratoryProfileView";
import type { SessionInfo } from "@/generated/SessionInfo";
import { CURRENT_SESSION, GET_LABORATORY_PROFILE, useCommandQuery } from "@/lib/commands";
import { LabTimeZoneContext } from "@/lib/format";
import { AnalyzersCard } from "./AnalyzersCard";
import { KpiCards } from "./KpiCards";
import { NeedsCard } from "./NeedsCard";
import { RunsCard } from "./RunsCard";
import { TurnaroundCard } from "./TurnaroundCard";
import styles from "./today.module.css";

/** "Good morning", "Good afternoon" or "Good evening", by the hour in the laboratory's zone. */
export function greeting(now: Date, zone: string | null): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hourCycle: "h23",
      ...(zone ? { timeZone: zone } : {}),
    }).format(now),
  );
  if (hour < 12) return "Good morning";
  return hour < 18 ? "Good afternoon" : "Good evening";
}

/** Focuses the top bar's Scan or search field, where specimens are received by scanning. */
function focusScan() {
  document.querySelector<HTMLInputElement>('input[aria-label="Scan or search"]')?.focus();
}

/**
 * The laboratory's day at a glance (redesign v3): four numbers from the work queues and orders,
 * what needs someone now, the analyzers and today's runs. Everything is read from commands the other screens already
 * use; each card shows a dash or says so when the person's role may not read it.
 */
export function TodayPage() {
  const session = useCommandQuery<SessionInfo | null>(CURRENT_SESSION);
  const profile = useCommandQuery<LaboratoryProfileView | null>(GET_LABORATORY_PROFILE);
  const zone = useContext(LabTimeZoneContext);
  const navigate = useNavigate();
  const now = new Date();
  const first = session.data?.displayName.split(" ")[0];
  const dayPart = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { ...options, ...(zone ? { timeZone: zone } : {}) }).format(
      now,
    );
  const day = `${dayPart({ weekday: "long" })}, ${dayPart({ day: "numeric", month: "long" })}`;
  const description = [
    `${greeting(now, zone)}${first ? `, ${first}` : ""}. ${day}`,
    profile.data?.name,
    zone ?? undefined,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Page>
      <PageHeader
        title="Today"
        description={description}
        actions={
          <>
            <Button onPress={() => navigate("/orders/new")}>
              <Plus aria-hidden="true" /> New order
            </Button>
            <Button variant="primary" onPress={focusScan}>
              <ScanBarcode aria-hidden="true" /> Receive specimens
            </Button>
          </>
        }
      />
      <KpiCards />
      <div className={styles.columns}>
        <div className={styles.stack}>
          <NeedsCard />
          <TurnaroundCard />
        </div>
        <div className={styles.stack}>
          <AnalyzersCard />
          <RunsCard />
        </div>
      </div>
    </Page>
  );
}
