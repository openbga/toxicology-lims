import { Link } from "react-router";
import type { GateReason } from "@/generated/GateReason";
import { containerLookupPath } from "@/lib/containerPath";
import { gateLabel } from "@/lib/errors";
import styles from "./ErrorState.module.css";

/** The gate while a restore's recovery reconciliation is open, and the page that closes it. */
const RECOVERY_GATE = "recovery_reconciliation_open";
const RECOVERY_PATH = "/operations/recovery";

/**
 * The engine's message, with the barcode of a held container linked to its Container lookup.
 */
function GateMessage({ gate }: { gate: GateReason }) {
  if (gate.code === RECOVERY_GATE) {
    return (
      <>
        {gate.message} <Link to={RECOVERY_PATH}>Open the recovery reconciliation</Link>
      </>
    );
  }
  const barcode = gate.container?.barcode;
  // The engine words it "Container <barcode> has …"; link that barcode, not an earlier match.
  const lead = barcode ? `Container ${barcode}` : "";
  const at = barcode ? gate.message.indexOf(lead) : -1;
  if (!barcode || at < 0) return <>{gate.message}</>;
  const start = at + lead.length - barcode.length;
  return (
    <>
      {gate.message.slice(0, start)}
      <Link to={containerLookupPath(barcode)}>{barcode}</Link>
      {gate.message.slice(start + barcode.length)}
    </>
  );
}

/**
 * Gates that block an action: each code's plain label, then the engine's own message.
 * The engine returns one gate per causal record, so identical gates show once.
 */
export function GateReasons({ label, gates }: { label: string; gates: readonly GateReason[] }) {
  const unique = new Map(gates.map((gate) => [`${gate.code}:${gate.message}`, gate]));
  return (
    <ul aria-label={label} className={styles.gates}>
      {[...unique].map(([key, gate]) => {
        const name = gateLabel(gate.code);
        return (
          <li key={key}>
            {name && <span className={styles.gateLabel}>{name}:</span>} <GateMessage gate={gate} />
          </li>
        );
      })}
    </ul>
  );
}
