import { Link } from "react-router";
import { Alert } from "@/components/Alert";
import type { ImportAttemptDetail } from "@/generated/ImportAttemptDetail";
import { failureText } from "../resultLabels";
import { failureAction } from "./fixLinks";

/** The words after "The whole message was held" for the failures with a short reason. */
function reason(attempt: ImportAttemptDetail): string {
  return attempt.failureCode === "unregistered_source"
    ? ": the instrument has no approved source"
    : "";
}

/** What went wrong and what to do, naming the instrument where the failure is about its source. */
function body(attempt: ImportAttemptDetail, instrument: string): string {
  return attempt.failureCode === "unregistered_source"
    ? `${instrument} has no approved sender or file template. Approve one, then use Retry import.`
    : failureText(attempt.failureCode);
}

/**
 * The reason a whole message or file was refused, as a red alert at the top of Outcome with
 * the fix as its action (#4977); nothing when the attempt has no failure.
 */
export function FailureAlert({
  attempt,
  instrument,
}: {
  attempt: ImportAttemptDetail;
  instrument: string;
}) {
  if (attempt.failureCode === null) return null;
  const action = failureAction(attempt, instrument);
  const what = attempt.file === null ? "message" : "file";
  return (
    <Alert tone="danger" title={`The whole ${what} was held${reason(attempt)}`}>
      <p>{body(attempt, instrument)}</p>
      {action && (
        <p>
          <Link to={action.to}>{action.label}</Link>
        </p>
      )}
    </Alert>
  );
}
