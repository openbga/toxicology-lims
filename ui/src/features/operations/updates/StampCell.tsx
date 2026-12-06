import { Timestamp } from "@/components/Timestamp";
import { Person } from "../Person";
import styles from "./updates.module.css";

/**
 * A list cell for who did something and when: the short date first (the column header names
 * the zone; the full time is its tooltip) and the person under it. Without a stamp, `none`
 * says so in muted text, such as "Not accepted".
 */
export function StampCell({
  stamp,
  none,
}: {
  stamp: { at: string; by: string; byDisplay?: string | undefined } | null;
  none: string;
}) {
  if (!stamp) return <span className={styles.none}>{none}</span>;
  return (
    <>
      <span className={styles.line}>
        <Timestamp short value={stamp.at} />
      </span>
      <span className={styles.detail}>
        <Person id={stamp.by} display={stamp.byDisplay} />
      </span>
    </>
  );
}
