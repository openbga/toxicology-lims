import { useQueryClient } from "@tanstack/react-query";
import { ScanBarcode } from "lucide-react";
import { useRef, useState } from "react";
import { Dialog, Input, Popover, SearchField } from "react-aria-components";
import { useNavigate } from "react-router";
import type { CommandError } from "@/generated/CommandError";
import { useCan } from "@/lib/commands";
import styles from "./AppShell.module.css";
import { ScanResults } from "./ScanResults";
import { onlyHit, type ScanMatches, searchEverything } from "./scanSearch";

type Outcome =
  | { kind: "matches"; text: string; matches: ScanMatches }
  | { kind: "error"; error: CommandError };

/**
 * The top-bar "Scan or search" field (ui-standards §Forms; ticket #5117): the text is looked up
 * as an accession number, an order number, a container barcode and a patient's name or
 * identifier at once. One accession, order or container opens at once; the field clears for
 * the next scan. Anything else, or nothing, shows a short list grouped by kind, or says nothing
 * matched, under the field, and the text stays to correct. The lookups are the engine's
 * audited reads, each shown only for the kinds the session may read.
 */
export function ScanField() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const can = useCan();
  const anchor = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState("");
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [isSearching, setSearching] = useState(false);
  // The newest search; an older one that answers later is dropped.
  const latest = useRef(0);
  const submit = async (text: string) => {
    const typed = text.trim();
    if (typed === "") return;
    const mine = ++latest.current;
    setOutcome(null);
    setSearching(true);
    try {
      const matches = await searchEverything(client, typed, {
        orders: can("enter_orders"),
        patients: can("enter_orders") || can("manage_quality"),
        containers: can("accession") || can("manage_quality"),
      });
      if (mine !== latest.current) return;
      const path = onlyHit(matches);
      if (path) {
        setValue("");
        navigate(path);
      } else {
        setOutcome({ kind: "matches", text: typed, matches });
      }
    } catch (error) {
      if (mine === latest.current) setOutcome({ kind: "error", error: error as CommandError });
    } finally {
      if (mine === latest.current) setSearching(false);
    }
  };
  const close = () => setOutcome(null);
  return (
    <search className={styles.scan} ref={anchor}>
      <SearchField
        aria-label="Scan or search"
        value={value}
        onChange={setValue}
        onSubmit={(text) => void submit(text)}
        className={styles.scanField}
        aria-busy={isSearching}
      >
        <ScanBarcode aria-hidden="true" className={styles.scanIcon} />
        <Input
          placeholder="Scan or search accession, container, patient, order…"
          className={styles.scanInput}
        />
      </SearchField>
      <Popover
        triggerRef={anchor}
        isOpen={outcome !== null}
        onOpenChange={(open) => !open && close()}
        placement="bottom start"
        className={styles.scanPopover}
      >
        <Dialog aria-label="Search results" className={styles.scanPanel}>
          {outcome && <ScanResults outcome={outcome} onClose={close} />}
        </Dialog>
      </Popover>
    </search>
  );
}
