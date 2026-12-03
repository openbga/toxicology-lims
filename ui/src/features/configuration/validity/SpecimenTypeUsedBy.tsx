import { Link } from "react-router";
import { QueryContent } from "@/components/QueryContent";
import { Section } from "@/components/Section";
import type { SpecimenTypeUsage } from "@/generated/SpecimenTypeUsage";
import type { SpecimenTypeUse } from "@/generated/SpecimenTypeUse";
import { useCommandQuery } from "@/lib/commands";
import { methodPath, orderablePath } from "../catalogColumns";
import styles from "../configuration.module.css";
import { SPECIMEN_TYPE_USAGE } from "../contract";

/** One link per method, test or panel, by code; its name and version are the tooltip. */
function UsedByGroup({
  label,
  uses,
  path,
}: {
  label: string;
  uses: SpecimenTypeUse[];
  path: (id: string) => string;
}) {
  if (uses.length === 0) return null;
  const byId = new Map(uses.map((use) => [use.id, use]));
  return (
    <div className={styles.usedByGroup}>
      <span className={styles.usedByLabel}>{label}</span>
      {[...byId.values()].map((use) => (
        <Link key={use.id} to={path(use.id)} title={`${use.name}, version ${use.version}`}>
          {use.code}
        </Link>
      ))}
    </div>
  );
}

/**
 * Where the specimen type is used: the methods, then the tests and panels whose version in
 * effect or draft uses it, as links by code, on one row.
 */
export function SpecimenTypeUsedBy({ specimenTypeId }: { specimenTypeId: string }) {
  const usage = useCommandQuery<SpecimenTypeUsage>(SPECIMEN_TYPE_USAGE, {
    input: { specimenTypeId },
  });
  return (
    <Section title="Used by">
      <QueryContent query={usage} what="specimen type usage">
        {(used) =>
          used.methods.length === 0 && used.tests.length === 0 ? (
            <p className={styles.usedByLabel}>
              No method, test or panel in effect or in draft uses this specimen type.
            </p>
          ) : (
            <div className={styles.usedBy}>
              <UsedByGroup label="Methods" uses={used.methods} path={methodPath} />
              <UsedByGroup label="Tests" uses={used.tests} path={orderablePath} />
            </div>
          )
        }
      </QueryContent>
    </Section>
  );
}
