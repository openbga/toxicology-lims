import { describe, expect, it } from "vitest";
import { toneIcons } from "@/components/tones";
import { orderStatus } from "@/features/accessioning/orders/labels";
import { acceptanceStatus } from "@/features/accessioning/specimens/labels";
import { qcOutcomeStatus } from "@/features/analytics/labels";
import { quarantineStatus, reviewStatus } from "@/features/analytics/resultLabels";
import { derivationState, itemStatus } from "@/features/billing/labels";
import { destinationStatus } from "@/features/configuration/destinations/labels";
import { versionStatus } from "@/features/configuration/labels";
import { healthState } from "@/features/operations/labels";
import { enabledState, LISTENER_STATES } from "@/lib/listenerDetail";

// ui-standards, Status badge colors: a status word has one tone on every screen, and
// Rejected is red everywhere.
describe("shared status tones", () => {
  it("shows succeeded, accepted and verified outcomes as success", () => {
    expect(qcOutcomeStatus("accepted").tone).toBe("success");
    expect(quarantineStatus("accepted_as_reprocessing").tone).toBe("success");
    expect(reviewStatus({ status: "current" } as never).tone).toBe("success");
    expect(destinationStatus({ state: "verified" } as never).tone).toBe("success");
    expect(healthState("ok").tone).toBe("success");
    expect(derivationState("handed_off").tone).toBe("success");
    expect(itemStatus("acknowledged").tone).toBe("success");
  });

  it("shows Rejected in the danger tone on every screen", () => {
    expect(qcOutcomeStatus("rejected").tone).toBe("danger");
    expect(quarantineStatus("rejected").tone).toBe("danger");
    expect(itemStatus("rejected").tone).toBe("danger");
    expect(orderStatus("rejected").tone).toBe("danger");
    expect(acceptanceStatus("rejected").tone).toBe("danger");
  });

  it("shows analyzer states by their constant tones", () => {
    expect(LISTENER_STATES.connected.tone).toBe("success");
    expect(LISTENER_STATES.receiving.tone).toBe("success");
    expect(LISTENER_STATES.error.tone).toBe("danger");
    expect(LISTENER_STATES.disabled.tone).toBe("neutral");
    expect(enabledState(true).tone).toBe("success");
    expect(enabledState(false).tone).toBe("neutral");
  });

  it("keeps finished or retired states neutral", () => {
    expect(versionStatus({ status: "retired", replacedBy: null }).tone).toBe("neutral");
    expect(derivationState("superseded").tone).toBe("neutral");
  });
});

// One check of every status map (#5084): the same status word has the same tone, and so the
// same icon, wherever a source file names it. The scan reads the label/tone pairs of status
// maps and the literal `<StatusBadge tone="…">Word</StatusBadge>` badges, and resolves a tone
// named through an exported `as const` constant such as `ANALYZER_TONES.working`.
// It cannot see a tone computed at run time (a ternary, a helper that builds the status from
// data), a label built from a template string, or a badge whose text is a variable; those
// statuses are pinned by the direct assertions above and by the tests of their own screens.
const sources = import.meta.glob(["../features/**/*.{ts,tsx}", "../lib/**/*.{ts,tsx}"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

/**
 * Words whose tone legitimately differs because they name different things; each needs a
 * reason. A new word with two tones is a defect, not an entry here.
 */
const DIFFERENT_THINGS: Record<string, string> = {
  open: "an open deviation needs action (warning); an open prep batch or QC run is just in progress (neutral)",
  quarantined:
    "a quarantined import row is held for a decision (warning); a quarantined result is blocked (danger)",
  running:
    "a backup or job running is in progress (info); the running version is in effect (success)",
  waiting: "a delivery waiting for an answer is a hold; a location waiting is neutral",
  withdrawn:
    "a withdrawn report is the danger tint (ui-standards); a withdrawn approval is finished (neutral)",
  "not reviewed":
    "a catalog preview not yet reviewed needs attention (warning); a result not reviewed is neutral",
};

/** Every `const NAME = { key: "tone" } as const` the sources export, for `tone: NAME.key`. */
function toneConstants(texts: string[]): Map<string, string> {
  const constants = new Map<string, string>();
  for (const text of texts) {
    for (const m of text.matchAll(/const (\w+) = \{([^{}]*)\} as const/g)) {
      for (const entry of (m[2] ?? "").matchAll(/(\w+):\s*"(\w+)"/g))
        constants.set(`${m[1]}.${entry[1]}`, entry[2] ?? "");
    }
  }
  return constants;
}

/** The (word, tone) pairs one source file names, in either order of label and tone. */
function pairsIn(text: string, constants: Map<string, string>): [string, string][] {
  const resolved = text.replace(/tone:\s*(\w+\.\w+)/g, (whole, name: string) =>
    constants.has(name) ? `tone: "${constants.get(name)}"` : whole,
  );
  const patterns: [RegExp, [number, number]][] = [
    [/label:\s*"([^"]+)"[^{}]{0,160}?tone:\s*"(\w+)"/g, [1, 2]],
    [/tone:\s*"(\w+)"[^{}]{0,160}?label:\s*"([^"]+)"/g, [2, 1]],
    [/<StatusBadge tone="(\w+)"[^>]*>\s*([A-Z][A-Za-z ]+?)\s*<\/StatusBadge>/g, [2, 1]],
  ];
  return patterns.flatMap(([pattern, [word, tone]]) =>
    [...resolved.matchAll(pattern)].map((m): [string, string] => [m[word] ?? "", m[tone] ?? ""]),
  );
}

function statusWords() {
  const words = new Map<string, Set<string>>();
  const sourceFiles = Object.entries(sources).filter(
    ([path]) => !path.includes(".test.") && !path.includes("/gallery/"),
  );
  const constants = toneConstants(sourceFiles.map(([, text]) => text));
  for (const [word, tone] of sourceFiles.flatMap(([, text]) => pairsIn(text, constants))) {
    const key = word.toLowerCase();
    words.set(key, (words.get(key) ?? new Set()).add(tone));
  }
  return words;
}

describe("every status map", () => {
  it("gives a status word one tone on every screen", () => {
    const words = statusWords();
    expect(words.size).toBeGreaterThan(100);
    const split = [...words].filter(
      ([word, tones]) => tones.size > 1 && !(word in DIFFERENT_THINGS),
    );
    expect(split.map(([word, tones]) => `${word}: ${[...tones].join(", ")}`)).toEqual([]);
  });

  it("keeps the words the standard names in their tone", () => {
    const words = statusWords();
    const tonesOf = (word: string) => [...(words.get(word) ?? [])];
    expect(tonesOf("attested")).toEqual(["success"]);
    expect(tonesOf("handed off")).toEqual(["success"]);
    expect(tonesOf("handed off to printer")).toEqual(["success"]);
    expect(tonesOf("active")).toEqual(["success"]);
    expect(tonesOf("retired")).toEqual(["neutral"]);
    // Resolved from ANALYZER_TONES: the scan sees the constants too.
    expect(tonesOf("connected")).toEqual(["success"]);
  });

  it("gives every tone its own icon", () => {
    const icons = Object.values(toneIcons);
    expect(new Set(icons).size).toBe(icons.length);
  });
});
