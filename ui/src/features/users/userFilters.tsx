import { useMemo } from "react";
import { Button } from "@/components/Button";
import { FindField, findRows } from "@/components/FindField";
import { Select } from "@/components/Select";
import type { RoleInfo } from "@/generated/RoleInfo";
import type { UserSummary } from "@/generated/UserSummary";
import { type Choice, choiceOf } from "@/lib/choices";
import { useFindParam } from "@/lib/findParam";
import { useClearSearchParams, useSearchParam } from "@/lib/searchParam";

const ALL = "all";
type StatusFilter = typeof ALL | "active" | "disabled" | "not_set_up";

const STATUS_FILTERS: readonly Choice<StatusFilter>[] = [
  { id: ALL, label: "Any status" },
  { id: "active", label: "Active" },
  { id: "disabled", label: "Disabled" },
  { id: "not_set_up", label: "Not set up" },
];

/** Whether a user falls under a status choice: "Not set up" is an authenticator not enrolled. */
const IN_STATUS: Record<StatusFilter, (user: UserSummary) => boolean> = {
  all: () => true,
  active: (user) => user.status === "active",
  disabled: (user) => user.status === "disabled",
  not_set_up: (user) => !user.mfaEnrolled,
};

/**
 * The find text, the status and the role as the address holds them (`?q=`, `?status=`,
 * `?role=`), the users they keep, and how many users each status choice holds under the find
 * text and the role. A role in the address that the catalog does not have is ignored.
 */
export function useUserFilters(users: readonly UserSummary[], roles: readonly RoleInfo[]) {
  const [query, setQuery] = useFindParam();
  const [statusParam, setStatusParam] = useSearchParam("status");
  const [roleParam, setRoleParam] = useSearchParam("role");
  const clear = useClearSearchParams("status", "role");
  const status = choiceOf(STATUS_FILTERS, statusParam) ?? ALL;
  const role = roles.find((each) => each.code === roleParam)?.code ?? null;
  const base = useMemo(
    () =>
      findRows(
        users.filter((user) => role === null || user.roles.some((held) => held === role)),
        query,
        (user) => [user.displayName, user.username],
      ),
    [users, role, query],
  );
  const shown = useMemo(() => base.filter(IN_STATUS[status]), [base, status]);
  const counts = useMemo(
    () =>
      Object.fromEntries(
        STATUS_FILTERS.map(({ id }) => [id, base.filter(IN_STATUS[id]).length]),
      ) as Record<StatusFilter, number>,
    [base],
  );
  return {
    query,
    setQuery,
    status,
    setStatus: (next: string | null) =>
      setStatusParam(choiceOf(STATUS_FILTERS, next) === ALL ? null : next),
    role,
    setRole: (next: string | null) => setRoleParam(next === ALL ? null : next),
    counts,
    shown,
    isFiltered: status !== ALL || role !== null,
    clear,
  };
}

export type UserFilters = ReturnType<typeof useUserFilters>;

/** Find, Status with its counts, Role, and Clear filters while a filter is set. */
export function UserFilterControls({
  filters,
  roles,
}: {
  filters: UserFilters;
  roles: readonly RoleInfo[];
}) {
  return (
    <>
      <FindField
        label="Find users"
        placeholder="Name or user name"
        value={filters.query}
        onChange={filters.setQuery}
      />
      <Select
        layout="inline"
        label="Status"
        name="status"
        options={STATUS_FILTERS.map(({ id, label }) => ({
          id,
          label: `${label} (${filters.counts[id]})`,
        }))}
        value={filters.status}
        onChange={filters.setStatus}
      />
      <Select
        layout="inline"
        label="Role"
        name="role"
        options={[
          { id: ALL, label: "Any role" },
          ...roles.map(({ code, label }) => ({ id: code, label })),
        ]}
        value={filters.role ?? ALL}
        onChange={filters.setRole}
      />
      {filters.isFiltered && (
        <Button variant="quiet" onPress={filters.clear}>
          Clear filters
        </Button>
      )}
    </>
  );
}
