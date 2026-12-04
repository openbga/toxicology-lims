---
date: 2026-12-04
type: changed
impact: medium
title: The patient portal email is removed with its own action, after a confirmation
area: Front desk
link: /patients
---
On the patient's page, **Patient portal** now has **Change email** and **Remove email**. Change email only changes the address: an empty field is refused with "Enter an email, or use Remove email." Remove email asks first ("Remove the portal email of …? New results will not be sent to the patient portal. Results already sent stay in the portal.") before the email, which is the patient's consent, is removed. **Recorded** shows the date, time and who recorded the email, and **View in audit trail** (with the audit authority) opens the email changes of the patient.

## Technical notes

`get_subject` names the user who recorded the current portal email (`recordedBy`, `recordedByDisplay` on `SubjectEmailView`). No new command and no migration.
