//! The run list: each run with its method, who created it, its positions by kind, how far QC
//! has been assessed and what its imports gave, and the counts behind the list's Show filter
//! (#5004). Runs carry container labels but no demographics, so any signed-in user may read
//! them, as `get_run` allows.

use lis_analytical::{ListRunsPageInput, RunCounts, RunId, RunState, RunSummary};
use lis_catalog::MethodVersionId;
use lis_core::{CommandError, InstrumentId};
use lis_results::ResultError;
use serde::Deserialize;
use ts_rs::TS;

use crate::commands::people::name_recorders;
use crate::engine::Engine;
use crate::registry::{Access, CommandSpec, spec};

pub(crate) const LIST_RUNS: CommandSpec =
    spec("list_runs", "analytical.list_runs", Access::Session);
pub(crate) const COUNT_RUNS: CommandSpec =
    spec("count_runs", "analytical.count_runs", Access::Session);

/// Input of `list_runs`.
#[derive(Debug, Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(export)]
pub struct ListRunsInput {
    /// Only runs in this state.
    #[serde(default)]
    #[ts(optional)]
    pub state: Option<RunState>,
    /// Only runs of this instrument.
    #[serde(default)]
    #[ts(optional)]
    pub instrument_id: Option<InstrumentId>,
    /// Frozen method filter used for repeat placement.
    #[serde(default)]
    #[ts(optional = nullable)]
    pub method_version_id: Option<MethodVersionId>,
    /// Only runs of the method with this code, whatever the version.
    #[serde(default)]
    #[ts(optional = nullable)]
    pub method_code: Option<String>,
    /// Find text, matched anywhere in a method code, instrument name, container label or
    /// accession number, ignoring ASCII case.
    #[serde(default)]
    #[ts(optional = nullable)]
    pub search: Option<String>,
    /// Last row of the previous stable page.
    #[serde(default)]
    #[ts(optional = nullable)]
    pub after_run_id: Option<RunId>,
    /// Page size (1–500); omitted preserves the historical 500-row request.
    #[serde(default)]
    #[ts(optional = nullable)]
    pub limit: Option<u32>,
}

/// Input of `count_runs`: the list's filters other than the state.
#[derive(Debug, Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(export)]
pub struct CountRunsInput {
    /// Only runs of this instrument.
    #[serde(default)]
    #[ts(optional = nullable)]
    pub instrument_id: Option<InstrumentId>,
    /// Only runs of the method with this code.
    #[serde(default)]
    #[ts(optional = nullable)]
    pub method_code: Option<String>,
    /// Find text, as in `list_runs`.
    #[serde(default)]
    #[ts(optional = nullable)]
    pub search: Option<String>,
}

/// Each run's imports counted: when they came and how many results wait or are approved.
fn add_result_counts(
    conn: &rusqlite::Connection,
    runs: &mut [RunSummary],
) -> Result<(), ResultError> {
    for run in runs {
        let results = lis_results::run_result_counts(conn, run.run_id)?;
        run.results_imported_at = results.imported_at;
        run.result_count = results.total;
        run.results_approved_count = results.approved;
        run.results_waiting_count = results.waiting;
    }
    Ok(())
}

impl Engine {
    /// `list_runs`: the page of runs, with who created each named and the result facts of
    /// each run's imports counted.
    pub async fn list_runs(&self, input: ListRunsInput) -> Result<Vec<RunSummary>, CommandError> {
        self.run(&LIST_RUNS, |call| async move {
            self.read(&call, move |conn| {
                let mut runs = lis_analytical::list_runs_page(
                    conn,
                    ListRunsPageInput {
                        state: input.state,
                        instrument_id: input.instrument_id,
                        method_version_id: input.method_version_id,
                        method_code: input.method_code,
                        search: input.search,
                        after_run_id: input.after_run_id,
                        limit: input.limit.unwrap_or(500),
                    },
                )?;
                name_recorders(
                    conn,
                    &mut runs,
                    |run| Some(run.created_by.as_str()),
                    |run, name| run.created_by_display = name,
                )?;
                add_result_counts(conn, &mut runs)?;
                Ok::<_, ResultError>(runs)
            })
            .await
        })
        .await
    }

    /// `count_runs`: open and closed runs under the instrument, method and find filters.
    pub async fn count_runs(&self, input: CountRunsInput) -> Result<RunCounts, CommandError> {
        self.run(&COUNT_RUNS, |call| async move {
            self.read(&call, move |conn| {
                lis_analytical::count_runs(
                    conn,
                    &ListRunsPageInput {
                        state: None,
                        instrument_id: input.instrument_id,
                        method_version_id: None,
                        method_code: input.method_code,
                        search: input.search,
                        after_run_id: None,
                        limit: 1,
                    },
                )
            })
            .await
        })
        .await
    }
}
