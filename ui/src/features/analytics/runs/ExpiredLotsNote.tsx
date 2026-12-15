import { Alert } from "@/components/Alert";
import type { LotView } from "@/generated/LotView";
import { lotText } from "../labels";

/**
 * A lot past its expiry date cannot be used on a run, so the pickers leave it out. This note
 * names each lot left out and its expiry date, so a missing lot is not a mystery (#5178).
 */
export function ExpiredLotsNote({ lots }: { lots: readonly LotView[] }) {
  if (lots.length === 0) return null;
  return (
    <Alert tone="info" title="Expired lots are not offered" compact>
      <ul>
        {lots.map((lot) => (
          <li key={lot.lotId}>
            {lotText(lot)} expired on {lot.expiresOn}.
          </li>
        ))}
      </ul>
    </Alert>
  );
}
