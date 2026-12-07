import { FolderOpen } from "lucide-react";
import { Alert } from "@/components/Alert";
import { Facts } from "@/components/Facts";
import type { ExitExportOverview } from "@/generated/ExitExportOverview";
import type { ExitExportView } from "@/generated/ExitExportView";
import type { RequestExitExportInput } from "@/generated/RequestExitExportInput";
import { useCommandQuery } from "@/lib/commands";
import { ReauthConfirmDialog } from "@/lib/ReauthConfirmDialog";
import styles from "@/styles/layout.module.css";
import { EXIT_EXPORT_QUERIES, GET_EXIT_EXPORT_OVERVIEW, REQUEST_EXIT_EXPORT } from "../contract";
import { asksUnencrypted, ExitFolderStep, type FolderConfirmation } from "./ExitFolderStep";
import { aboutSize } from "./exitExportText";

/**
 * What the package would hold now and the space its drive needs, as the engine measured
 * them, so a full drive is not found halfway through the export (#5087).
 */
function PackageContents() {
  const overview = useCommandQuery<ExitExportOverview>(GET_EXIT_EXPORT_OVERVIEW);
  if (overview.isError) {
    return <p className={styles.hint}>The size of the package could not be measured.</p>;
  }
  const measured = overview.data;
  const pending = "Measuring…";
  return (
    <div className={styles.stack}>
      <h3 className={styles.subheading}>What the package holds</h3>
      <Facts
        items={[
          {
            label: "Database",
            value: measured ? aboutSize(measured.databaseBytes) : pending,
          },
          {
            label: "Stored files",
            value: measured ? `${measured.artifactCount} (report PDFs, result files)` : pending,
          },
          { label: "Also", value: "audit anchors, data dictionary, independent verifier" },
          {
            label: "Space needed",
            value: measured ? aboutSize(measured.neededBytes) : pending,
          },
        ]}
      />
    </div>
  );
}

/**
 * Requests the exit export (REQ-OPS-010, NFR-12; design brief §5): every record, in an open
 * format, in a folder the person chooses next. It is the most sensitive command (E15), so it
 * needs the password and a reason, and it is audited. The dialog says what the package holds
 * and the space it needs before any folder is chosen; the engine then refuses a drive without
 * room, and asks once more for a drive it does not know to be encrypted.
 */
export function ExitExportDialog({ onClose }: { onClose: () => void }) {
  return (
    <ReauthConfirmDialog<FolderConfirmation, RequestExitExportInput, ExitExportView>
      title="Export all data"
      confirmLabel="Choose folder and export"
      confirmIcon={FolderOpen}
      variant="primary"
      command={{ name: REQUEST_EXIT_EXPORT, invalidates: EXIT_EXPORT_QUERIES }}
      extraDefaults={{ confirmUnencrypted: false }}
      withReason
      reasonExample="Independent copy before the annual audit"
      toInput={({ reason, password, confirmUnencrypted }) => ({
        reason: reason.trim(),
        password,
        confirmUnencrypted,
      })}
      successTitle={(exported) => `Exit export requested to ${exported.folderLabel}`}
      onClose={onClose}
      errorTitle="Not exported"
      cancelledText="No folder was chosen, so nothing was exported."
      footer={<ExitFolderStep />}
      isQuestion={asksUnencrypted}
    >
      <Alert tone="warning" title="The package is not encrypted">
        It holds patient information in plain, readable files. Save it only to encrypted media, and
        keep it as you keep patient records.
      </Alert>
      <PackageContents />
    </ReauthConfirmDialog>
  );
}
