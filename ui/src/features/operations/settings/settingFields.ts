import type { OperationsSettings } from "@/generated/OperationsSettings";
import type { OperationsSettingsView } from "@/generated/OperationsSettingsView";
import type { SecurityPolicy } from "@/generated/SecurityPolicy";

/**
 * A versioned settings record around its values: `OperationsSettingsView` and
 * `SecurityPolicyView` share this shape. `version` is `null` while the defaults apply.
 */
export type SettingsView<Values> = Omit<
  OperationsSettingsView,
  "values" | "defaults" | "reason"
> & {
  values: Values;
  defaults: Values;
  /** Why the version in force was set; a record without one (the security policy) omits it. */
  reason?: string | null;
};

/** Names the author of a version the app recorded itself, during first-run setup. */
export const SYSTEM_AUTHOR = "System (first-run setup)";

/**
 * One whole-number setting: its label, its unit in words and, where the design brief documents
 * one (§2.2, §8), the range the engine accepts. The engine checks the range; the screen only
 * shows it.
 */
export interface SettingField<Key extends string> {
  key: Key;
  label: string;
  unit: string;
  range?: string;
  /** The titled group the field sits in, in a long settings form. */
  section?: string;
}

/** Operations settings (design brief §2.2, §3.4, §6.1); laboratory questions L2 to L6. */
export const OPERATIONS_FIELDS: readonly SettingField<keyof OperationsSettings>[] = [
  {
    key: "backupIntervalMinutes",
    label: "Backup interval",
    unit: "minutes",
    range: "5 to 1440",
    section: "Backups",
  },
  {
    key: "keepRecent",
    label: "Recent backup sets kept",
    unit: "sets",
    range: "2 to 96",
    section: "Backups",
  },
  {
    key: "keepDaily",
    label: "Daily backup sets kept",
    unit: "days",
    range: "0 to 90",
    section: "Backups",
  },
  {
    key: "keepWeekly",
    label: "Weekly backup sets kept",
    unit: "weeks",
    range: "0 to 104",
    section: "Backups",
  },
  {
    key: "backupWarnMinutes",
    label: "Backup age warning",
    unit: "minutes",
    range: "10 to 1440, above the backup interval",
    section: "Backup and recovery warnings",
  },
  {
    key: "backupAlertMinutes",
    label: "Backup age alert",
    unit: "minutes",
    range: "30 to 10080, above the warning age",
    section: "Backup and recovery warnings",
  },
  {
    key: "offhostWarnHours",
    label: "Off-host copy age warning",
    unit: "hours",
    range: "1 to 168",
    section: "Backup and recovery warnings",
  },
  {
    key: "offlineWarnDays",
    label: "Offline copy age warning",
    unit: "days",
    range: "1 to 90",
    section: "Backup and recovery warnings",
  },
  {
    key: "restoreTestWarnDays",
    label: "Restore test age warning",
    unit: "days",
    range: "7 to 365",
    section: "Backup and recovery warnings",
  },
  {
    key: "kitConfirmWarnDays",
    label: "Recovery kit confirmation warning",
    unit: "days",
    range: "7 to 365",
    section: "Backup and recovery warnings",
  },
  {
    key: "anchorWarnMinutes",
    label: "Audit anchor lag warning",
    unit: "minutes",
    range: "10 to 1440",
    section: "Audit anchoring",
  },
  {
    key: "anchorIncidentHours",
    label: "Audit anchor lag incident",
    unit: "hours",
    range: "1 to 168, above the warning lag",
    section: "Audit anchoring",
  },
  {
    key: "diskFreeWarnGib",
    label: "Free disk space warning",
    unit: "GiB",
    range: "1 to 1024",
    section: "This computer",
  },
  {
    key: "osSupportWarnDays",
    label: "Warning before operating system support ends",
    unit: "days",
    range: "7 to 365",
    section: "This computer",
  },
  {
    key: "clockJumpSeconds",
    label: "Clock jump recorded as a gap above",
    unit: "seconds",
    range: "10 to 3600",
    section: "This computer",
  },
  {
    key: "lotExpiryWarnDays",
    label: "Warning before a lot expires",
    unit: "days",
    range: "1 to 365",
    section: "Lots",
  },
];

/** What each titled group of operations settings is for, shown beside its fields in the dialog. */
export const SECTION_NOTES: Readonly<Record<string, string>> = {
  Backups: "How often the app saves a copy of the laboratory data and how many copies it keeps.",
  "Backup and recovery warnings":
    "How old a backup, an off-host or offline copy, a restore test or a recovery kit confirmation may get before the app warns.",
  "Audit anchoring":
    "How late the audit trail anchor may be before the app warns and then flags an incident.",
  "This computer":
    "Limits for the laboratory computer: free disk space, operating system support and clock changes.",
  Lots: "How long before a lot expires the app starts to warn.",
};

/** The largest number the engine reads as a whole-number setting (an unsigned 32-bit integer). */
const MAX_SETTING = 4_294_967_295;

/**
 * A typed setting as the number to send. A larger number would not be read at all, so it is sent
 * as the largest readable one: the engine rejects it with the field's own range message.
 */
export const settingNumber = (text: string): number => Math.min(Number(text.trim()), MAX_SETTING);

export type NumericSecurityPolicy = Pick<
  SecurityPolicy,
  "idleTimeoutMinutes" | "lockoutFailures" | "lockoutMinutes"
>;

/** The numeric security policy (design brief §8); laboratory question L11. */
export const SECURITY_FIELDS: readonly SettingField<keyof NumericSecurityPolicy>[] = [
  { key: "idleTimeoutMinutes", label: "Idle timeout", unit: "minutes", range: "2 to 60" },
  {
    key: "lockoutFailures",
    label: "Failed sign-ins before lockout",
    unit: "attempts",
    range: "3 to 10",
  },
  { key: "lockoutMinutes", label: "Lockout duration", unit: "minutes", range: "5 to 60" },
];
