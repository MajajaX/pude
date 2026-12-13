import { onCleanup } from "solid-js";

export function revealSelectedTab(list: HTMLElement) {
  const frame = requestAnimationFrame(() => {
    list.querySelector('[role="tab"][aria-selected="true"]')?.parentElement?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
  });
  onCleanup(() => cancelAnimationFrame(frame));
}

export function scrollTabs(event: WheelEvent & { currentTarget: HTMLElement }) {
  const list = event.currentTarget;
  if (event.ctrlKey || event.metaKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
  if (list.scrollWidth <= list.clientWidth) return;

  event.preventDefault();
  const unit =
    event.deltaMode === WheelEvent.DOM_DELTA_PAGE
      ? list.clientWidth
      : event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? 16
        : 1;
  list.scrollLeft += event.deltaY * unit;
}
