import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button } from "@/components/Button";
import { DataGrid, type DataGridColumn } from "@/components/DataGrid";
import { Page, PageHeader } from "@/components/Page";
import { QueryContent } from "@/components/QueryContent";
import { RefreshControl } from "@/components/RefreshControl";
import { Select } from "@/components/Select";
import { Timestamp } from "@/components/Timestamp";
import { Toolbar } from "@/components/Toolbar";
import type { RunDetail } from "@/generated/RunDetail";
import type { WorklistEntry } from "@/generated/WorklistEntry";
import type { WorklistMethod } from "@/generated/WorklistMethod";
import type { WorklistOverview } from "@/generated/WorklistOverview";
import { useCommandQuery } from "@/lib/commands";
import styles from "@/styles/layout.module.css";
import { GET_WORKLIST_OVERVIEW, LIST_WORKLIST } from "../contract";
import { runPath, WORKLIST_PATH } from "../paths";
import { CreateRunDialog } from "./CreateRunDialog";
import { PrepBatchSection } from "./PrepBatchSection";
import runs from "./runs.module.css";
import { versionInEffect, WorklistCards } from "./WorklistCards";
import list from "./worklist.module.css";

/** Accessioning adds containers while the screen is open, so the overview asks again. */
const OVERVIEW_POLL_MS = 60_000;

const OVERVIEW_LINE =
  "Accepted containers waiting for a run, by method. Choose a method to see its containers.";

const COLUMNS: readonly DataGridColumn<WorklistEntry>[] = [
  {
    id: "container",
    header: "Container",
    cell: (row) => <span className={styles.code}>{row.labelCode}</span>,
    sortValue: (row) => row.labelCode,
    width: 160,
  },
  {
    id: "accession",
    header: "Accession",
    cell: (row) => row.accessionNumber,
    sortValue: (row) => row.accessionNumber,
    width: 160,
  },
  { id: "type", header: "Specimen type", cell: (row) => row.specimenTypeCode, width: 140 },
  { id: "tests", header: "Tests", cell: (row) => row.orderables.join(", ") },
  {
    id: "received",
    header: "Received",
    cell: (row) => <Timestamp short value={row.receivedAt} />,
    zoned: true,
    sortValue: (row) => row.receivedAt,
    width: 200,
  },
];

/**
 * Accepted containers waiting for a run (REQ-ANA-001). The screen opens on an overview, one
 * card per method with its version in effect, the containers waiting and the oldest receipt;
 * a laboratory with one method opens straight on that method's worklist. A method's worklist
 * shows its containers, the start of a run and its preparation batch. The version in effect is
 * chosen automatically; a Version choice appears only when the method has several approved
 * versions. The method stays in the address (`?method=`), and a chosen older version too
 * (`&version=`). No patient details are shown; each row names the container and its accession.
 */
export function WorklistPage() {
  const [params, setParams] = useSearchParams();
  const overview = useCommandQuery<WorklistOverview>(GET_WORKLIST_OVERVIEW, undefined, {
    refetchInterval: OVERVIEW_POLL_MS,
  });
  const methods = overview.data?.methods ?? [];
  const asked = params.get("method");
  const method =
    methods.find((each) => each.methodId === asked) ??
    (asked === null && methods.length === 1 ? methods[0] : undefined);
  const choose = (methodId: string, versionId?: string) => {
    const next = new URLSearchParams({ method: methodId });
    if (versionId) next.set("version", versionId);
    setParams(next);
  };
  return (
    <Page layout="collection">
      <PageHeader
        title="Worklist"
        description={overview.data && !method ? OVERVIEW_LINE : undefined}
      />
      <QueryContent
        query={overview}
        what="worklist"
        empty={{
          when: (data) => data.methods.length === 0,
          title: "No method to run",
          description: "No method has an approved version yet.",
        }}
      >
        {(data) =>
          method ? (
            <MethodWorklist
              key={method.methodId}
              methods={data.methods}
              method={method}
              versionId={params.get("version")}
              onChoose={choose}
              refetchOverview={() => void overview.refetch()}
            />
          ) : (
            <Overview methods={data.methods} onOpen={(each) => choose(each.methodId)} />
          )
        }
      </QueryContent>
    </Page>
  );
}

/** The cards, and the Create run dialog for the card whose button was pressed. */
function Overview({
  methods,
  onOpen,
}: {
  methods: readonly WorklistMethod[];
  onOpen: (method: WorklistMethod) => void;
}) {
  const navigate = useNavigate();
  const [creating, setCreating] = useState<WorklistMethod | null>(null);
  return (
    <>
      <WorklistCards methods={methods} onOpen={onOpen} onCreateRun={setCreating} />
      {creating && (
        <CreateRunDialog
          methodVersionId={versionInEffect(creating).methodVersionId}
          onCreated={(run: RunDetail) => navigate(runPath(run.runId))}
          onClose={() => setCreating(null)}
        />
      )}
    </>
  );
}

interface MethodWorklistProps {
  methods: readonly WorklistMethod[];
  method: WorklistMethod;
  /** A version asked for in the address; used when it is one of the method's. */
  versionId: string | null;
  onChoose: (methodId: string, versionId?: string) => void;
  refetchOverview: () => void;
}

/** One method's waiting containers, with Refresh and Create run, and its preparation batch. */
function MethodWorklist({
  methods,
  method,
  versionId,
  onChoose,
  refetchOverview,
}: MethodWorklistProps) {
  const navigate = useNavigate();
  const [isCreating, setCreating] = useState(false);
  const chosen =
    method.versions.find((version) => version.methodVersionId === versionId) ??
    versionInEffect(method);
  const worklist = useCommandQuery<WorklistEntry[]>(LIST_WORKLIST, {
    input: { methodVersionId: chosen.methodVersionId },
  });
  const refresh = {
    dataUpdatedAt: worklist.dataUpdatedAt,
    isFetching: worklist.isFetching,
    refetch: () => {
      void worklist.refetch();
      refetchOverview();
    },
  };
  return (
    <>
      {methods.length > 1 && (
        <nav aria-label="Breadcrumb">
          <ol className={list.crumbs}>
            <li className={list.crumb}>
              <Link to={WORKLIST_PATH}>All methods</Link>
              <ChevronRight aria-hidden="true" className={list.icon} />
            </li>
            <li aria-current="page" className={`${list.crumb} ${list.here}`}>
              {method.name}
            </li>
          </ol>
        </nav>
      )}
      <Toolbar
        variant="collection"
        actions={
          <div className={list.end}>
            <RefreshControl query={refresh} />
            <Button variant="primary" onPress={() => setCreating(true)}>
              Create run
            </Button>
          </div>
        }
      >
        <Select
          layout="inline"
          label="Method"
          name="method"
          options={methods.map((each) => ({
            id: each.methodId,
            label: `${each.name} · ${each.waiting} waiting`,
          }))}
          value={method.methodId}
          onChange={(id) => id && onChoose(id)}
        />
        {method.versions.length > 1 ? (
          <Select
            layout="inline"
            label="Version"
            name="version"
            options={method.versions.map((version) => ({
              id: version.methodVersionId,
              label: `Version ${version.version}${version.current ? " — current" : " — existing orders"} · ${version.waiting} waiting`,
            }))}
            value={chosen.methodVersionId}
            onChange={(id) => id && onChoose(method.methodId, id)}
          />
        ) : (
          <span className={list.note}>
            Version {chosen.version} in effect (chosen automatically)
          </span>
        )}
      </Toolbar>
      {isCreating && (
        <CreateRunDialog
          methodVersionId={chosen.methodVersionId}
          onCreated={(run: RunDetail) => navigate(runPath(run.runId))}
          onClose={() => setCreating(false)}
        />
      )}
      <Worklist query={worklist} />
      <div className={runs.preparation}>
        <PrepBatchSection key={chosen.methodVersionId} methodVersionId={chosen.methodVersionId} />
      </div>
    </>
  );
}

function Worklist({ query }: { query: ReturnType<typeof useCommandQuery<WorklistEntry[]>> }) {
  return (
    <QueryContent
      query={query}
      what="worklist"
      empty={{
        when: (rows) => rows.length === 0,
        title: "No containers waiting",
        description: "No accepted container needs this method version.",
      }}
    >
      {(rows) => (
        <DataGrid
          label="Waiting containers"
          columns={COLUMNS}
          rows={rows}
          getRowId={(row) => row.containerId}
          fill
        />
      )}
    </QueryContent>
  );
}
