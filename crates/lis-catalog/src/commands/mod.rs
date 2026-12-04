//! Use cases that change state. Each checks its capability first, validates,
//! rechecks state inside the transaction, writes and audits.

// jscpd:ignore-start (the module list mirrors `repo/mod.rs`: one module per aggregate)
pub(crate) mod analytes;
pub(crate) mod lifecycle;
pub(crate) mod methods;
pub(crate) mod orderables;
pub(crate) mod reference;
pub(crate) mod review;
pub(crate) mod specimen_types;
pub(crate) mod standard;
pub(crate) mod validity;
// jscpd:ignore-end
