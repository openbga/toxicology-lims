/**
 * "Development build" for the vendor's long "Not published" texts, which say the same on every
 * row; a published risk class shows as published. The panel keeps the full text.
 */
export function riskLabel(riskClassText: string): string {
  const unpublished = /^not published/i.test(riskClassText);
  return unpublished && /development/i.test(riskClassText) ? "Development build" : riskClassText;
}

const PACKAGE_NAME = /^(.+?)_[^_]+_((?:windows|linux|macos)-[a-z0-9]+)/i;

/**
 * "toxicology-lims · windows-x64" from a package named
 * `toxicology-lims_<version>_windows-x64-setup.exe`; a name in another form shows as it is.
 */
export function packageLabel(fileName: string): string {
  const match = PACKAGE_NAME.exec(fileName);
  return match ? `${match[1]} · ${match[2]}` : fileName;
}

/** A size in bytes as `182 MB`; not recorded for approvals made before it was kept. */
export function sizeText(bytes: number | undefined): string {
  if (bytes === undefined) return "Size not recorded";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${unit === 0 || value >= 100 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

/** The first and last four characters of a SHA-256: `4f1c…9a07`. */
export const shortDigest = (sha256: string) => `${sha256.slice(0, 4)}…${sha256.slice(-4)}`;
