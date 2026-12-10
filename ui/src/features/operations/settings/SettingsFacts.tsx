import { Alert } from "@/components/Alert";
import { Facts } from "@/components/Facts";
import { FieldSection } from "@/components/Form";
import { Timestamp } from "@/components/Timestamp";
import { Person } from "../Person";
import { type SettingField, type SettingsView, SYSTEM_AUTHOR } from "./settingFields";

interface SettingsFactsProps<Values extends Record<keyof Values, number>> {
  fields: readonly SettingField<keyof Values & string>[];
  view: SettingsView<Values>;
}

/**
 * Every value with its unit, marked "(default)" where it is the default, and who set the current
 * version and why. These are laboratory decisions: until the laboratory sets them, the defaults
 * apply. Fields with sections are grouped under the dialog's titles, the version apart.
 */
export function SettingsFacts<Values extends Record<keyof Values, number>>({
  fields,
  view,
}: SettingsFactsProps<Values>) {
  const items = (group: readonly SettingField<keyof Values & string>[]) =>
    group.map(({ key, label, unit }) => {
      const value = view.values[key];
      const marker = value === view.defaults[key] ? " (default)" : "";
      return { label, value: `${value} ${unit}${marker}` };
    });
  const sectioned = fields.some((field) => field.section !== undefined);
  const values = sectioned ? (
    [...new Set(fields.map((field) => field.section))].map((title) => (
      <FieldSection key={title} title={title ?? ""}>
        <Facts items={items(fields.filter((field) => field.section === title))} />
      </FieldSection>
    ))
  ) : (
    <Facts items={items(fields)} />
  );
  if (view.version === null) {
    return (
      <>
        <Alert tone="info" title="Defaults apply">
          The laboratory has not set these values yet. They are laboratory decisions; until they are
          made, the app uses the defaults shown.
        </Alert>
        {values}
      </>
    );
  }
  const setAt = view.setAt ? <Timestamp value={view.setAt} /> : "Unknown";
  const version = (
    <Facts
      items={[
        { label: "Version", value: String(view.version) },
        ...(view.reason === undefined
          ? []
          : [{ label: "Reason", value: view.reason ?? "Not recorded" }]),
        {
          label: "Set",
          value: (
            <>
              {setAt} by{" "}
              {view.setBy ? (
                <Person id={view.setBy} display={view.setByDisplay} system={SYSTEM_AUTHOR} />
              ) : (
                "Unknown"
              )}
            </>
          ),
        },
      ]}
    />
  );
  return (
    <>
      {values}
      {sectioned ? <FieldSection title="Version in force">{version}</FieldSection> : version}
    </>
  );
}
