//! The released-report list (REQ-RPT-002): bounded pages, latest release first, each report
//! with its patient, client, ordered tests, how it relates to the one before, whether impact
//! is open and how far its delivery has come, and the counts behind the list's Show filter
//! (#5005). It names the patient, so the engine authorizes and audits every read.

use std::collections::{BTreeMap, btree_map::Entry};
use std::fmt::Display;

use lis_core::{Phi, UtcTimestamp};
use lis_identity::{ClientId, SubjectSummary};
use lis_orders::{OrderId, OrderedTestRef};
use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::error::ReportingError;
use crate::model::{
    ObligationStatus, ReportCompleteness, ReportId, ReportRelationship, ReportRevisionId,
    RevisionAvailability,
};
use crate::queries::report::{current_impact, obligation_views};
use crate::repo::delivery::destination_unusable;
use crate::repo::reports::{self, RevisionRow};
use lis_specimens::SpecimenId;

/// Longest find text, in characters.
const SEARCH_MAX: usize = 200;

lis_core::text_enum! {
    /// Report list filter.
    #[ts(export)]
    ReportListFilter {
        /// Every report with a released revision.
        All = "all",
        /// Reports whose latest revision is current.
        Current = "current",
        /// Current reports with a delivery obligation that no hand-off has met yet.
        NotDelivered = "not_delivered",
        /// Reports whose current revision is partial.
        Partial = "partial",
        /// Withdrawn reports.
        Withdrawn = "withdrawn",
    }
}

/// Input of `list_reports`.
#[derive(Debug, Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(export)]
pub struct ListReportsInput {
    /// Which reports.
    pub filter: ReportListFilter,
    /// Find text: anywhere in the report number, the accession number or the name or code of
    /// an ordered test or panel, ignoring ASCII case; or the start of a patient's name or
    /// identifier, a patient's exact birth date, or the client's name. Blank finds every
    /// report. It may name a patient, so it is never logged.
    #[serde(default)]
    #[ts(optional)]
    pub search: Option<Phi<String>>,
    /// At most this many.
    pub limit: u32,
    /// Only reports whose latest release is before this time (paging).
    #[serde(default)]
    #[ts(optional)]
    pub before_released_at: Option<UtcTimestamp>,
    /// Tie-breaker for a continuation at the same release timestamp.
    #[serde(default)]
    #[ts(optional)]
    pub before_report_id: Option<ReportId>,
}

/// Input of `count_reports`: the list's find text.
#[derive(Debug, Clone, Deserialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[ts(export)]
pub struct CountReportsInput {
    /// Find text, as in `list_reports`.
    #[serde(default)]
    #[ts(optional)]
    pub search: Option<Phi<String>>,
}

/// How many reports each Show choice of the list holds, under the find text.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ReportCounts {
    /// Every report with a released revision.
    #[ts(type = "number")]
    pub all: i64,
    /// Reports whose latest revision is current.
    #[ts(type = "number")]
    pub current: i64,
    /// Current reports with a delivery obligation that no hand-off has met yet.
    #[ts(type = "number")]
    pub undelivered: i64,
    /// Reports whose current revision is partial.
    #[ts(type = "number")]
    pub partial: i64,
    /// Withdrawn reports.
    #[ts(type = "number")]
    pub withdrawn: i64,
}

/// How far a report's delivery has come, counted like the report page's "Handed off X of Y".
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ReportDelivery {
    /// Delivery obligations not closed.
    #[ts(type = "number")]
    pub owed: i64,
    /// Of those, obligations a hand-off was attested for.
    #[ts(type = "number")]
    pub handed_off: i64,
    /// Why an obligation cannot be used, such as "Blocked: destination reported wrong".
    pub blocked: Option<String>,
}

/// One report in a list: identifiers and states, with the patient, client and ordered tests.
/// PHI: the engine audits the read.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct ReportSummary {
    pub report_id: ReportId,
    pub report_number: String,
    pub specimen_id: SpecimenId,
    pub accession_number: String,
    #[ts(type = "number")]
    pub latest_revision_no: i64,
    /// The latest revision, which Export PDF exports while it is current.
    pub latest_revision_id: ReportRevisionId,
    /// How the latest revision relates to the one before it.
    pub relationship: ReportRelationship,
    pub availability: RevisionAvailability,
    pub completeness: ReportCompleteness,
    pub released_at: UtcTimestamp,
    /// The patient the report is about.
    pub subject: SubjectSummary,
    /// The ordering client.
    pub client_name: String,
    /// The tests and panels ordered, in request order.
    pub ordered_tests: Vec<OrderedTestRef>,
    /// The current revision has open impact to assess.
    pub impact_open: bool,
    pub delivery: ReportDelivery,
    /// The query found another row beyond the requested limit. Identical on
    /// every returned row; an empty answer necessarily has no more rows.
    #[ts(optional)]
    pub has_more: Option<bool>,
}

/// What the find text names in the identity module, resolved through its published queries.
#[derive(Debug, Default)]
pub(crate) struct Matches {
    subject_ids: Vec<lis_identity::SubjectId>,
    client_ids: Vec<ClientId>,
}

/// The trimmed find text, `None` when absent or blank.
fn find_text(search: Option<&Phi<String>>) -> Result<Option<Phi<String>>, ReportingError> {
    let text = search.map(|text| text.expose().as_str());
    Ok(lis_core::optional_text("search", text, SEARCH_MAX)
        .map_err(ReportingError::Invalid)?
        .map(Phi::new))
}

/// A JSON array of IDs for `json_each`; hyphenated UUIDs need no escaping.
fn id_array<T: Display>(ids: &[T]) -> String {
    let quoted: Vec<_> = ids.iter().map(|id| format!("\"{id}\"")).collect();
    format!("[{}]", quoted.join(","))
}

fn matches_of(conn: &Connection, text: Option<&Phi<String>>) -> Result<Matches, ReportingError> {
    Ok(match text {
        Some(text) => Matches {
            subject_ids: lis_identity::subjects_matching(conn, text)?,
            client_ids: lis_identity::clients_matching(conn, text.expose())?,
        },
        None => Matches::default(),
    })
}

/// A `LIKE` pattern that finds `text` anywhere, `%`, `_` and `\` literal.
fn contains_pattern(text: Option<&Phi<String>>) -> Option<String> {
    text.map(|text| format!("%{}", lis_core::like_prefix(text.expose())))
}

/// The latest revision of each report.
const LATEST: &str = "FROM rpt_v_revisions v WHERE v.revision_no = \
     (SELECT max(o.revision_no) FROM rpt_v_revisions o WHERE o.report_id = v.report_id)";

/// The find text (`?1` pattern, `?2` patient IDs, `?3` client IDs as JSON arrays): the report
/// number, or the report's accession by number, patient or client, or by an ordered test.
const FOUND: &str = "(?1 IS NULL OR v.report_number LIKE ?1 ESCAPE '\\' \
     OR EXISTS (SELECT 1 FROM spc_specimens s \
                JOIN spc_collections c ON c.id = s.collection_id \
                JOIN spc_accessions a ON a.id = c.accession_id \
                WHERE s.id = v.specimen_id \
                AND (a.accession_number LIKE ?1 ESCAPE '\\' \
                     OR a.subject_id IN (SELECT value FROM json_each(?2)) \
                     OR EXISTS (SELECT 1 FROM ord_orders o WHERE o.id = a.order_id \
                                AND o.client_id IN (SELECT value FROM json_each(?3))) \
                     OR EXISTS (SELECT 1 FROM ord_order_items i \
                                JOIN cat_orderable_versions ov ON ov.id = i.orderable_version_id \
                                JOIN cat_orderables co ON co.id = ov.orderable_id \
                                WHERE i.order_id = a.order_id \
                                AND (co.name LIKE ?1 ESCAPE '\\' OR co.code LIKE ?1 ESCAPE '\\')))))";

/// A current report with an obligation that is not closed and has no hand-off that still
/// counts: one to a destination since retired, reported wrong or unverified is not delivered,
/// as on the report page ("Handed off X of Y").
fn not_delivered() -> String {
    let unusable = destination_unusable("d", "dv");
    format!(
        "(v.availability = 'current' AND EXISTS ( \
         SELECT 1 FROM rpt_delivery_obligations o \
         JOIN rpt_destinations d ON d.id = o.destination_id \
         LEFT JOIN rpt_destination_verifications dv ON dv.destination_id = d.id \
         WHERE o.revision_id = v.revision_id \
         AND NOT EXISTS (SELECT 1 FROM rpt_obligation_closures c WHERE c.obligation_id = o.id) \
         AND ({unusable} OR NOT EXISTS (SELECT 1 FROM rpt_delivery_attempts a \
                         WHERE a.obligation_id = o.id AND a.evidence = 'handed_off'))))"
    )
}

/// Reports with a released revision, latest release first, each with its patient, client,
/// ordered tests, impact and delivery. PHI: the engine audits the read.
pub fn list_reports(
    conn: &Connection,
    input: &ListReportsInput,
) -> Result<Vec<ReportSummary>, ReportingError> {
    if input.before_report_id.is_some() && input.before_released_at.is_none() {
        return Err(crate::error::invalid(
            "beforeReportId",
            "missing_cursor_time",
            "A report cursor needs its release timestamp.",
        ));
    }
    let text = find_text(input.search.as_ref())?;
    let matches = matches_of(conn, text.as_ref())?;
    let latest = listed_revision_ids(conn, input, &matches)?
        .into_iter()
        .map(|id| {
            reports::revision(conn, id)?.ok_or(ReportingError::Inconsistent("listed revision"))
        })
        .collect::<Result<Vec<_>, ReportingError>>()?;
    let limit = usize::try_from(input.limit).unwrap_or(usize::MAX);
    let has_more = latest.len() > limit;
    let mut names = Names::default();
    let mut summaries = latest
        .into_iter()
        .take(limit)
        .map(|revision| summary(conn, &mut names, revision))
        .collect::<Result<Vec<_>, _>>()?;
    for summary in &mut summaries {
        summary.has_more = Some(has_more);
    }
    Ok(summaries)
}

/// How many reports each Show choice holds under the find text. PHI: the engine audits the read.
pub fn count_reports(
    conn: &Connection,
    input: &CountReportsInput,
) -> Result<ReportCounts, ReportingError> {
    let text = find_text(input.search.as_ref())?;
    let matches = matches_of(conn, text.as_ref())?;
    let not_delivered = not_delivered();
    let sql = format!(
        "SELECT count(*), coalesce(sum(v.availability = 'current'), 0), \
         coalesce(sum({not_delivered}), 0), \
         coalesce(sum(v.availability = 'current' AND v.completeness = 'partial'), 0), \
         coalesce(sum(v.availability = 'withdrawn'), 0) {LATEST} AND {FOUND}"
    );
    Ok(conn.prepare_cached(&sql)?.query_row(
        params![
            contains_pattern(text.as_ref()),
            id_array(&matches.subject_ids),
            id_array(&matches.client_ids),
        ],
        |row| {
            Ok(ReportCounts {
                all: row.get(0)?,
                current: row.get(1)?,
                undelivered: row.get(2)?,
                partial: row.get(3)?,
                withdrawn: row.get(4)?,
            })
        },
    )?)
}

/// The order facts of the reports listed, read once per order.
#[derive(Default)]
struct Names {
    orders: BTreeMap<OrderId, (String, Vec<OrderedTestRef>)>,
}

impl Names {
    /// The ordering client's name and the tests ordered, in request order.
    fn order(
        &mut self,
        conn: &Connection,
        order_id: OrderId,
    ) -> Result<&(String, Vec<OrderedTestRef>), ReportingError> {
        match self.orders.entry(order_id) {
            Entry::Occupied(entry) => Ok(entry.into_mut()),
            Entry::Vacant(entry) => {
                let order = lis_orders::get_order(conn, order_id)?;
                let tests = order
                    .items
                    .iter()
                    .map(|item| OrderedTestRef {
                        code: item.orderable_code.clone(),
                        name: item.orderable_name.clone(),
                        kind: item.kind,
                    })
                    .collect();
                let client = lis_identity::get_client(conn, order.client_id)?.name;
                Ok(entry.insert((client, tests)))
            }
        }
    }
}

fn summary(
    conn: &Connection,
    names: &mut Names,
    revision: RevisionRow,
) -> Result<ReportSummary, ReportingError> {
    let report = reports::report(conn, revision.report_id)?
        .ok_or(ReportingError::Inconsistent("revision report"))?;
    let accession = lis_specimens::specimen_accession(conn, report.specimen_id)?;
    let accession = lis_specimens::get_accession(conn, accession)?;
    let (client_name, ordered_tests) = names.order(conn, accession.order_id)?.clone();
    let impact_open = revision.availability == RevisionAvailability::Current
        && current_impact(conn, &revision)?.is_some_and(|impact| !impact.open.is_empty());
    Ok(ReportSummary {
        report_id: report.id,
        report_number: report.report_number,
        specimen_id: report.specimen_id,
        accession_number: accession.accession_number,
        latest_revision_no: revision.revision_no,
        latest_revision_id: revision.id,
        relationship: revision.relationship,
        availability: revision.availability,
        completeness: revision.completeness,
        released_at: revision.released_at,
        subject: lis_identity::subject_summary(conn, accession.subject_id)?,
        client_name,
        ordered_tests,
        impact_open,
        delivery: delivery_of(conn, report.id)?,
        has_more: Some(false),
    })
}

/// Obligations not closed, how many were handed off, and the first blocked one's reason, as
/// the report page's delivery count takes them.
fn delivery_of(conn: &Connection, report_id: ReportId) -> Result<ReportDelivery, ReportingError> {
    let mut delivery = ReportDelivery::default();
    for obligation in obligation_views(conn, report_id)? {
        let code = obligation.status.code;
        if code == ObligationStatus::Closed {
            continue;
        }
        delivery.owed += 1;
        if code == ObligationStatus::HandedOff {
            delivery.handed_off += 1;
        } else if code == ObligationStatus::Blocked && delivery.blocked.is_none() {
            delivery.blocked = Some(obligation.status.short_label);
        }
    }
    Ok(delivery)
}

fn listed_revision_ids(
    conn: &Connection,
    input: &ListReportsInput,
    matches: &Matches,
) -> Result<Vec<ReportRevisionId>, ReportingError> {
    let text = find_text(input.search.as_ref())?;
    let query_limit = input.limit.saturating_add(1);
    let not_delivered = not_delivered();
    let sql = format!(
        "SELECT v.revision_id {LATEST} AND {FOUND} \
         AND (?4 = 'all' OR (?4 = 'current' AND v.availability = 'current') \
              OR (?4 = 'not_delivered' AND {not_delivered}) \
              OR (?4 = 'withdrawn' AND v.availability = 'withdrawn') \
              OR (?4 = 'partial' AND v.availability = 'current' AND v.completeness = 'partial')) \
         AND (?5 IS NULL OR v.released_at < ?5 OR (v.released_at = ?5 AND ?7 IS NOT NULL AND v.report_id > ?7)) \
         ORDER BY v.released_at DESC, v.report_id LIMIT ?6"
    );
    let ids = conn
        .prepare_cached(&sql)?
        .query_map(
            params![
                contains_pattern(text.as_ref()),
                id_array(&matches.subject_ids),
                id_array(&matches.client_ids),
                input.filter,
                input.before_released_at,
                query_limit,
                input.before_report_id
            ],
            |row| row.get(0),
        )?
        .collect::<rusqlite::Result<Vec<ReportRevisionId>>>()?;
    Ok(ids)
}

#[cfg(test)]
mod paging_tests {
    use super::*;

    /// The listed view and the specimen tables the search reads, reduced to
    /// the columns the list query uses.
    fn list_tables() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(
            "CREATE TABLE rpt_v_revisions(revision_id TEXT, report_id TEXT, specimen_id TEXT, \
             report_number TEXT, revision_no INTEGER, availability TEXT, completeness TEXT, released_at TEXT); \
             CREATE TABLE spc_specimens(id TEXT, collection_id TEXT); \
             CREATE TABLE spc_collections(id TEXT, accession_id TEXT); \
             CREATE TABLE spc_accessions(id TEXT, accession_number TEXT, order_id TEXT, subject_id TEXT); \
             CREATE TABLE ord_orders(id TEXT, client_id TEXT); \
             CREATE TABLE ord_order_items(order_id TEXT, orderable_version_id TEXT); \
             CREATE TABLE cat_orderable_versions(id TEXT, orderable_id TEXT); \
             CREATE TABLE cat_orderables(id TEXT, code TEXT, name TEXT); \
             CREATE TABLE rpt_delivery_obligations(id TEXT, revision_id TEXT, destination_id TEXT); \
             CREATE TABLE rpt_destinations(id TEXT, retired_at TEXT); \
             CREATE TABLE rpt_destination_verifications(destination_id TEXT); \
             CREATE TABLE rpt_obligation_closures(obligation_id TEXT); \
             CREATE TABLE rpt_delivery_attempts(obligation_id TEXT, evidence TEXT, failure_code TEXT);",
        )
        .unwrap();
        conn
    }

    fn searched(conn: &Connection, text: &str) -> usize {
        let input = ListReportsInput {
            filter: ReportListFilter::All,
            search: Some(Phi::new(text.to_owned())),
            limit: 10,
            before_released_at: None,
            before_report_id: None,
        };
        listed_revision_ids(conn, &input, &Matches::default())
            .unwrap()
            .len()
    }

    #[test]
    fn find_matches_any_part_of_the_report_or_accession_number() {
        // The listed ID is read back as a typed revision ID, so it is a real UUID.
        let conn = list_tables();
        conn.execute_batch(
            "INSERT INTO spc_accessions VALUES ('acc','A26000015','ord','sub'); \
             INSERT INTO ord_orders VALUES ('ord','cli'); \
             INSERT INTO ord_order_items VALUES ('ord','ver'); \
             INSERT INTO cat_orderable_versions VALUES ('ver','tst'); \
             INSERT INTO cat_orderables VALUES ('tst','SYN-UR','Synthetic urine panel'); \
             INSERT INTO spc_collections VALUES ('col','acc'); \
             INSERT INTO spc_specimens VALUES ('spe','col'); \
             INSERT INTO rpt_v_revisions VALUES \
             ('01a1efa2-0000-7000-8000-000000000001','rep','spe','A26000015-DEMO-UR',1,'current','final','2026-10-14T12:00:00.000000000Z');",
        )
        .unwrap();
        for text in ["A26000015", "demo-ur", "  0015-D ", "", "6000"] {
            assert_eq!(searched(&conn, text), 1, "{text:?} finds the report");
        }
        conn.execute("UPDATE rpt_v_revisions SET report_number = 'R-1'", [])
            .unwrap();
        assert_eq!(
            searched(&conn, "a2600"),
            1,
            "the accession number alone matches"
        );
        for text in ["A26000016", "R_1", "R%", "\\"] {
            assert_eq!(searched(&conn, text), 0, "{text:?} is literal text");
        }
    }
    #[test]
    fn find_matches_ordered_tests_and_counts_split_current_from_not_delivered() {
        let conn = list_tables();
        conn.execute_batch(
            "INSERT INTO spc_accessions VALUES ('acc','A26000015','ord','sub'); \
             INSERT INTO spc_collections VALUES ('col','acc'); \
             INSERT INTO spc_specimens VALUES ('spe','col'); \
             INSERT INTO ord_order_items VALUES ('ord','ver'); \
             INSERT INTO cat_orderable_versions VALUES ('ver','tst'); \
             INSERT INTO cat_orderables VALUES ('tst','SYN-UR','Synthetic urine panel'); \
             INSERT INTO rpt_delivery_obligations VALUES ('obl','01a1efa2-0000-7000-8000-000000000001','dst'); \
             INSERT INTO rpt_destinations VALUES ('dst',NULL); \
             INSERT INTO rpt_destination_verifications VALUES ('dst'); \
             INSERT INTO rpt_v_revisions VALUES \
             ('01a1efa2-0000-7000-8000-000000000001','rep','spe','A26000015-SYN-UR',1,'current','final','2026-10-14T12:00:00.000000000Z');",
        )
        .unwrap();
        for text in ["urine pan", "syn-ur", "PANEL"] {
            assert_eq!(searched(&conn, text), 1, "{text:?} finds the ordered test");
        }
        assert_eq!(searched(&conn, "opiates"), 0);
        let counted = |conn: &Connection| {
            let counts = count_reports(conn, &CountReportsInput { search: None }).unwrap();
            (
                counts.all,
                counts.current,
                counts.undelivered,
                counts.partial,
                counts.withdrawn,
            )
        };
        assert_eq!(counted(&conn), (1, 1, 1, 0, 0));
        conn.execute(
            "INSERT INTO rpt_delivery_attempts VALUES ('obl','handed_off',NULL)",
            [],
        )
        .unwrap();
        assert_eq!(counted(&conn), (1, 1, 0, 0, 0));
        // The destination is then reported wrong by an attempt: the hand-off
        // no longer counts (#5130), in the count and in the "Not yet delivered" list alike.
        conn.execute(
            "INSERT INTO rpt_delivery_attempts VALUES ('obl','failed','wrong_destination')",
            [],
        )
        .unwrap();
        assert_eq!(counted(&conn), (1, 1, 1, 0, 0));
        let input = ListReportsInput {
            filter: ReportListFilter::NotDelivered,
            search: None,
            limit: 10,
            before_released_at: None,
            before_report_id: None,
        };
        let listed = listed_revision_ids(&conn, &input, &Matches::default()).unwrap();
        assert_eq!(listed.len(), 1);
    }

    #[test]
    fn equal_release_times_continue_after_retained_cursor_even_if_prior_row_disappears() {
        let conn = list_tables();
        let at: UtcTimestamp = "2026-10-14T12:00:00.000000000Z".parse().unwrap();
        let mut ids = Vec::new();
        for _ in 0..205 {
            let id = ReportId::generate();
            ids.push(id);
            conn.execute(
                "INSERT INTO rpt_v_revisions VALUES (?1,?2,NULL,?3,1,'current','final',?4)",
                params![ReportRevisionId::generate(), id, id.to_string(), at],
            )
            .unwrap();
        }
        ids.sort_unstable();
        let mut input = ListReportsInput {
            filter: ReportListFilter::All,
            search: None,
            limit: 200,
            before_released_at: None,
            before_report_id: None,
        };
        assert_eq!(
            listed_revision_ids(&conn, &input, &Matches::default())
                .unwrap()
                .len(),
            201
        );
        input.before_released_at = Some(at);
        input.before_report_id = Some(ids[199]);
        conn.execute("DELETE FROM rpt_v_revisions WHERE report_id=?1", [ids[199]])
            .unwrap();
        let tail = listed_revision_ids(&conn, &input, &Matches::default()).unwrap();
        assert_eq!(tail.len(), 5);
        let reports: Vec<ReportId> = tail
            .iter()
            .map(|id| {
                conn.query_row(
                    "SELECT report_id FROM rpt_v_revisions WHERE revision_id=?1",
                    [id],
                    |row| row.get(0),
                )
                .unwrap()
            })
            .collect();
        assert_eq!(reports, &ids[200..]);
        input.before_report_id = None;
        assert!(
            listed_revision_ids(&conn, &input, &Matches::default())
                .unwrap()
                .is_empty(),
            "Legacy timestamp-only cursor keeps its historical strict-time semantics"
        );
    }
}
