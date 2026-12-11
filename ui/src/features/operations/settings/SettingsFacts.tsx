import type { ReactNode } from "react";
import { Alert } from "@/components/Alert";
import { Facts } from "@/components/Facts";
import { Timestamp } from "@/components/Timestamp";
import { Person } from "../Person";
import styles from "./SettingsFacts.module.css";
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
  const groups = [...new Set(fields.map((field) => field.section))].map((title) => ({
    title,
    items: items(fields.filter((field) => field.section === title)),
  }));
  const group = (title: string, content: ReactNode) => (
    <section key={title} className={styles.group}>
      <h3 className={styles.title}>{title}</h3>
      {content}
    </section>
  );
  const values = sectioned ? null : <Facts items={items(fields)} />;
  const sectionedValues = groups.map(({ title, items: rows }) =>
    group(title ?? "", <Facts items={rows} />),
  );
  if (view.version === null) {
    return (
      <>
        <Alert tone="info" title="Defaults apply">
          The laboratory has not set these values yet. They are laboratory decisions; until they are
          made, the app uses the defaults shown.
        </Alert>
        {sectioned ? <div className={styles.groups}>{sectionedValues}</div> : values}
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
          : [
              {
                label: "Reason",
                value: <span className={styles.reason}>{view.reason ?? "Not recorded"}</span>,
              },
            ]),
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
  if (!sectioned) {
    return (
      <>
        {values}
        {version}
      </>
    );
  }
  return (
    <div className={styles.groups}>{[...sectionedValues, group("Version in force", version)]}</div>
  );
}
