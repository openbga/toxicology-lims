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
  const sections = [...new Set(fields.map((field) => field.section))];
  const sectioned = sections.some((title) => title !== undefined);
  const group = (title: string, content: ReactNode) => (
    <section key={title} className={styles.group}>
      <h3 className={styles.title}>{title}</h3>
      {content}
    </section>
  );
  const values = sectioned ? (
    sections.map((title) =>
      group(
        title ?? "",
        <Facts items={items(fields.filter((field) => field.section === title))} />,
      ),
    )
  ) : (
    <Facts items={items(fields)} />
  );
  const arranged = (rest: ReactNode = null) =>
    sectioned ? <div className={styles.groups}>{[values, rest]}</div> : [values, rest];
  if (view.version === null) {
    return (
      <>
        <Alert tone="info" title="Defaults apply">
          The laboratory has not set these values yet. They are laboratory decisions; until they are
          made, the app uses the defaults shown.
        </Alert>
        {arranged()}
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
  return arranged(sectioned ? group("Version in force", version) : version);
}
