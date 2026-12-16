import { useNavigate } from "react-router";
import { Button } from "@/components/Button";
import { Page, PageHeader } from "@/components/Page";
import { useHasCapability } from "@/lib/commands";
import { useOpenRecord } from "@/lib/openRecord";
import { PatientDirectory } from "./PatientDirectory";

/**
 * Audited patient directory; identifying search criteria remain in memory. A row opens the
 * patient in a side panel (`?open=`), and the patient's page is one action away.
 */
export function PatientsPage() {
  const navigate = useNavigate();
  const canEnterOrders = useHasCapability("enter_orders");
  const record = useOpenRecord();
  return (
    <Page layout="collection">
      <PageHeader
        title="Patients"
        actions={
          canEnterOrders && (
            <Button variant="primary" onPress={() => navigate("/patients/register")}>
              Register patient
            </Button>
          )
        }
      />
      <PatientDirectory record={record} />
    </Page>
  );
}
