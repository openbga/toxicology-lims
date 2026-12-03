//! What is going on at each label printer and storage location (REQ-SPC-001, REQ-SPC-003): the
//! counts the setup lists show and the recent jobs and stored containers their panels list.
//! The counts carry no container and any signed-in user may read them, like the printers
//! themselves. The lists of jobs and containers disclose label codes and accession numbers, so
//! they are audited reads with the material authority.

use lis_audit::AuditDetail;
use lis_core::{CommandError, UtcTimestamp};
use lis_specimens::{
    LocationActivity, LocationId, OpenExcursion, PrinterActivity, PrinterId, PrinterJob,
    SpecimenError, StoredContainer, TestLabelResult, actions,
};
use serde::Deserialize;
use ts_rs::TS;

use super::{MANAGE_CONFIGURATION, MATERIAL_READ};
use crate::engine::Engine;
use crate::pipeline::{Failure, access};
use crate::registry::{Access, CommandSpec, spec};

/// Most rows a panel list asks for.
const MAX_ROWS: u32 = 100;

pub(crate) const LIST_PRINTER_ACTIVITY: CommandSpec = spec(
    "list_printer_activity",
    "specimen.list_printer_activity",
    Access::Session,
);
pub(crate) const LIST_PRINTER_JOBS: CommandSpec = spec(
    "list_printer_jobs",
    "specimen.list_printer_jobs",
    MATERIAL_READ,
);
pub(crate) const LIST_LOCATION_ACTIVITY: CommandSpec = spec(
    "list_location_activity",
    "specimen.list_location_activity",
    Access::Session,
);
pub(crate) const LIST_LOCATION_CONTAINERS: CommandSpec = spec(
    "list_location_containers",
    "specimen.list_location_containers",
    MATERIAL_READ,
);

pub(crate) const PRINT_TEST_LABEL: CommandSpec = spec(
    "print_test_label",
    actions::PRINT_TEST_LABEL,
    MANAGE_CONFIGURATION,
);
pub(crate) const LIST_LOCATION_EXCURSIONS: CommandSpec = spec(
    "list_location_excursions",
    "specimen.list_location_excursions",
    MATERIAL_READ,
);

/// Input of `print_test_label`.
#[derive(Debug, Clone, Copy, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(export)]
pub struct PrintTestLabelInput {
    /// The printer to send the synthetic label to.
    pub printer_id: PrinterId,
}

/// Input of `list_printer_activity`.
#[derive(Debug, Clone, Copy, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(export)]
pub struct ListPrinterActivityInput {
    /// The start of today in the laboratory's time zone: failures since then are counted.
    pub since: UtcTimestamp,
}

/// Input of `list_printer_jobs`.
#[derive(Debug, Clone, Copy, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(export)]
pub struct ListPrinterJobsInput {
    /// The printer.
    pub printer_id: PrinterId,
    /// Rows asked for, 1 to 100.
    pub limit: u32,
}

/// Input of `list_location_containers`.
#[derive(Debug, Clone, Copy, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(export)]
pub struct ListLocationContainersInput {
    /// The storage location.
    pub location_id: LocationId,
    /// Rows asked for, 1 to 100.
    pub limit: u32,
}

fn limit_in_range(limit: u32) -> Result<u32, SpecimenError> {
    if (1..=MAX_ROWS).contains(&limit) {
        Ok(limit)
    } else {
        Err(SpecimenError::Invalid(lis_core::FieldError {
            field: "limit".to_owned(),
            code: "out_of_range".to_owned(),
            message: "Ask for between 1 and 100 rows.".to_owned(),
        }))
    }
}

impl Engine {
    /// `print_test_label`: audits the request, sends a synthetic label (no container, no
    /// patient) outside any transaction, then audits what became of it. A failed hand-off is
    /// a result, not an error; `handed_off` means the bytes reached the printer or spooler.
    pub async fn print_test_label(
        &self,
        input: PrintTestLabelInput,
    ) -> Result<TestLabelResult, CommandError> {
        let destinations = self.printer_destinations;
        let marking = crate::demo::label_marking(self.installation_kind);
        self.run(&PRINT_TEST_LABEL, |call| async move {
            let printer_id = input.printer_id;
            let request = self
                .write(&call, move |ctx| {
                    lis_specimens::start_test_label(ctx, printer_id)
                })
                .await?;
            let delivery = tokio::task::spawn_blocking(move || {
                lis_specimens::deliver_label(&request, destinations, marking)
            })
            .await
            .map_err(|_| Failure::Internal("test label task stopped".to_owned()))?;
            let result = TestLabelResult::from(&delivery);
            self.write(&call, move |ctx| {
                lis_specimens::record_test_label_result(ctx, printer_id, &delivery)
            })
            .await?;
            Ok(result)
        })
        .await
    }

    /// `list_printer_activity`.
    pub async fn list_printer_activity(
        &self,
        input: ListPrinterActivityInput,
    ) -> Result<Vec<PrinterActivity>, CommandError> {
        self.run(&LIST_PRINTER_ACTIVITY, |call| async move {
            self.read(&call, move |conn| {
                lis_specimens::printer_activity(conn, input.since)
            })
            .await
        })
        .await
    }

    /// `list_printer_jobs` (audited read): the printer's recent label jobs with their label codes.
    pub async fn list_printer_jobs(
        &self,
        input: ListPrinterJobsInput,
    ) -> Result<Vec<PrinterJob>, CommandError> {
        self.run(&LIST_PRINTER_JOBS, |call| async move {
            self.audited_read(
                &call,
                move |conn| {
                    lis_specimens::printer_jobs(
                        conn,
                        input.printer_id,
                        limit_in_range(input.limit)?,
                    )
                },
                move |rows| {
                    access(LIST_PRINTER_JOBS.action)
                        .record("printer", input.printer_id)
                        .detail("returned", AuditDetail::count(rows.len()))
                },
            )
            .await
        })
        .await
    }

    /// `list_location_activity`.
    pub async fn list_location_activity(&self) -> Result<Vec<LocationActivity>, CommandError> {
        self.run(&LIST_LOCATION_ACTIVITY, |call| async move {
            self.read(&call, lis_specimens::location_activity).await
        })
        .await
    }

    /// `list_location_excursions` (audited read): the location's excursions not assessed yet.
    pub async fn list_location_excursions(
        &self,
        input: ListLocationContainersInput,
    ) -> Result<Vec<OpenExcursion>, CommandError> {
        self.run(&LIST_LOCATION_EXCURSIONS, |call| async move {
            self.audited_read(
                &call,
                move |conn| {
                    lis_specimens::location_open_excursions(
                        conn,
                        input.location_id,
                        limit_in_range(input.limit)?,
                    )
                },
                move |rows| {
                    access(LIST_LOCATION_EXCURSIONS.action)
                        .record("location", input.location_id)
                        .detail("returned", AuditDetail::count(rows.len()))
                },
            )
            .await
        })
        .await
    }

    /// `list_location_containers` (audited read).
    pub async fn list_location_containers(
        &self,
        input: ListLocationContainersInput,
    ) -> Result<Vec<StoredContainer>, CommandError> {
        self.run(&LIST_LOCATION_CONTAINERS, |call| async move {
            self.audited_read(
                &call,
                move |conn| {
                    lis_specimens::location_containers(
                        conn,
                        input.location_id,
                        limit_in_range(input.limit)?,
                    )
                },
                move |rows| {
                    access(LIST_LOCATION_CONTAINERS.action)
                        .record("location", input.location_id)
                        .detail("returned", AuditDetail::count(rows.len()))
                },
            )
            .await
        })
        .await
    }
}
