import { type ReactNode, useState } from "react";
import { Link } from "react-aria-components";
import { Button } from "@/components/Button";
import { StatusBadge } from "@/components/StatusBadge";
import type { Tone } from "@/components/tones";
import type { ChangeEntry } from "./changelog";
import { UNRELEASED } from "./paging";
import styles from "./WhatsNew.module.css";

const TYPE_LABELS: Record<ChangeEntry["type"], string> = {
  added: "Added",
  changed: "Changed",
  fixed: "Fixed",
  removed: "Removed",
  deprecated: "Deprecated",
  security: "Security",
};

const IMPACTS: Record<ChangeEntry["impact"], { label: string; tone: Tone }> = {
  high: { label: "High impact", tone: "danger" },
  medium: { label: "Medium impact", tone: "warning" },
  low: { label: "Low impact", tone: "neutral" },
};

/** Past this many characters, or with a second paragraph, a card clamps its text. */
const SHORT_TEXT = 220;

/**
 * One change as a card: its impact, whether it is new, type, date, area and release, the title,
 * the description and where to find it. The featured card, the first on a page, spans the row:
 * its whole text at the left and the facts, the link and the technical notes in a column at the
 * right. The others show the first lines and **Read more** for the rest (ticket #5051).
 */
export function ChangeCard({
  entry,
  release,
  isNew,
  isFeatured,
}: {
  entry: ChangeEntry;
  release: string;
  isNew: boolean;
  isFeatured: boolean;
}) {
  const [isExpanded, setExpanded] = useState(false);
  const impact = IMPACTS[entry.impact];
  const texts = paragraphs(entry.summary);
  const isLong = texts.length > 1 || entry.summary.length > SHORT_TEXT;
  const releaseText = release === UNRELEASED ? "Unreleased" : `Version ${release}`;
  const badges = (
    <>
      <StatusBadge tone={impact.tone} variant="tint">
        {impact.label}
      </StatusBadge>
      {isNew && <StatusBadge tone="info">New</StatusBadge>}
    </>
  );
  const link = entry.link && (
    <Link href={entry.link} aria-label={`Go to the page: ${entry.title}`}>
      Go to the page
    </Link>
  );
  const notes = entry.notes && (
    <details className={styles.notes}>
      <summary>Technical notes</summary>
      {paragraphs(entry.notes).map((text) => (
        <p key={text}>{inline(text)}</p>
      ))}
    </details>
  );
  if (isFeatured) {
    return (
      <li className={styles.card} data-featured tabIndex={-1}>
        <div className={styles.featured}>
          <div className={styles.featuredMain}>
            <div className={styles.meta}>{badges}</div>
            <h2 className={styles.title}>{entry.title}</h2>
            <div className={styles.body}>
              {texts.map((text) => (
                <p key={text} className={styles.text}>
                  {inline(text)}
                </p>
              ))}
            </div>
          </div>
          <aside aria-label="Details" className={styles.facts}>
            <dl className={styles.factList}>
              <dt>Type</dt>
              <dd>{TYPE_LABELS[entry.type]}</dd>
              <dt>Date</dt>
              <dd>{entry.date}</dd>
              {entry.area && (
                <>
                  <dt>Area</dt>
                  <dd>{entry.area}</dd>
                </>
              )}
              <dt>Release</dt>
              <dd>{releaseText}</dd>
              {entry.pr !== undefined && (
                <>
                  <dt>Pull request</dt>
                  <dd>#{entry.pr}</dd>
                </>
              )}
            </dl>
            {link}
            {notes}
          </aside>
        </div>
      </li>
    );
  }
  return (
    <li className={styles.card} tabIndex={-1}>
      <div className={styles.meta}>
        {badges}
        <span className={styles.type}>{TYPE_LABELS[entry.type]}</span>
        <span>{entry.date}</span>
        {entry.area && <span>{entry.area}</span>}
        <span>{releaseText}</span>
        {entry.pr !== undefined && <span>Pull request #{entry.pr}</span>}
      </div>
      <h2 className={styles.title}>{entry.title}</h2>
      <div className={styles.body} data-clamped={(isLong && !isExpanded) || undefined}>
        {texts.map((text) => (
          <p key={text} className={styles.text}>
            {inline(text)}
          </p>
        ))}
      </div>
      <div className={styles.actions}>
        {isLong && (
          <Button
            variant="link"
            aria-expanded={isExpanded}
            onPress={() => setExpanded(!isExpanded)}
          >
            {isExpanded ? "Show less" : "Read more"}
          </Button>
        )}
        {link}
      </div>
      {notes}
    </li>
  );
}

function paragraphs(text: string): string[] {
  return text.split(/\n\s*\n/).map((part) => part.trim());
}

/** Entries are plain text with `**bold**` and `` `code` `` marks; nothing renders as HTML. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, index) => {
    // The split keeps each mark at an odd index, so the index identifies the part.
    const key = `${index}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return <code key={key}>{part.slice(1, -1)}</code>;
    }
    return part;
  });
}
