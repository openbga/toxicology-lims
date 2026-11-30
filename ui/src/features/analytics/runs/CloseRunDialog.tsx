import { ReasonConfirmDialog } from "@/components/ReasonConfirmDialog";
import type { CloseRunInput } from "@/generated/CloseRunInput";
import type { RunDetail } from "@/generated/RunDetail";
import { useCommandMutation } from "@/lib/commands";
import { RUN_QUERIES } from "../contract";

/** The run to close, as its page or a list row knows it: the revision the closing must match. */
export interface RunToClose {
  runId: string;
  revision: number;
}

/** Closing is final, so it asks why; the reason shows beside the closing time. */
export function CloseRunDialog({ run, onClose }: { run: RunToClose; onClose: () => void }) {
  const close = useCommandMutation<RunDetail, { input: CloseRunInput }>("close_run", {
    invalidates: RUN_QUERIES,
  });
  return (
    <ReasonConfirmDialog<CloseRunInput>
      title="Close run"
      confirmLabel="Close run"
      variant="danger"
      command={close}
      input={(reason) => ({ runId: run.runId, expectedRevision: run.revision, reason })}
      successTitle="Run closed"
      onClose={onClose}
    >
      <p>
        No more positions can be added to this run. Results that arrive for it after closing are
        quarantined for review instead of being imported.
      </p>
    </ReasonConfirmDialog>
  );
}
