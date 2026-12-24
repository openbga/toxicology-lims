//! Reporting reads. They take a connection (a read connection, or the
//! caller's transaction) and perform no authorization: the engine checks
//! the capability, and audits the read where the result holds PHI.

pub(crate) mod audit_records;
pub(crate) mod billing;
pub(crate) mod candidate;
pub(crate) mod client_activity;
pub(crate) mod delivery;
pub(crate) mod destinations;
pub(crate) mod incidents;
pub(crate) mod layouts;
pub(crate) mod outbound;
pub(crate) mod overview;
pub(crate) mod practitioner_activity;
pub(crate) mod queues;
pub(crate) mod report;
mod report_filters;
pub(crate) mod report_list;
pub(crate) mod reported_specimens;
pub(crate) mod turnaround;
pub(crate) mod workspace;

pub(crate) mod obligation;
