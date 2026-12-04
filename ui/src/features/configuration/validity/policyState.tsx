import { useMemo } from "react";
import { Select } from "@/components/Select";
import { StatusBadge } from "@/components/StatusBadge";
import type { SpecimenTypeView } from "@/generated/SpecimenTypeView";
import { useSearchParam } from "@/lib/searchParam";
import { type DirectoryFilters, useClearParams } from "../Directory";
import { RETIRED_PARAM, useShowRetired } from "../useShowRetired";
import type { VersionNumbers } from "../VersionState";

/**
 * "v1 in effect", "v1 in effect, v2 awaiting approval", "v1 awaiting approval" or "No validity
 * policy", from the engine's version numbers; nothing here decides which version is in effect.
 */
export function policyStateText({ versionInEffect, draftVersion }: VersionNumbers): string {
  const inEffect = versionInEffect === null ? null : `v${versionInEffect} in effect`;
  const draft = draftVersion === null ? null : `v${draftVersion} awaiting approval`;
  if (inEffect && draft) return `${inEffect}, ${draft}`;
  return inEffect ?? draft ?? "No validity policy";
}

/**
 * The validity policy state: green only while a version is in effect and nothing awaits
 * approval. A type with no policy cannot have a validity assessment, so it is a warning too.
 */
export function PolicyState({ record }: { record: VersionNumbers }) {
  const tone =
    record.versionInEffect !== null && record.draftVersion === null ? "success" : "warning";
  return <StatusBadge tone={tone}>{policyStateText(record)}</StatusBadge>;
}

const ALL = "all";
const PARAM = "policy";

const STATES: readonly { id: string; label: string; keep: (row: SpecimenTypeView) => boolean }[] = [
  { id: "in-effect", label: "In effect", keep: (row) => row.versionInEffect !== null },
  { id: "awaiting-approval", label: "Awaiting approval", keep: (row) => row.draftVersion !== null },
  {
    id: "none",
    label: "No validity policy",
    keep: (row) => row.versionInEffect === null && row.draftVersion === null,
  },
];

/**
 * The validity policy filter, in the URL as `?policy=`, each option with its count over the
 * types in scope (a type with a version in effect and a draft counts under both), and "Show
 * retired" under More filters: retired types are out of the counts until shown.
 */
export function usePolicyFilter(
  rows: readonly SpecimenTypeView[] | undefined,
): DirectoryFilters<SpecimenTypeView> {
  const [param, setParam] = useSearchParam(PARAM);
  const { showRetired, moreFilters, scopeLabel } = useShowRetired("specimen types");
  const clear = useClearParams([PARAM, RETIRED_PARAM]);
  const state = STATES.find((each) => each.id === param);
  const keep = useMemo(() => state?.keep ?? (() => true), [state]);
  const scope = useMemo(() => (row: SpecimenTypeView) => showRetired || row.active, [showRetired]);
  const counted = rows?.filter(scope) ?? [];
  const options = [
    { id: ALL, label: `All (${counted.length})` },
    ...STATES.map((each) => ({
      id: each.id,
      label: `${each.label} (${counted.filter(each.keep).length})`,
    })),
  ];
  return {
    controls: (
      <Select
        layout="inline"
        label="Validity policy"
        name="policy"
        options={options}
        value={state?.id ?? ALL}
        onChange={(value) => setParam(value === ALL ? null : value)}
      />
    ),
    moreFilters,
    scopeLabel,
    scope,
    isSet: state !== undefined || showRetired,
    keep,
    clear,
  };
}
