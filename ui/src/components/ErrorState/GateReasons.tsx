import { Link } from "react-router";
import type { GateReason } from "@/generated/GateReason";
import { gateLabel } from "@/lib/errors";
import styles from "./ErrorState.module.css";

/**
 * The engine's message, with the barcode of a held container linked to its Container lookup.
 */
function GateMessage({ gate }: { gate: GateReason }) {
  const barcode = gate.container?.barcode;
  const at = barcode ? gate.message.indexOf(barcode) : -1;
  if (!barcode || at < 0) return <>{gate.message}</>;
  return (
    <>
      {gate.message.slice(0, at)}
      <Link to={`/containers?${new URLSearchParams({ labelCode: barcode })}`}>{barcode}</Link>
      {gate.message.slice(at + barcode.length)}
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
