//! Reads of report records (NFR-07, REQ-RPT-002): who may read report
//! history, and the reads that record a preservation incident for stored
//! report content that fails its digest, before refusing it.

use lis_audit::{AuditDetail, AuditEvent};
use lis_core::{Capability, CommandError};
use lis_reporting::{
    ClientActivityView, CountReportsInput, DeliveryQueuePage, DestinationView,
    ListDeliveryDestinationsInput, ListDeliveryObligationsInput, ListReportTurnaroundsInput,
    ListReportsInput, PractitionerActivityView, ReportCounts, ReportId, ReportSummary,
    ReportTurnaroundView, ReportingError,
};
use rusqlite::Connection;

use crate::commands::reporting::{
    COUNT_REPORTS, LIST_DELIVERY_DESTINATIONS, LIST_DELIVERY_OBLIGATIONS, LIST_REPORTS,
};
use crate::engine::Engine;
use crate::pipeline::{Call, Failure, access};
use crate::registry::{Access, CommandSpec, spec};

/// The Clients list and page read each client's activity with `manage_configuration`.
pub(crate) const LIST_CLIENT_ACTIVITY: CommandSpec = spec(
    "list_client_activity",
    "report.list_client_activity",
    Access::Capability(Capability::ManageConfiguration),
);

/// The Practitioners list and panel read each practitioner's activity with `manage_configuration`.
pub(crate) const LIST_PRACTITIONER_ACTIVITY: CommandSpec = spec(
    "list_practitioner_activity",
    "report.list_practitioner_activity",
    Access::Capability(Capability::ManageConfiguration),
);

/// The Today page's turnaround chart reads release times for any signed-in user: no identifiers are returned.
pub(crate) const LIST_REPORT_TURNAROUNDS: CommandSpec = spec(
    "list_report_turnarounds",
    "report.list_report_turnarounds",
    Access::Session,
);

impl Engine {
    pub(crate) async fn record_workspace_incident(
        &self,
        call: &crate::pipeline::Call,
        incident: Option<lis_reporting::ContentIncident>,
    ) -> Result<(), Failure> {
        let Some(incident) = incident else {
            return Ok(());
        };
        self.write(call, move |ctx| {
            lis_reporting::record_content_incident(ctx, Capability::ReleaseReports, &incident)
        })
        .await?;
        Ok(())
    }

    /// `list_reports`: identifiers and states, with one access event.
    pub async fn list_reports(
        &self,
        input: ListReportsInput,
    ) -> Result<Vec<ReportSummary>, CommandError> {
        self.run(&LIST_REPORTS, |call| async move {
            let capability = self.require_report_reader(&call).await?;
            let filter = input.filter.as_str();
            let has_search = input.search.is_some();
            self.audited_report_read(
                &call,
                capability,
                move |conn| lis_reporting::list_reports(conn, &input),
                move |rows| {
                    access(LIST_REPORTS.action)
                        .detail("filter", AuditDetail::code(filter))
                        .detail("search_used", AuditDetail::boolean(has_search))
                        .detail("returned", AuditDetail::count(rows.len()))
                },
            )
            .await
        })
        .await
    }

    /// `count_reports`: how many reports each Show choice of the list holds, with one access
    /// event. The find text may name a patient, so only its use is audited.
    pub async fn count_reports(
        &self,
        input: CountReportsInput,
    ) -> Result<ReportCounts, CommandError> {
        self.run(&COUNT_REPORTS, |call| async move {
            let capability = self.require_report_reader(&call).await?;
            let has_search = input.search.is_some();
            self.audited_report_read(
                &call,
                capability,
                move |conn| lis_reporting::count_reports(conn, &input),
                move |_| {
                    access(COUNT_REPORTS.action)
                        .detail("search_used", AuditDetail::boolean(has_search))
                },
            )
            .await
        })
        .await
    }

    /// `list_delivery_obligations`: an audited page of the delivery queue.
    pub async fn list_delivery_obligations(
        &self,
        input: ListDeliveryObligationsInput,
    ) -> Result<DeliveryQueuePage, CommandError> {
        self.run(&LIST_DELIVERY_OBLIGATIONS, |call| async move {
            let filter = input.filter.as_str();
            let continued = input.after.is_some();
            self.audited_read(
                &call,
                move |conn| lis_reporting::delivery_queue_page(conn, input),
                move |page| {
                    access(LIST_DELIVERY_OBLIGATIONS.action)
                        .detail("filter", AuditDetail::code(filter))
                        .detail("continued", AuditDetail::boolean(continued))
                        .detail("returned", AuditDetail::count(page.items.len()))
                },
            )
            .await
        })
        .await
    }

    /// `list_delivery_destinations`: audited destination detail for any session.
    pub async fn list_delivery_destinations(
        &self,
        input: ListDeliveryDestinationsInput,
    ) -> Result<Vec<DestinationView>, CommandError> {
        self.run(&LIST_DELIVERY_DESTINATIONS, |call| async move {
            let client_scoped = input.client_id.is_some();
            let state_scoped = input.state.is_some();
            self.audited_read(
                &call,
                move |conn| lis_reporting::list_destinations(conn, input),
                move |rows| {
                    access(LIST_DELIVERY_DESTINATIONS.action)
                        .detail("client_scoped", AuditDetail::boolean(client_scoped))
                        .detail("state_scoped", AuditDetail::boolean(state_scoped))
                        .detail("returned", AuditDetail::count(rows.len()))
                },
            )
            .await
        })
        .await
    }

    /// `list_client_activity`: each client's latest order, orders of the last 30 days and
    /// released reports, for the Clients list and page. Counts only; one audited access.
    pub async fn list_client_activity(&self) -> Result<Vec<ClientActivityView>, CommandError> {
        self.run(&LIST_CLIENT_ACTIVITY, |call| async move {
            let now = self.clock.now();
            self.audited_read(
                &call,
                move |conn| lis_reporting::client_activity(conn, now),
                move |rows| {
                    access(LIST_CLIENT_ACTIVITY.action)
                        .detail("returned", AuditDetail::count(rows.len()))
                },
            )
            .await
        })
        .await
    }

    /// `list_practitioner_activity`: each practitioner's latest order and orders of the last
    /// 30 days, for the Practitioners list and panel. Counts only; one audited access.
    pub async fn list_practitioner_activity(
        &self,
    ) -> Result<Vec<PractitionerActivityView>, CommandError> {
        self.run(&LIST_PRACTITIONER_ACTIVITY, |call| async move {
            let now = self.clock.now();
            self.audited_read(
                &call,
                move |conn| lis_reporting::practitioner_activity(conn, now),
                move |rows| {
                    access(LIST_PRACTITIONER_ACTIVITY.action)
                        .detail("returned", AuditDetail::count(rows.len()))
                },
            )
            .await
        })
        .await
    }

    /// `list_report_turnarounds`: when each report of the last days was first released and how
    /// long after receipt of its specimen. Times only; one audited access.
    pub async fn list_report_turnarounds(
        &self,
        input: ListReportTurnaroundsInput,
    ) -> Result<Vec<ReportTurnaroundView>, CommandError> {
        self.run(&LIST_REPORT_TURNAROUNDS, |call| async move {
            let now = self.clock.now();
            let days = input.days;
            self.audited_read(
                &call,
                move |conn| lis_reporting::report_turnarounds(conn, now, &input),
                move |rows| {
                    access(LIST_REPORT_TURNAROUNDS.action)
                        .detail("days", AuditDetail::count(days as usize))
                        .detail("returned", AuditDetail::count(rows.len()))
                },
            )
            .await
        })
        .await
    }

    /// Report history is read with `manage_quality` (impact assessment) or
    /// `deliver_reports`; a caller with neither is refused and the denial
    /// audited. Returns the capability the read runs under.
    pub(crate) async fn require_report_reader(&self, call: &Call) -> Result<Capability, Failure> {
        if call.principal.require(Capability::ManageQuality).is_ok() {
            return Ok(Capability::ManageQuality);
        }
        self.write(call, |ctx| ctx.require(Capability::DeliverReports))
            .await?;
        Ok(Capability::DeliverReports)
    }

    /// A reporting read under `capability`. Stored report content that fails
    /// its digest is recorded as a preservation incident in its own
    /// transaction, then refused: it is never shown (NFR-07).
    pub(crate) async fn report_read<T, F>(
        &self,
        call: &Call,
        capability: Capability,
        query: F,
    ) -> Result<T, Failure>
    where
        F: FnOnce(&Connection) -> Result<T, ReportingError> + Send + 'static,
        T: Send + 'static,
    {
        let read = self
            .read(call, move |conn| Ok::<_, ReportingError>(query(conn)))
            .await?;
        let Err(ReportingError::ContentMismatch(incident)) = read else {
            return read.map_err(Into::into);
        };
        let recorded = incident.clone();
        self.write(call, move |ctx| {
            lis_reporting::record_content_incident(ctx, capability, &recorded)
        })
        .await?;
        Err(ReportingError::ContentMismatch(incident).into())
    }

    /// Records the damaged stored content of a report's current revision
    /// that no incident covers yet, in its own transaction, so the report
    /// can be shown with its incident instead of being refused (NFR-07).
    pub(crate) async fn record_damaged_content(
        &self,
        call: &Call,
        capability: Capability,
        report_id: ReportId,
    ) -> Result<(), Failure> {
        let damaged = self
            .read(call, move |conn| {
                lis_reporting::unrecorded_content_incident(conn, report_id)
            })
            .await?;
        let Some(incident) = damaged else {
            return Ok(());
        };
        self.write(call, move |ctx| {
            lis_reporting::record_content_incident(ctx, capability, &incident)
        })
        .await
        .map(drop)
    }

    /// [`Self::report_read`] of PHI: the access event `event(&data)` is
    /// appended before the data is returned.
    pub(crate) async fn audited_report_read<T, F, A>(
        &self,
        call: &Call,
        capability: Capability,
        query: F,
        event: A,
    ) -> Result<T, Failure>
    where
        F: FnOnce(&Connection) -> Result<T, ReportingError> + Send + 'static,
        T: Send + 'static,
        A: FnOnce(&T) -> AuditEvent,
    {
        let data = self.report_read(call, capability, query).await?;
        let event = event(&data);
        self.write(call, move |ctx| ctx.audit(event).map(drop))
            .await
            .map(|()| data)
    }
}
