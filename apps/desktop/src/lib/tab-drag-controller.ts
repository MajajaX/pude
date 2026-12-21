import type { TabDragOptions } from "./tab-drag";

/** Pixels the pointer moves before a press becomes a drag. */
const DRAG_THRESHOLD = 4;
/** Distance from a row edge where a reordering drag scrolls the row. */
const EDGE_SCROLL_ZONE = 32;
const EDGE_SCROLL_STEP = 12;
/** How far below the row a dragged tab goes before dropping it tears it off. */
const DETACH_DISTANCE = 48;

/**
 * A left-button drag on a tab moves it to where it is dropped, or, with `onDetach`, tears it off
 * when it is dropped well below the row; a right-button drag scrolls the row sideways. A right click without movement still opens the tab's context menu.
 *
 * Pointer events are used instead of HTML drag and drop, which the Windows webview does not
 * deliver while the window accepts dropped files.
 */
export function enableTabDrag(list: HTMLElement, options: TabDragOptions): () => void {
  let pan: { pointerId: number; startX: number; startScroll: number; moved: boolean } | undefined;
  let reorder:
    | {
        pointerId: number;
        sourceId: string;
        source: HTMLElement;
        startX: number;
        startY: number;
        started: boolean;
        ghost?: { element: HTMLElement; offsetX: number; offsetY: number };
      }
    | undefined;
  let dropTarget: HTMLElement | undefined;
  let pendingContextMenu: { target: EventTarget; clientX: number; clientY: number } | undefined;
  let swallowContextMenu = false;
  let replayingContextMenu = false;

  // Capture fails for a pointer the browser no longer tracks; the drag then follows the tabs only.
  const capture = (pointerId: number) => {
    try {
      list.setPointerCapture(pointerId);
    } catch {}
  };
  const release = (pointerId: number) => {
    if (list.hasPointerCapture(pointerId)) list.releasePointerCapture(pointerId);
  };

  const tabAt = (x: number, y: number) =>
    document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-drag-id]") ?? undefined;

  /** The dragged tab lands before a tab to its left and after a tab to its right. */
  const setDropTarget = (target: HTMLElement | undefined) => {
    if (target === dropTarget) return;
    dropTarget?.classList.remove("tab-drop-before", "tab-drop-after");
    dropTarget = target;
    if (!dropTarget || !reorder) return;
    const after = reorder.source.compareDocumentPosition(dropTarget) & Node.DOCUMENT_POSITION_FOLLOWING;
    dropTarget.classList.add(after ? "tab-drop-after" : "tab-drop-before");
  };

  /** A copy of the tab follows the pointer while dropping it would tear it off. */
  const showGhost = (event: PointerEvent) => {
    if (!reorder) return;
    if (!reorder.ghost) {
      const bounds = reorder.source.getBoundingClientRect();
      const element = reorder.source.cloneNode(true) as HTMLElement;
      for (const copy of [element, ...element.querySelectorAll("[id]")]) copy.removeAttribute("id");
      element.classList.remove("tab-dragging", "tab-drop-before", "tab-drop-after");
      element.classList.add("tab-detach-ghost");
      element.setAttribute("aria-hidden", "true");
      element.style.width = `${bounds.width}px`;
      // Inside the app shell, where the theme's colors are defined.
      (list.closest(".app-shell") ?? document.body).append(element);
      reorder.ghost = { element, offsetX: reorder.startX - bounds.left, offsetY: reorder.startY - bounds.top };
    }
    const { element, offsetX, offsetY } = reorder.ghost;
    element.style.left = `${event.clientX - offsetX}px`;
    element.style.top = `${event.clientY - offsetY}px`;
  };

  /** The first tab of a row starts where the row's content starts. */
  const windowOrigin = (event: PointerEvent) => {
    const first = list.firstElementChild?.getBoundingClientRect();
    const left = (first?.left ?? list.getBoundingClientRect().left) + list.scrollLeft;
    const top = first?.top ?? list.getBoundingClientRect().top;
    const { offsetX, offsetY } = reorder!.ghost!;
    return { x: event.screenX - left - offsetX, y: event.screenY - top - offsetY };
  };

  const hideGhost = () => {
    reorder?.ghost?.element.remove();
    if (reorder) reorder.ghost = undefined;
  };

  const swallowNextClick = () => {
    const swallow = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("click", swallow, { capture: true, once: true });
    // A drag that ends outside the tabs produces no click to swallow.
    window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
  };

  const endReorder = (drop: boolean, event?: PointerEvent) => {
    if (!reorder) return;
    const { sourceId, source, started, pointerId } = reorder;
    const origin = reorder.ghost && event ? windowOrigin(event) : undefined;
    const targetId = dropTarget?.dataset.dragId;
    hideGhost();
    reorder = undefined;
    source.classList.remove("tab-dragging");
    list.classList.remove("tabs-reordering");
    setDropTarget(undefined);
    release(pointerId);
    if (!started) return;
    swallowNextClick();
    if (drop && origin && options.canReorder()) options.onDetach?.(sourceId, origin);
    else if (drop && targetId && targetId !== sourceId && options.canReorder()) options.onReorder(sourceId, targetId);
  };

  const endPan = () => {
    if (!pan) return;
    const { moved, pointerId } = pan;
    pan = undefined;
    list.classList.remove("tabs-panning");
    release(pointerId);
    const menu = pendingContextMenu;
    pendingContextMenu = undefined;
    if (moved) {
      // Windows opens the context menu after the button is released.
      swallowContextMenu = true;
      window.setTimeout(() => {
        swallowContextMenu = false;
      }, 0);
      return;
    }
    // macOS opens the context menu when the button is pressed; it waited to see whether this was a drag.
    if (menu) {
      replayingContextMenu = true;
      menu.target.dispatchEvent(
        new MouseEvent("contextmenu", {
          bubbles: true,
          cancelable: true,
          button: 2,
          clientX: menu.clientX,
          clientY: menu.clientY,
        }),
      );
      replayingContextMenu = false;
    }
  };

  const pointerDown = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    if (event.button === 2) {
      endReorder(false);
      pan = { pointerId: event.pointerId, startX: event.clientX, startScroll: list.scrollLeft, moved: false };
      capture(event.pointerId);
      return;
    }
    if (event.button !== 0 || pan) return;
    const target = event.target as HTMLElement;
    const source = target.closest<HTMLElement>("[data-drag-id]");
    if (!source || target.closest("[data-no-drag]") || !options.canReorder()) return;
    reorder = {
      pointerId: event.pointerId,
      sourceId: source.dataset.dragId!,
      source,
      startX: event.clientX,
      startY: event.clientY,
      started: false,
    };
  };

  const pointerMove = (event: PointerEvent) => {
    if (pan && event.pointerId === pan.pointerId) {
      const distance = event.clientX - pan.startX;
      if (!pan.moved && Math.abs(distance) < DRAG_THRESHOLD) return;
      if (!pan.moved) list.classList.add("tabs-panning");
      pan.moved = true;
      list.scrollLeft = pan.startScroll - distance;
      return;
    }
    if (!reorder || event.pointerId !== reorder.pointerId) return;
    if (!reorder.started) {
      if (Math.hypot(event.clientX - reorder.startX, event.clientY - reorder.startY) < DRAG_THRESHOLD) return;
      reorder.started = true;
      capture(event.pointerId);
      reorder.source.classList.add("tab-dragging");
      list.classList.add("tabs-reordering");
    }
    const bounds = list.getBoundingClientRect();
    if (options.onDetach && options.canDetach?.() !== false && event.clientY > bounds.bottom + DETACH_DISTANCE) {
      setDropTarget(undefined);
      showGhost(event);
      return;
    }
    hideGhost();
    if (event.clientX < bounds.left + EDGE_SCROLL_ZONE) list.scrollLeft -= EDGE_SCROLL_STEP;
    else if (event.clientX > bounds.right - EDGE_SCROLL_ZONE) list.scrollLeft += EDGE_SCROLL_STEP;
    const y = Math.min(Math.max(event.clientY, bounds.top + 1), bounds.bottom - 1);
    const target = tabAt(event.clientX, y);
    setDropTarget(target && list.contains(target) && target !== reorder.source ? target : undefined);
  };

  const pointerUp = (event: PointerEvent) => {
    if (pan && event.pointerId === pan.pointerId && event.button === 2) endPan();
    else if (reorder && event.pointerId === reorder.pointerId) endReorder(true, event);
  };

  const pointerCancel = () => {
    endReorder(false);
    if (pan) {
      pendingContextMenu = undefined;
      endPan();
    }
  };

  const contextMenu = (event: MouseEvent) => {
    if (replayingContextMenu) return;
    if (pan && !pan.moved && !pendingContextMenu) {
      event.preventDefault();
      event.stopPropagation();
      pendingContextMenu = { target: event.target!, clientX: event.clientX, clientY: event.clientY };
      return;
    }
    if (swallowContextMenu || pan?.moved) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const keyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && reorder?.started) endReorder(false);
  };

  list.addEventListener("pointerdown", pointerDown);
  list.addEventListener("pointermove", pointerMove);
  list.addEventListener("pointerup", pointerUp);
  list.addEventListener("pointercancel", pointerCancel);
  list.addEventListener("lostpointercapture", pointerCancel);
  list.addEventListener("contextmenu", contextMenu, { capture: true });
  window.addEventListener("keydown", keyDown);
  return () => {
    list.removeEventListener("pointerdown", pointerDown);
    list.removeEventListener("pointermove", pointerMove);
    list.removeEventListener("pointerup", pointerUp);
    list.removeEventListener("pointercancel", pointerCancel);
    list.removeEventListener("lostpointercapture", pointerCancel);
    list.removeEventListener("contextmenu", contextMenu, { capture: true });
    window.removeEventListener("keydown", keyDown);
  };
}
