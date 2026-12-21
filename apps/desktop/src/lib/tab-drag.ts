import { onCleanup } from "solid-js";

export type TabDragOptions = {
  /** Tabs that can be dragged carry their id in `data-drag-id`. */
  canReorder: () => boolean;
  onReorder: (sourceId: string, targetId: string) => void;
  /**
   * A tab dropped well below the row is torn off. `origin` is where, on the screen, a new window's
   * top-left corner goes so that the tab, first in its row, stays under the pointer.
   */
  canDetach?: () => boolean;
  onDetach?: (id: string, origin: { x: number; y: number }) => void;
};

/**
 * Lets the tabs in `list` be moved with a left-button drag, or torn off when `onDetach` is
 * given, and the row be scrolled with a right-button drag. The handlers load after startup, so they stay out of the startup bundle.
 */
export function useTabDrag(list: HTMLElement, options: TabDragOptions) {
  let disable: (() => void) | undefined;
  let disposed = false;
  void import("./tab-drag-controller").then(({ enableTabDrag }) => {
    if (!disposed) disable = enableTabDrag(list, options);
  });
  onCleanup(() => {
    disposed = true;
    disable?.();
  });
}
