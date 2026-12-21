import { For, Show, createEffect, createMemo, createSignal } from "solid-js";
import type { EditorTab } from "../types";
import { Icon, type IconName, LanguageIcon, languageIconForPath } from "./Icons";
import { tabNavigationAction, tabRovingIndex } from "../lib/tab-navigation";
import { revealSelectedTab, scrollTabs } from "../lib/tab-scroll";
import { useTabDrag } from "../lib/tab-drag";
import { t } from "../lib/i18n";

export const WORKBENCH_EDITOR_PANEL_ID = "workbench-editor-panel";
export const WORKBENCH_HISTORY_PANEL_ID = "workbench-history-panel";
export const WORKBENCH_HISTORY_TAB_ID = "workbench-history-tab";
export const WORKBENCH_RELEASE_NOTES_PANEL_ID = "workbench-release-notes-panel";
export const WORKBENCH_RELEASE_NOTES_TAB_ID = "workbench-release-notes-tab";

export const workbenchTabId = (tabId: string) => `workbench-tab-${encodeURIComponent(tabId)}`;

export type WorkbenchTabsProps = {
  tabs: readonly EditorTab[];
  activeTabId?: string;
  historyTabOpen: boolean;
  historySelected: boolean;
  releaseNotesTabOpen: boolean;
  releaseNotesSelected: boolean;
  onSelectTab: (tabId: string) => void;
  onSelectHistory: () => void;
  onSelectReleaseNotes: () => void;
  onCloseTab: (tabId: string) => void | Promise<unknown>;
  onCloseHistory: () => void | Promise<unknown>;
  onCloseReleaseNotes: () => void;
  onReorder?: (sourceId: string, targetId: string) => void;
  onContextMenu?: (tabId: string, event: MouseEvent, tabButton: HTMLButtonElement) => void;
};

type TabKey = `file:${string}` | "history" | "release-notes";

const isTabKey = (key: string | undefined): key is TabKey =>
  key === "history" || key === "release-notes" || Boolean(key?.startsWith("file:"));

export function WorkbenchTabs(props: WorkbenchTabsProps) {
  let tablistElement: HTMLDivElement | undefined;
  const [focusedTabKey, setFocusedTabKey] = createSignal<TabKey>();

  const tabKeys = () => {
    const keys: TabKey[] = props.tabs.map<TabKey>((tab) => `file:${tab.id}`);
    if (props.historyTabOpen) keys.push("history");
    if (props.releaseNotesTabOpen) keys.push("release-notes");
    return keys;
  };

  const selectedTabKey = createMemo((): TabKey | undefined => {
    if (props.historyTabOpen && props.historySelected) return "history";
    if (props.releaseNotesTabOpen && props.releaseNotesSelected) return "release-notes";
    if (
      props.activeTabId &&
      !props.historySelected &&
      !props.releaseNotesSelected &&
      props.tabs.some((tab) => tab.id === props.activeTabId)
    ) {
      return `file:${props.activeTabId}`;
    }
    return undefined;
  });

  createEffect(() => {
    if (selectedTabKey() && tablistElement) revealSelectedTab(tablistElement);
  });

  const rovingTabIndex = () => {
    const keys = tabKeys();
    const focusedKey = focusedTabKey();
    const focusedIndex = focusedKey ? keys.indexOf(focusedKey) : -1;
    if (focusedIndex >= 0) return focusedIndex;
    const selectedKey = selectedTabKey();
    const selectedIndex = selectedKey ? keys.indexOf(selectedKey) : -1;
    return Math.max(selectedIndex, 0);
  };

  const rememberFocusedTab = (event: FocusEvent) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const tab = target.closest<HTMLElement>("[data-tab-key]");
    const key = tab?.dataset.tabKey;
    if (isTabKey(key)) setFocusedTabKey(key);
  };

  const moveFocus = (index: number) => {
    const button = tablistElement?.querySelectorAll<HTMLButtonElement>('button[role="tab"]')[index];
    if (!button) return;
    const key = button.dataset.tabKey;
    if (isTabKey(key)) setFocusedTabKey(key);
    button.focus({ preventScroll: true });
    const fileId = button.dataset.fileTabId;
    if (fileId) props.onSelectTab(fileId);
    else if (key === "history") props.onSelectHistory();
    else if (key === "release-notes") props.onSelectReleaseNotes();
  };

  const handleTabKeyDown = (event: KeyboardEvent) => {
    const buttons = tablistElement?.querySelectorAll<HTMLButtonElement>('button[role="tab"]');
    if (!buttons?.length) return;
    const focusedIndex = Array.from(buttons).indexOf(event.currentTarget as HTMLButtonElement);
    if (focusedIndex < 0) return;
    const action = tabNavigationAction({
      key: event.key,
      count: buttons.length,
      focusedIndex,
      orientation: "horizontal",
      direction: getComputedStyle(event.currentTarget as HTMLElement).direction === "rtl" ? "rtl" : "ltr",
      activation: "automatic",
      shiftKey: event.shiftKey,
      ctrlKey: event.ctrlKey,
      altKey: event.altKey,
      metaKey: event.metaKey,
      isComposing: event.isComposing,
      keyCode: event.keyCode,
    });
    if (!action.handled) return;
    if (action.preventDefault) event.preventDefault();
    if (action.focusIndex !== undefined) moveFocus(action.focusIndex);
  };

  const restoreFocusAfterClose = async (key: TabKey, originalIndex: number, close: () => void | Promise<unknown>) => {
    const list = tablistElement;
    const focusWasInTablist = !!list?.contains(document.activeElement);
    await close();
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));

    if (!list?.isConnected || tabKeys().includes(key)) return;
    if (!focusWasInTablist) return;
    const activeElement = document.activeElement;
    const focusWasLostWithRemovedButton = activeElement === document.body || activeElement === document.documentElement;
    if (!focusWasLostWithRemovedButton && !list.contains(activeElement)) return;

    const buttons = list.querySelectorAll<HTMLButtonElement>('button[role="tab"]');
    if (!buttons.length) {
      list.focus({ preventScroll: true });
      return;
    }
    const selected = Array.from(buttons).find((button) => button.getAttribute("aria-selected") === "true");
    const target = selected ?? buttons[Math.min(originalIndex, buttons.length - 1)];
    const targetKey = target.dataset.tabKey;
    if (isTabKey(targetKey)) setFocusedTabKey(targetKey);
    target.focus({ preventScroll: true });
  };

  const closeTab = (tabId: string) => {
    const key: TabKey = `file:${tabId}`;
    const index = tabKeys().indexOf(key);
    void restoreFocusAfterClose(key, Math.max(0, index), () => props.onCloseTab(tabId));
  };

  const closeFixedTab = (key: "history" | "release-notes") => {
    const index = tabKeys().indexOf(key);
    const close = key === "history" ? props.onCloseHistory : props.onCloseReleaseNotes;
    void restoreFocusAfterClose(key, Math.max(0, index), () => close());
  };

  /** The Git History and Release Notes tabs, which sit after the file tabs. */
  const FixedTab = (tab: {
    tabKey: "history" | "release-notes";
    id: string;
    panelId: string;
    icon: IconName;
    label: string;
    closeLabel: string;
    selected: boolean;
    onSelect: () => void;
  }) => (
    <div
      classList={{ tab: true, "tab-active": tab.selected }}
      role="presentation"
      data-tab-key={tab.tabKey}
      onMouseDown={(event) => {
        if (event.button === 1) {
          event.preventDefault();
          closeFixedTab(tab.tabKey);
        }
      }}
    >
      <button
        class="tab-main"
        type="button"
        role="tab"
        id={tab.id}
        data-tab-key={tab.tabKey}
        aria-selected={tab.selected}
        aria-controls={tab.panelId}
        tabIndex={tabRovingIndex(tabKeys().indexOf(tab.tabKey), rovingTabIndex())}
        onKeyDown={handleTabKeyDown}
        onClick={() => tab.onSelect()}
      >
        <span class="tab-file-icon">
          <Icon name={tab.icon} size={14} />
        </span>
        <span>{tab.label}</span>
      </button>
      <button
        class="tab-close"
        type="button"
        tabIndex={tab.selected ? 0 : -1}
        onClick={() => closeFixedTab(tab.tabKey)}
        aria-label={tab.closeLabel}
      >
        <Icon name="close" size={13} />
      </button>
    </div>
  );

  return (
    <div
      ref={(element) => {
        tablistElement = element;
        useTabDrag(element, {
          canReorder: () => Boolean(props.onReorder),
          onReorder: (sourceId, targetId) => props.onReorder?.(sourceId, targetId),
        });
      }}
      class="tabbar-tabs"
      role="tablist"
      aria-label={t("Open tabs")}
      aria-orientation="horizontal"
      tabIndex={-1}
      on:wheel={scrollTabs}
      onFocusIn={rememberFocusedTab}
    >
      <For each={props.tabs}>
        {(tab) => {
          const key: TabKey = `file:${tab.id}`;
          const selected = () => props.activeTabId === tab.id && !props.historySelected && !props.releaseNotesSelected;
          const index = () => tabKeys().indexOf(key);
          let tabButton: HTMLButtonElement | undefined;

          return (
            <div
              classList={{ tab: true, "tab-active": selected(), "tab-pinned": tab.pinned === true }}
              role="presentation"
              data-tab-key={key}
              data-drag-id={tab.id}
              onMouseDown={(event) => {
                if (event.button === 1) {
                  event.preventDefault();
                  closeTab(tab.id);
                }
              }}
              onContextMenu={(event) => {
                event.preventDefault();
                if (tabButton) props.onContextMenu?.(tab.id, event, tabButton);
              }}
            >
              <button
                ref={(element) => {
                  tabButton = element;
                }}
                class="tab-main"
                type="button"
                role="tab"
                id={workbenchTabId(tab.id)}
                data-tab-key={key}
                data-file-tab-id={tab.id}
                aria-selected={selected()}
                aria-controls={WORKBENCH_EDITOR_PANEL_ID}
                tabIndex={tabRovingIndex(index(), rovingTabIndex())}
                onKeyDown={handleTabKeyDown}
                onClick={() => props.onSelectTab(tab.id)}
              >
                <span class="tab-file-icon">
                  <Show when={languageIconForPath(tab.path)} fallback={<Icon name="file-code" size={14} />}>
                    {(language) => <LanguageIcon name={language()} size={14} />}
                  </Show>
                </span>
                <span>{tab.name}</span>
                <Show when={tab.pinned}>
                  <Icon name="lock" size={11} />
                </Show>
                <Show when={tab.dirty}>
                  <span class="dirty-dot" role="img" aria-label={t("Unsaved changes")} />
                </Show>
              </button>
              <button
                class="tab-close"
                type="button"
                data-no-drag
                tabIndex={selected() ? 0 : -1}
                onClick={() => closeTab(tab.id)}
                aria-label={t("Close {name}", { name: tab.name })}
              >
                <Icon name="close" size={13} />
              </button>
            </div>
          );
        }}
      </For>
      <Show when={props.historyTabOpen}>
        <FixedTab
          tabKey="history"
          id={WORKBENCH_HISTORY_TAB_ID}
          panelId={WORKBENCH_HISTORY_PANEL_ID}
          icon="git"
          label={t("Git History")}
          closeLabel={t("Close Git History")}
          selected={props.historySelected}
          onSelect={() => props.onSelectHistory()}
        />
      </Show>
      <Show when={props.releaseNotesTabOpen}>
        <FixedTab
          tabKey="release-notes"
          id={WORKBENCH_RELEASE_NOTES_TAB_ID}
          panelId={WORKBENCH_RELEASE_NOTES_PANEL_ID}
          icon="file"
          label={t("Release Notes")}
          closeLabel={t("Close Release Notes")}
          selected={props.releaseNotesSelected}
          onSelect={() => props.onSelectReleaseNotes()}
        />
      </Show>
      <Show when={!props.tabs.length && !props.historyTabOpen && !props.releaseNotesTabOpen}>
        <div class="empty-tab-label" role="presentation">
          {t("No file open")}
        </div>
      </Show>
      <div class="tabbar-fill" role="presentation" />
    </div>
  );
}
