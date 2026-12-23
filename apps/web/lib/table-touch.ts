type Cell = { row: number; col: number };
type Gesture = {
  start: HTMLTableCellElement;
  origin: Cell;
  end: Cell;
  x: number;
  y: number;
  held: boolean;
  dragging: boolean;
  scrolling: boolean;
  picking: boolean;
};

export function edgeSpeed(point: number, min: number, max: number) {
  const band = Math.min(36, (max - min) / 3);
  if (band <= 0) return 0;
  const depth = Math.max(0, band - Math.min(point - min, max - point));
  return (
    Math.sign(point - (min + max) / 2) * Math.min(12, Math.ceil(depth / 3))
  );
}
const position = (td: HTMLTableCellElement) => ({
  row: (td.parentElement as HTMLTableRowElement).sectionRowIndex,
  col: td.cellIndex - 1,
});

// Touch events continue targeting the initial cell even when the browser
// cancels pointer events to take over scrolling. Only claim moves after a hold.
export function bindTableTouch(
  grid: HTMLTableElement,
  vertical: HTMLElement,
  handle: (
    phase: "tap" | "hold" | "move" | "end" | "cancel",
    gesture: Gesture,
  ) => void,
) {
  const horizontal = grid.closest<HTMLElement>(".cm-smart-table")!;
  let gesture: Gesture | undefined;
  let timer: number | undefined;
  let frame = 0;
  function reset() {
    window.clearTimeout(timer);
    cancelAnimationFrame(frame);
    frame = 0;
    gesture = undefined;
  }
  function cancel() {
    if (gesture?.held) handle("cancel", gesture);
    reset();
  }
  function track() {
    frame = 0;
    const g = gesture;
    if (!g?.held) return;
    const pane = vertical.getBoundingClientRect();
    const box = horizontal.getBoundingClientRect();
    const body = grid.tBodies[0];
    const bounds = body.getBoundingClientRect();
    const first = body.rows[g.picking ? 1 : 0].cells[1].getBoundingClientRect();
    const left = Math.max(box.left, first.left),
      right = Math.min(box.right, bounds.right);
    const top = Math.max(pane.top, first.top),
      bottom = Math.min(pane.bottom, bounds.bottom);
    const x = Math.min(right - 2, Math.max(left + 2, g.x));
    const y = Math.min(bottom - 2, Math.max(top + 2, g.y));
    const td = grid.ownerDocument.elementFromPoint(x, y)?.closest("td");
    if (td && td.closest("table") === grid) {
      const cell = position(td);
      if (
        (!g.picking || cell.row > 0) &&
        (cell.row !== g.end.row || cell.col !== g.end.col)
      ) {
        g.end = cell;
        handle("move", g);
      }
    }
    const beforeX = horizontal.scrollLeft,
      beforeY = vertical.scrollTop;
    horizontal.scrollLeft += edgeSpeed(g.x, box.left, box.right);
    const dy = edgeSpeed(g.y, pane.top, pane.bottom);
    if (dy < 0 ? first.top < pane.top : bounds.bottom > pane.bottom)
      vertical.scrollTop += dy;
    if (beforeX !== horizontal.scrollLeft || beforeY !== vertical.scrollTop)
      frame = requestAnimationFrame(track);
  }
  function start(e: TouchEvent) {
    cancel();
    if (e.touches.length !== 1 || !(e.target instanceof Element)) return;
    const td = e.target.closest("td");
    if (
      !td ||
      td.dataset.editing === "true" ||
      e.target.closest('a,[data-slot="checkbox"]')
    )
      return;
    const touch = e.touches[0],
      origin = position(td);
    const g: Gesture = {
      start: td,
      origin,
      end: origin,
      x: touch.clientX,
      y: touch.clientY,
      held: false,
      dragging: false,
      scrolling: false,
      picking: td.dataset.reference === "true",
    };
    gesture = g;
    timer = window.setTimeout(() => {
      g.held = true;
      handle("hold", g);
    }, 300);
  }
  function move(e: TouchEvent) {
    const g = gesture;
    if (!g || g.scrolling) return;
    if (e.touches.length !== 1) return cancel();
    const { clientX: x, clientY: y } = e.touches[0];
    if (!g.held) {
      if (Math.hypot(x - g.x, y - g.y) > 7 || !e.cancelable) {
        window.clearTimeout(timer);
        g.scrolling = true;
      }
      return;
    }
    if (!e.cancelable) return cancel();
    e.preventDefault();
    if (!g.dragging) {
      if (Math.hypot(x - g.x, y - g.y) <= 7) return;
      g.dragging = true;
      handle("move", g);
    }
    g.x = x;
    g.y = y;
    cancelAnimationFrame(frame);
    track();
  }
  function end(e: TouchEvent) {
    const g = gesture;
    if (!g) return;
    reset();
    if (g.scrolling) return;
    if (e.cancelable) e.preventDefault();
    handle(g.held ? "end" : "tap", g);
  }
  function context(e: Event) {
    if (gesture) e.preventDefault();
  }
  grid.addEventListener("touchstart", start, { passive: true });
  grid.addEventListener("touchmove", move, { passive: false });
  grid.addEventListener("touchend", end, { passive: false });
  grid.addEventListener("touchcancel", cancel);
  grid.addEventListener("contextmenu", context);
  return () => {
    reset();
    grid.removeEventListener("touchstart", start);
    grid.removeEventListener("touchmove", move);
    grid.removeEventListener("touchend", end);
    grid.removeEventListener("touchcancel", cancel);
    grid.removeEventListener("contextmenu", context);
  };
}
