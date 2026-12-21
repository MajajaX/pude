import { createSignal } from "solid-js";
import { checkForUpdate } from "./bridge";
import { errorMessage } from "./core";
import { readStorage, writeStorage } from "./session-storage-basic";

export type UpdatePhase = "idle" | "checking" | "up-to-date" | "available" | "downloading" | "ready";

export type UpdateStatus = {
  phase: UpdatePhase;
  version?: string;
  notes?: string;
  /** The portable build opens the release page instead of installing the update. */
  manual?: boolean;
  error?: string;
};

const [updateStatus, setUpdateStatus] = createSignal<UpdateStatus>({ phase: "idle" });

export { updateStatus, setUpdateStatus };

/** Shared by every window, so an app with several windows still checks once a day. */
const LAST_UPDATE_CHECK_STORAGE_KEY = "pude-last-update-check-v1";
const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
/** How often an open window looks whether the daily check is due; also catches up after sleep. */
export const UPDATE_CHECK_POLL_MS = 60 * 60 * 1000;

export function isUpdateCheckDue(now = Date.now(), lastCheck = readStorage(LAST_UPDATE_CHECK_STORAGE_KEY)): boolean {
  const last = Number(lastCheck);
  return !lastCheck || !Number.isFinite(last) || now - last >= UPDATE_CHECK_INTERVAL_MS || last > now;
}

export async function checkForUpdates(): Promise<void> {
  const { phase } = updateStatus();
  if (phase === "checking" || phase === "downloading") return;
  setUpdateStatus({ phase: "checking" });
  writeStorage(LAST_UPDATE_CHECK_STORAGE_KEY, String(Date.now()));
  try {
    const update = await checkForUpdate();
    setUpdateStatus(
      update
        ? { phase: "available", version: update.version, notes: update.notes ?? undefined, manual: update.manual }
        : { phase: "up-to-date" },
    );
  } catch (error) {
    setUpdateStatus({ phase: "idle", error: errorMessage(error, "Could not check for updates.") });
  }
}
