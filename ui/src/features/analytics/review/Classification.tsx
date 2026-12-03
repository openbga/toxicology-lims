import type { ResultRevisionView } from "@/generated/ResultRevisionView";
import { classificationText } from "../resultLabels";

/**
 * The cutoff classification in words. Only "Meets cutoff" stands out, in bold, without a badge
 * or color: results are colored only by the laboratory's flags (UI standards, "Result flags"),
 * and the report's Results tab shows it the same way (#4982).
 */
export function Classification({ revision }: { revision: ResultRevisionView }) {
  const text = classificationText(revision);
  return revision.classification === "meets_cutoff" ? <strong>{text}</strong> : text;
}
