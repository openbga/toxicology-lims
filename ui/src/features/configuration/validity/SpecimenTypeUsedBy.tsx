import { Link } from "react-router";
import { QueryContent } from "@/components/QueryContent";
import { Section } from "@/components/Section";
import type { SpecimenTypeUsage } from "@/generated/SpecimenTypeUsage";
import type { SpecimenTypeUse } from "@/generated/SpecimenTypeUse";
import { useCommandQuery } from "@/lib/commands";
import { methodPath, orderablePath } from "../catalogColumns";
import styles from "../configuration.module.css";
import { SPECIMEN_TYPE_USAGE } from "../contract";

function Uses({
  title,
  uses,
  path,
}: {
  title: string;
  uses: SpecimenTypeUse[];
  path: (id: string) => string;
}) {
  if (uses.length === 0) return null;
  return (
    <>
      <h3>{title}</h3>
      <ul className={styles.usedBy}>
        {uses.map((use) => (
          <li key={`${use.id}-${use.version}`}>
            <Link to={path(use.id)}>
              {use.code} {use.name}
            </Link>{" "}
            version {use.version} ({use.status === "approved" ? "in effect" : use.status})
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Where the specimen type is used: the methods, tests and panels whose version in effect or
 * draft uses it, as links to their pages.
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
            <p>No method, test or panel in effect or in draft uses this specimen type.</p>
          ) : (
            <>
              <Uses title="Methods" uses={used.methods} path={methodPath} />
              <Uses title="Tests and panels" uses={used.tests} path={orderablePath} />
            </>
          )
        }
      </QueryContent>
    </Section>
  );
}
