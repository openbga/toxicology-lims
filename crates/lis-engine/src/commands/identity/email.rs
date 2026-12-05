//! The patient's portal email: a filled email is the patient's consent to delivery to the
//! LIMSiq Patient Portal; removing it stops further delivery.

use lis_core::CommandError;
use lis_identity::{IdentityError, SetSubjectEmail, SubjectEmailSet, SubjectView};

use super::ENTER_ORDERS;
use crate::Engine;
use crate::commands::people::name_recorders;
use crate::registry::{CommandSpec, spec};

pub(crate) const SET_SUBJECT_EMAIL: CommandSpec =
    spec("set_subject_email", "identity.set_email", ENTER_ORDERS);

impl Engine {
    /// `set_subject_email`.
    pub async fn set_subject_email(
        &self,
        input: SetSubjectEmail,
    ) -> Result<SubjectEmailSet, CommandError> {
        self.run(&SET_SUBJECT_EMAIL, |call| async move {
            self.write(&call, move |ctx| {
                lis_identity::set_subject_email(ctx, input)
            })
            .await
        })
        .await
    }
}

/// Names the user who recorded the subject's current portal email, if there is one.
pub(super) fn name_email_recorder(
    conn: &rusqlite::Connection,
    subject: &mut SubjectView,
) -> Result<(), IdentityError> {
    let Some(email) = subject.email.as_mut() else {
        return Ok(());
    };
    name_recorders(
        conn,
        std::slice::from_mut(email),
        |email| email.recorded_by.as_deref(),
        |email, name| email.recorded_by_display = name,
    )?;
    Ok(())
}
