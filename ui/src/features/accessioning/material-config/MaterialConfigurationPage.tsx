import { Link, useSearchParams } from "react-router";
import { useHasCapability } from "@/lib/commands";
import { LocationDirectory } from "./LocationDirectory";
import { PrinterDirectory } from "./PrinterDirectory";
import { EXCURSIONS_PATH } from "./setupParts";

/**
 * Printers and storage (Laboratory setup): the label printers and the named storage
 * locations, one list per tab with its own Find. A row opens its side panel for everyone who
 * can open the page; configuring it needs `manage_configuration`. "Storage excursions" is
 * offered to receiving and quality staff.
 */
export function MaterialConfigurationPage() {
  const [params] = useSearchParams();
  const accession = useHasCapability("accession");
  const quality = useHasCapability("manage_quality");
  const links = (accession || quality) && <Link to={EXCURSIONS_PATH}>Storage excursions</Link>;
  return params.get("tab") === "locations" ? (
    <LocationDirectory links={links} />
  ) : (
    <PrinterDirectory links={links} />
  );
}
