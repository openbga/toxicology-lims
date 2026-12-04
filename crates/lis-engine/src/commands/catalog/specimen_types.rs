//! Specimen type corrections, retirement and their history (REQ-ANA-002).

use lis_catalog::{
    CatalogError, SpecimenTypeHistoryEntry, SpecimenTypeInput, SpecimenTypeUsage, SpecimenTypeView,
    UpdateSpecimenType,
};
use lis_core::CommandError;

use super::{MANAGE, READ};
use crate::commands::people::name_recorders;
use crate::engine::Engine;
use crate::registry::{CommandSpec, spec};

pub(crate) const UPDATE_SPECIMEN_TYPE: CommandSpec = spec(
    "update_specimen_type",
    "catalog.update_specimen_type",
    MANAGE,
);
pub(crate) const SPECIMEN_TYPE_HISTORY: CommandSpec = spec(
    "specimen_type_history",
    "catalog.specimen_type_history",
    READ,
);
pub(crate) const SPECIMEN_TYPE_USAGE: CommandSpec =
    spec("specimen_type_usage", "catalog.specimen_type_usage", READ);

impl Engine {
    /// `update_specimen_type`.
    pub async fn update_specimen_type(
        &self,
        input: UpdateSpecimenType,
    ) -> Result<SpecimenTypeView, CommandError> {
        self.run(&UPDATE_SPECIMEN_TYPE, |call| async move {
            self.write(&call, move |ctx| {
                lis_catalog::update_specimen_type(ctx, input)
            })
            .await
        })
        .await
    }

    /// `specimen_type_history`, with who recorded each revision named on every read.
    pub async fn specimen_type_history(
        &self,
        input: SpecimenTypeInput,
    ) -> Result<Vec<SpecimenTypeHistoryEntry>, CommandError> {
        self.run(&SPECIMEN_TYPE_HISTORY, |call| async move {
            self.read(&call, move |conn| named_history(conn, input))
                .await
        })
        .await
    }

    /// `specimen_type_usage`.
    pub async fn specimen_type_usage(
        &self,
        input: SpecimenTypeInput,
    ) -> Result<SpecimenTypeUsage, CommandError> {
        self.run(&SPECIMEN_TYPE_USAGE, |call| async move {
            self.read(&call, move |conn| {
                lis_catalog::specimen_type_usage(conn, input)
            })
            .await
        })
        .await
    }
}

fn named_history(
    conn: &rusqlite::Connection,
    input: SpecimenTypeInput,
) -> Result<Vec<SpecimenTypeHistoryEntry>, CatalogError> {
    let mut rows = lis_catalog::specimen_type_history(conn, input)?;
    name_recorders(
        conn,
        &mut rows,
        |row| row.recorded_by.as_deref(),
        |row, name| row.recorded_by_display = name,
    )?;
    Ok(rows)
}
