import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { version } from "../../package.json";
import {
  compareVersions,
  parseChangelog,
  releaseNotesMarkdown,
  updatedSinceLastRun,
  wasUpdated,
} from "./release-notes";

const changelog = `# Changelog

Intro text.

## [Unreleased]

- Not shipped yet.

## [0.2.0] - 2026-12-20

### Added

- New thing.

## [0.1.0] - 2026-10-13

- First release.
`;

describe("release notes", () => {
  it("lists released versions newest first without the Unreleased section", () => {
    expect(parseChangelog(changelog)).toEqual([
      { version: "0.2.0", date: "2026-12-20", body: "### Added\n\n- New thing." },
      { version: "0.1.0", date: "2026-10-13", body: "- First release." },
    ]);
  });

  it("shows the releases up to the running version", () => {
    const notes = releaseNotesMarkdown(changelog, { through: "0.1.0", title: "Release Notes" });
    expect(notes).toBe("# Release Notes\n\n## 0.1.0 · 2026-10-13\n\n- First release.");
  });

  it("includes the running version in the bundled changelog", () => {
    const bundled = readFileSync(new URL("../../../../CHANGELOG.md", import.meta.url), "utf8");
    expect(parseChangelog(bundled).length).toBeGreaterThan(0);
    expect(releaseNotesMarkdown(bundled, { through: version, title: "Release Notes" })).toMatch(
      /^# Release Notes\n\n## /,
    );
  });

  it("keeps the Traditional Chinese changelog in step with the English one", () => {
    const read = (name: string) => readFileSync(new URL(`../../../../${name}`, import.meta.url), "utf8");
    const outline = (changelog: string) =>
      changelog
        .split("\n")
        .filter((line) => /^##? /.test(line) || line.startsWith("### "))
        .map((line) => (line.startsWith("### ") ? "###" : line.startsWith("## ") ? line : "#"));
    expect(outline(read("CHANGELOG.zh-Hant.md"))).toEqual(outline(read("CHANGELOG.md")));
    const entries = (changelog: string) => changelog.split("\n").filter((line) => line.startsWith("- ")).length;
    expect(entries(read("CHANGELOG.zh-Hant.md"))).toBe(entries(read("CHANGELOG.md")));
  });

  it("compares versions numerically", () => {
    expect(compareVersions("0.1.10", "0.1.9")).toBeGreaterThan(0);
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
  });

  it("detects the first start after an update", () => {
    expect(wasUpdated("0.1.11", "0.1.12")).toBe(true);
    expect(wasUpdated("0.0.0", "0.1.12")).toBe(true);
    expect(wasUpdated("0.1.12", "0.1.12")).toBe(false);
    expect(wasUpdated("0.2.0", "0.1.12")).toBe(false);
    expect(wasUpdated("garbage", "0.1.12")).toBe(false);
  });
});

describe("updatedSinceLastRun", () => {
  afterEach(() => vi.unstubAllGlobals());

  const useStorage = (entries: Record<string, string>) => {
    const values = new Map(Object.entries(entries));
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
  };

  it("stays quiet on a fresh installation and on later starts of the same version", () => {
    useStorage({});
    expect(updatedSinceLastRun("0.1.12", "recent")).toBe(false);
    expect(updatedSinceLastRun("0.1.12", "recent")).toBe(false);
  });

  it("reports an update once, including from versions that did not record themselves", () => {
    useStorage({ recent: "[]" });
    expect(updatedSinceLastRun("0.1.12", "recent")).toBe(true);
    expect(updatedSinceLastRun("0.1.12", "recent")).toBe(false);
    expect(updatedSinceLastRun("0.1.13", "recent")).toBe(true);
  });

  it("does not report a downgrade", () => {
    useStorage({ "pude-last-run-version-v1": "0.2.0" });
    expect(updatedSinceLastRun("0.1.12", "recent")).toBe(false);
  });
});
