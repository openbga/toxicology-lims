import { StatusBadge } from "@/components/StatusBadge";
import type { MeasurementView } from "@/generated/MeasurementView";
import styles from "@/styles/layout.module.css";
import { measurementSource, measurementText } from "../resultLabels";

/** Source measurements as the analyzer reported them, each with where it came from. */
export function MeasurementList({
  label,
  measurements,
  className = styles.list,
}: {
  label: string;
  measurements: readonly MeasurementView[];
  /** The list's style; the default is indented, for a list under a heading. */
  className?: string;
}) {
  return (
    <ul aria-label={label} className={className}>
      {measurements.map((measurement) => (
        <li key={measurement.measurementId}>
          {measurementText(measurement)}. {measurementSource(measurement)}
          {measurement.superseded && (
            <>
              {" "}
              <StatusBadge tone="neutral">Replaced by a later export</StatusBadge>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
