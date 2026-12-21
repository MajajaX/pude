import type { Locale } from "./i18n";
import { readStorage, writeStorage } from "./session-storage-basic";

/** A released version's section of CHANGELOG.md. */
export type ReleaseSection = { version: string; date: string; body: string };

const SECTION_HEADING = /^## \[(\d+\.\d+\.\d+)\](?: - (\S+))?\s*$/;

/** Released sections, newest first. The Unreleased section is left out. */
export function parseChangelog(changelog: string): ReleaseSection[] {
  const sections: ReleaseSection[] = [];
  let current: { version: string; date: string; lines: string[] } | undefined;
  const finish = () => {
    if (current) sections.push({ version: current.version, date: current.date, body: current.lines.join("\n").trim() });
    current = undefined;
  };
  for (const line of changelog.split(/\r?\n/)) {
    if (line.startsWith("## ")) {
      finish();
      const match = SECTION_HEADING.exec(line);
      if (match) current = { version: match[1], date: match[2] ?? "", lines: [] };
      continue;
    }
    current?.lines.push(line);
  }
  finish();
  return sections;
}

export function compareVersions(left: string, right: string): number {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

/** Markdown for the release notes tab: every release up to the running version, newest first. */
export function releaseNotesMarkdown(changelog: string, options: { through: string; title: string }): string {
  const sections = parseChangelog(changelog).filter(
    (section) => compareVersions(section.version, options.through) <= 0,
  );
  const parts = sections.map((section) =>
    [`## ${section.version}${section.date ? ` · ${section.date}` : ""}`, section.body].filter(Boolean).join("\n\n"),
  );
  return [`# ${options.title}`, ...parts].join("\n\n");
}

/** Whether this start runs a newer version than the one that ran before. */
export function wasUpdated(previous: string, current: string): boolean {
  return /^\d+\.\d+\.\d+$/.test(previous) && compareVersions(current, previous) > 0;
}

/** The version that last ran, to show the release notes on the first start after an update. */
const LAST_RUN_VERSION_STORAGE_KEY = "pude-last-run-version-v1";

/**
 * Records the running version and tells whether a different, older version ran before. Versions
 * before 0.1.12 did not record themselves, so stored recent projects stand for an older version.
 */
export function updatedSinceLastRun(current: string, recentProjectsStorageKey: string): boolean {
  const ranBefore = readStorage(recentProjectsStorageKey) !== null;
  const previous = readStorage(LAST_RUN_VERSION_STORAGE_KEY) ?? (ranBefore ? "0.0.0" : null);
  if (previous === current) return false;
  writeStorage(LAST_RUN_VERSION_STORAGE_KEY, current);
  return previous !== null && wasUpdated(previous, current);
}

/** Release notes of every version up to `through`, from the changelog bundled with the app. */
export async function loadReleaseNotes(through: string, language: Locale, title: string): Promise<string> {
  const changelog =
    language === "zh-Hant"
      ? (await import("../../../../CHANGELOG.zh-Hant.md?raw")).default
      : (await import("../../../../CHANGELOG.md?raw")).default;
  return releaseNotesMarkdown(changelog, { through, title });
}
