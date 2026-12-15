import { describe, expect, it } from "vitest";
import type { PractitionerView } from "@/generated/PractitionerView";
import { practitionerOptions } from "./references";

const practitioner = (
  id: string,
  familyName: string,
  ordersFor: PractitionerView["ordersFor"],
): PractitionerView => ({
  active: true,
  revision: 1,
  id,
  npi: "1234567893",
  familyName,
  givenNames: null,
  phone: null,
  ordersFor,
  linkedSince: [],
});

const ALPHA = practitioner("a", "Alpha", []);
const NORTH = practitioner("b", "Beta", [{ clientId: "c1", clientLocationId: "l1" }]);
const WHOLE = practitioner("c", "Gamma", [{ clientId: "c1", clientLocationId: null }]);
const OTHER = practitioner("d", "Delta", [{ clientId: "c2", clientLocationId: null }]);
const ALL = [ALPHA, NORTH, WHOLE, OTHER];

const ids = (options: { id: string }[]) => options.map((option) => option.id);

describe("practitionerOptions (REQ-ORD-001)", () => {
  it("keeps the list as it is before a client is chosen", () => {
    expect(ids(practitionerOptions(ALL, null, null))).toEqual(["a", "b", "c", "d"]);
  });

  it("offers first those who order for the chosen client, and keeps everyone choosable", () => {
    const options = practitionerOptions(ALL, "c1", null);
    expect(ids(options)).toEqual(["b", "c", "a", "d"]);
    expect(options[0]?.description).toBe("NPI 1234567893 · Orders for this client");
    expect(options[2]?.description).toBe("NPI 1234567893");
  });

  it("offers first those linked to the chosen location or to its whole client", () => {
    expect(ids(practitionerOptions(ALL, "c1", "l1"))).toEqual(["b", "c", "a", "d"]);
    expect(ids(practitionerOptions(ALL, "c1", "l2"))).toEqual(["c", "a", "b", "d"]);
    expect(practitionerOptions(ALL, "c1", "l2")[0]?.description).toContain("this location");
  });
});
