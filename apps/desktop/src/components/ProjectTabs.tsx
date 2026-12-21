import { For, Show, createEffect, createMemo, onMount } from "solid-js";
import { Icon } from "./Icons";
import type { ProjectTab } from "../lib/project-tabs";
import { tabNavigationAction } from "../lib/tab-navigation";
import { revealSelectedTab, scrollTabs } from "../lib/tab-scroll";
import { useTabDrag } from "../lib/tab-drag";
import { t } from "../lib/i18n";

export function ProjectTabs(props: {
  projects: readonly ProjectTab[];
  activeId?: string;
  busy: boolean;
  onSelect: (id: string) => void | Promise<void>;
  onClose: (id: string) => void | Promise<void>;
  onAdd: () => void;
  onReorder: (sourceId: string, targetId: string) => void;
  /** Moves a project to its own window, with its top-left corner at `origin` on the screen. */
  onDetach: (id: string, origin: { x: number; y: number }) => void;
}) {
  let list!: HTMLDivElement;
  const projectIds = createMemo(() => props.projects.map((project) => project.id), undefined, {
    equals: (previous, next) => previous.length === next.length && previous.every((id, index) => id === next[index]),
  });
  const projectById = createMemo(() => new Map(props.projects.map((project) => [project.id, project])));
  onMount(() =>
    useTabDrag(list, {
      canReorder: () => !props.busy,
      onReorder: (sourceId, targetId) => props.onReorder(sourceId, targetId),
      canDetach: () => props.projects.length > 1,
      onDetach: (id, origin) => props.onDetach(id, origin),
    }),
  );
  createEffect(() => {
    const id = props.activeId;
    projectIds();
    if (id) revealSelectedTab(list);
  });
  const keyDown = (event: KeyboardEvent, id: string) => {
    const index = props.projects.findIndex((project) => project.id === id);
    const action = tabNavigationAction({
      key: event.key,
      isComposing: event.isComposing,
      keyCode: event.keyCode,
      ctrlKey: event.ctrlKey,
      altKey: event.altKey,
      metaKey: event.metaKey,
      count: props.projects.length,
      focusedIndex: index,
      orientation: "horizontal",
    });
    if (!action.handled) return;
    event.preventDefault();
    if (props.busy || action.selectedIndex === undefined) return;
    const project = props.projects[action.selectedIndex];
    list.querySelectorAll<HTMLButtonElement>('[role="tab"]')[action.selectedIndex]?.focus({ preventScroll: true });
    void Promise.resolve(props.onSelect(project.id)).then(() => {
      if (props.activeId === project.id)
        list
          .querySelectorAll<HTMLButtonElement>('[role="tab"]')
          [props.projects.findIndex((item) => item.id === project.id)]?.focus({ preventScroll: true });
    });
  };
  return (
    <div class="project-tabs-container">
      <div class="project-tabs" ref={list} on:wheel={scrollTabs} role="tablist" aria-label={t("Projects")}>
        <For each={projectIds()}>
          {(id) => {
            const project = () =>
              projectById().get(id) ?? { id, workspace: "", label: "Files", title: "Files", dirty: false };
            return (
              <div
                class="project-tab"
                classList={{ "project-tab-active": props.activeId === project().id }}
                data-drag-id={project().id}
              >
                <button
                  type="button"
                  role="tab"
                  id={`project-tab-${project().id}`}
                  data-project-id={project().id}
                  aria-selected={props.activeId === project().id}
                  aria-controls="project-workspace-panel"
                  tabIndex={props.activeId === project().id ? 0 : -1}
                  aria-disabled={props.busy}
                  title={project().title}
                  onClick={() => {
                    if (!props.busy) void props.onSelect(project().id);
                  }}
                  onKeyDown={(event) => keyDown(event, project().id)}
                >
                  <Icon name="folder" size={13} />
                  <span class="project-tab-label">{project().label}</span>
                  <Show when={project().dirty}>
                    <span class="project-tab-dirty" role="img" aria-label={t("Unsaved changes")}>
                      ●
                    </span>
                  </Show>
                </button>
                <button
                  type="button"
                  class="project-tab-close"
                  data-no-drag
                  aria-disabled={props.busy}
                  title={t("Close project")}
                  aria-label={t("Close {label}", { label: project().label })}
                  onClick={() => {
                    if (!props.busy) void props.onClose(project().id);
                  }}
                >
                  <Icon name="close" size={12} />
                </button>
              </div>
            );
          }}
        </For>
      </div>
      <button
        type="button"
        class="icon-button project-add"
        aria-disabled={props.busy}
        title={t("New tab")}
        aria-label={t("New tab")}
        onClick={() => {
          if (!props.busy) props.onAdd();
        }}
      >
        <Icon name="plus" size={15} />
      </button>
    </div>
  );
}
