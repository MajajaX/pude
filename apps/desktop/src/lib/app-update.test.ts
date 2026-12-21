import { expect, it } from "vitest";
import { isUpdateCheckDue } from "./app-update";

const day = 24 * 60 * 60 * 1000;

it("checks for updates once a day", () => {
  const now = 10 * day;
  expect(isUpdateCheckDue(now, null)).toBe(true);
  expect(isUpdateCheckDue(now, String(now - day + 1000))).toBe(false);
  expect(isUpdateCheckDue(now, String(now - day))).toBe(true);
  expect(isUpdateCheckDue(now, "not a time")).toBe(true);
  // A clock moved backwards must not postpone the check for days.
  expect(isUpdateCheckDue(now, String(now + day))).toBe(true);
});
