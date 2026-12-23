import {
  DndContext,
  PointerSensor,
  closestCenter,
  DragOverlay,
  KeyboardSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  horizontalListSortingStrategy,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { isolateHistory } from "@codemirror/commands";
import {
  runScopeHandlers,
  WidgetType,
  type EditorView,
} from "@codemirror/view";
import {
  Add01Icon,
  Copy01Icon,
  ClipboardPasteIcon,
  ScissorIcon,
  SortByDown01Icon,
  SortByUp01Icon,
  ArrowDown01Icon,
  Delete02Icon,
  CheckmarkSquare01Icon,
  MoreHorizontalIcon,
  Move01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  useSyncExternalStore,
  useEffectEvent,
  useLayoutEffect,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { anchorAt } from "@/lib/annotations";
import { commentApi } from "./comment-editor";
import { mentionPeople, renderMentions } from "./mentions";
import { useTableCompletions } from "./table-completions";
import { toast } from "sonner";
import { tableCut } from "./table-cut";
import { copyText } from "@/lib/clipboard";
import { DropdownMenu, DropdownMenuContent } from "./ui/dropdown-menu";
import {
  ActionContextMenu,
  ActionMenuItems,
  type MenuAction,
} from "@/components/action-context-menu";
import type { EditorState } from "@codemirror/state";
import { Input } from "@/components/ui/input";
import {
  clearCells,
  rangeText,
  tablePaste,
  noteTables,
  tableChanges,
  titleError,
  type NoteTables,
  type NoteTable,
} from "@/lib/note-tables";
import { bindTableTouch } from "@/lib/table-touch";
import { sheetPrefix, columnName } from "@/lib/table-formulas";
import {
  canCheckColumn,
  setChecked,
  toggleCheckboxColumn,
  moveTable,
  type Axis,
  type TableEdit,
  sortTable,
  cellSelection,
  resizeTable,
  type TableData,
} from "@/lib/smart-table";

const address = (r: number, c: number) => columnName(c) + (r || " header");

function selectCellText(cell: HTMLTableCellElement) {
  const editor = cell.querySelector("textarea");
  if (!editor) return;
  // Focus swaps a calculated value for its formula before we select the text.
  flushSync(() => editor.focus());
  editor.select();
}

type RenderCell = (raw: string, parent: HTMLElement) => void;
function CellPreview({
  raw,
  renderCell,
}: {
  raw: string;
  renderCell: RenderCell;
}) {
  const mount = useMemo(
    () => (node: HTMLDivElement | null) => {
      if (!node) return;
      node.replaceChildren();
      renderCell(raw, node);
    },
    [raw, renderCell],
  );
  return <div ref={mount} className="cm-table-preview" />;
}

type Move = { axis: Axis; from: number; table: TableData };

function MoveHeader({
  axis,
  index,
  source,
  finish,
}: {
  axis: Axis;
  index: number;
  source: boolean;
  finish: (to: number) => void;
}) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    node,
    isDragging,
  } = useSortable({
    id: String(index),
    disabled: { draggable: !source, droppable: false },
    transition: { duration: 180, easing: "ease-out" },
  });
  // Each header is one sortable item. Share its displacement with the
  // corresponding cells without registering duplicate sortable IDs.
  const translate = CSS.Translate.toString(transform);
  useLayoutEffect(() => {
    const table = node.current?.closest("table");
    if (!table) return;
    const key = "--table-shift-" + index;
    table.style.setProperty(key, translate ?? "none");
    table.style.setProperty(key + "-transition", transition ?? "none");
    return () => {
      table.style.removeProperty(key);
      table.style.removeProperty(key + "-transition");
    };
  }, [node, index, translate, transition]);
  const row = axis === "row";
  const name = row ? index : columnName(index);
  const label = (row ? "row " : "column ") + name;

  return (
    <th
      scope={row ? "row" : "col"}
      ref={setNodeRef}
      style={{ transform: translate, transition, opacity: isDragging ? 0 : 1 }}
      data-move-header=""
    >
      <Button
        ref={setActivatorNodeRef}
        variant="ghost"
        type="button"
        {...(source ? { ...attributes, ...listeners } : {})}
        aria-label={source ? "Drag " + label : "Move to " + label}
        title={source ? "Drag to move or click to cancel" : "Move to " + label}
        className={
          source
            ? "touch-none cursor-grab active:cursor-grabbing"
            : "cursor-pointer"
        }
        onClick={() => finish(index)}
      >
        {source ? <HugeiconsIcon icon={Move01Icon} /> : name}
      </Button>
    </th>
  );
}

type GhostCell = {
  width: number;
  height: number;
  text: string;
  header: boolean;
  align: React.CSSProperties["textAlign"];
};

function measureGhost(
  grid: HTMLTableElement,
  { axis, from }: Move,
  values: string[][],
): GhostCell[] {
  const row = axis === "row";
  const cells = row
    ? Array.from(grid.rows[from + 1].cells)
    : Array.from(grid.rows, (line) => line.cells[from + 1]);
  return cells.map((cell, i) => {
    const { width, height } = cell.getBoundingClientRect();
    return {
      width,
      height,
      header: i === 0 || (!row && i === 1),
      text:
        i === 0
          ? row
            ? String(from)
            : columnName(from)
          : cell.querySelector(".cm-table-preview")?.textContent ||
            (row ? values[from][i - 1] : values[i - 1][from]),
      align: cell.style.textAlign as React.CSSProperties["textAlign"],
    };
  });
}

function TableTitle({
  sheet,
  book,
  rename,
}: {
  sheet: NoteTable;
  book: NoteTables;
  rename: (name: string) => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const name = text?.trim() ?? sheet.name;
  const error =
    titleError(name) ||
    (book.sheets.some(
      (s) => s !== sheet && s.name.toUpperCase() === name.toUpperCase(),
    )
      ? "That name is already in use."
      : "");
  function commit() {
    if (!error && name !== sheet.name) rename(name);
    setText(null);
  }
  return (
    <div className="cm-table-title">
      {text === null ? (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          title="Rename table"
          onClick={() => setText(sheet.name)}
        >
          {sheet.name}
        </Button>
      ) : (
        <>
          <Input
            autoFocus
            aria-label="Table name"
            value={text}
            aria-invalid={!!error}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Escape") {
                e.preventDefault();
                setText(null);
              }
              if (e.key === "Enter") {
                e.preventDefault();
                if (!error) commit();
              }
            }}
          />
          {error && <span role="alert">{error}</span>}
        </>
      )}
    </div>
  );
}

// Each CodeMirror widget has its own React root. Share the active formula
// only among tables belonging to this editor instance.
const activeFormulas = new WeakMap<EditorView, HTMLTableElement>();
const formulaChanged = "backtick-formula-change";
const pickReference = "backtick-pick-reference";
function useExternalFormula(
  view: EditorView,
  grid: React.RefObject<HTMLTableElement | null>,
  editing: boolean,
) {
  const [external, setExternal] = useState<HTMLTableElement | null>(null);
  useLayoutEffect(() => {
    const update = () => {
      const active = activeFormulas.get(view);
      setExternal(active && active !== grid.current ? active : null);
    };
    update();
    view.dom.addEventListener(formulaChanged, update);
    return () => view.dom.removeEventListener(formulaChanged, update);
  }, [grid, view]);
  useLayoutEffect(() => {
    const node = grid.current;
    if (!editing || !node) return;
    activeFormulas.set(view, node);
    view.dom.dispatchEvent(new Event(formulaChanged));
    return () => {
      if (activeFormulas.get(view) === node) {
        activeFormulas.delete(view);
        view.dom.dispatchEvent(new Event(formulaChanged));
      }
    };
  }, [editing, grid, view]);
  return external;
}

function SmartTable({
  sheet,
  book,
  rename,
  save,
  exitTable,
  view,
  renderCell,
}: {
  renderCell: RenderCell;
  exitTable: () => void;
  view: EditorView;
  sheet: NoteTable;
  book: NoteTables;
  rename: (name: string) => void;
  save: (next: TableData, typing?: boolean, edit?: TableEdit) => void;
}) {
  const table = sheet.data;
  const people = view.state.facet(mentionPeople)[0];
  const renderPreview = useMemo(() => {
    if (!people?.length) return renderCell;
    const directory = new Map(
      people.map((person) => [person.email.toLowerCase(), person]),
    );
    return (raw: string, parent: HTMLElement) => {
      renderCell(raw, parent);
      if (raw.includes("@(")) renderMentions(parent, directory);
    };
  }, [people, renderCell]);
  const grid = useRef<HTMLTableElement>(null);
  const [pending, setPending] = useState<Move | null>(null);
  const moving = pending?.table === table ? pending : null;
  const [ghost, setGhost] = useState<GhostCell[] | null>(null);
  const items = useMemo(
    () =>
      moving
        ? moving.axis === "row"
          ? table.rows.slice(1).map((_, i) => String(i + 1))
          : table.separators.map((_, i) => String(i))
        : [],
    [moving, table],
  );
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  useEffect(() => {
    if (!moving) return;
    const node = grid.current;
    const cancel = () => {
      setPending(null);
      setGhost(null);
    };
    const outside = (e: PointerEvent) => {
      if (!(
        e.target instanceof Element &&
        node?.contains(e.target) &&
        e.target.closest("[data-move-header]")
      ))
        cancel();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancel();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape, true);
    };
  }, [moving]);
  const [selected, setSelected] = useState({ row: 0, col: 0 });
  const [extent, setExtent] = useState<typeof selected | null>(null);
  const dragId = useRef<number | null>(null);
  const [referenceStart, setReferenceStart] = useState<typeof selected | null>(
    null,
  );
  const pickedOnRelease = useRef(false);
  const lastTap = useRef({ id: "", time: 0 });
  function select(cell: typeof selected) {
    setSelected(cell);
    setExtent(cell);
  }
  const [draft, setDraft] = useState<{ id: string; text: string } | null>(null);
  const [now, setNow] = useState(() => new Date());
  const { rows, separators } = table;
  const row = Math.min(selected.row, rows.length - 1);
  const col = Math.min(selected.col, separators.length - 1);
  const values = book.valuesAt(sheet.index, now);
  const ticking = book.ticking;
  const external = useExternalFormula(
    view,
    grid,
    !!draft?.text.startsWith("="),
  );
  function changeCell(r: number, c: number, text: string) {
    setDraft({ id: address(r, c), text });
    const next = rows.slice();
    next[r] = rows[r].slice();
    next[r][c] = text;
    save({ ...table, rows: next }, true);
  }
  const completions = useTableCompletions(view, changeCell);
  const comments = view.state.facet(commentApi)[0];
  function offerComment(input: HTMLTextAreaElement, r: number, c: number) {
    if (!comments || input !== document.activeElement) return;
    if (input.selectionStart === input.selectionEnd)
      return comments.dismissOffer();
    const range = cellSelection(
      sheet.source,
      r,
      c,
      input.value,
      input.selectionStart,
      input.selectionEnd,
    );
    if (!range) return comments.dismissOffer();
    // The in-flow copy wraps exactly like the textarea, whose own selection
    // has no DOM range for the popup to measure.
    const mirror = input.nextElementSibling?.firstChild;
    const selection = input.ownerDocument.createRange();
    if (mirror?.textContent === input.value) {
      selection.setStart(mirror, input.selectionStart);
      selection.setEnd(mirror, input.selectionEnd);
    }
    comments.offer(
      anchorAt(
        view.state.doc.toString(),
        sheet.from + range.from,
        sheet.from + range.to,
      ),
      () => {
        if (!input.isConnected) return null;
        return selection.collapsed
          ? input.getBoundingClientRect()
          : selection.getBoundingClientRect();
      },
    );
  }
  const selectedText = useEffectEvent(() => {
    const input = grid.current?.ownerDocument.activeElement;
    if (input instanceof HTMLTextAreaElement && grid.current?.contains(input))
      offerComment(input, row, col);
  });
  const editingCell = draft?.id;
  useLayoutEffect(() => {
    const doc = grid.current?.ownerDocument;
    if (!doc || !editingCell || !comments) return;
    doc.addEventListener("selectionchange", selectedText);
    return () => doc.removeEventListener("selectionchange", selectedText);
  }, [editingCell, comments]);
  function insertReference(id: string) {
    const input =
      grid.current?.rows[row + 1]?.cells[col + 1]?.querySelector("textarea");
    if (!input || !input.value.startsWith("=")) return;
    // Native range replacement preserves the suffix and places the caret
    // immediately after the address, even when replacing a selection.
    input.setRangeText(id, input.selectionStart, input.selectionEnd, "end");
    changeCell(row, col, input.value);
  }
  function pickCell(id: string) {
    if (external) {
      external.dispatchEvent(
        new CustomEvent(pickReference, {
          detail: sheetPrefix(sheet.name) + id,
        }),
      );
    } else insertReference(id);
  }
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [ticking]);
  const anchor = referenceStart ?? selected;
  const top = Math.min(anchor.row, extent?.row ?? row),
    bottom = Math.min(
      rows.length - 1,
      Math.max(anchor.row, extent?.row ?? row),
    );
  const left = Math.min(anchor.col, extent?.col ?? col),
    right = Math.min(
      separators.length - 1,
      Math.max(anchor.col, extent?.col ?? col),
    );

  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    column: number;
  } | null>(null);
  const menuOpen = useRef(false);
  function closeMenu() {
    menuOpen.current = false;
    setMenu(null);
  }
  function openMenu(x: number, y: number, column: number) {
    menuOpen.current = true;
    setMenu({ x, y, column });
  }
  const clipboard = view.plugin(tableCut)!;
  const cut = useSyncExternalStore(clipboard.subscribe, clipboard.get);
  const border = cut?.sheet.from === sheet.from ? cut.range : undefined;
  const range = { top, bottom, left, right };
  function clearRange() {
    save(clearCells(table, range));
  }
  async function copyRange(move: boolean) {
    const text = rangeText(table, range);
    clipboard.set();
    if (!(await copyText(text))) {
      toast.error("Could not copy to the clipboard.");
      return;
    }
    if (move && noteTables(view.state) === book)
      clipboard.set({ sheet, range, text });
  }
  function pasteRange(
    text: string,
    snapshot = view.scrollSnapshot(),
    editing?: { row: number; col: number },
  ) {
    if (view.state.readOnly || noteTables(view.state) !== book) return;
    const target = editing
      ? {
          top: editing.row,
          bottom: editing.row,
          left: editing.col,
          right: editing.col,
        }
      : range;
    const result = tablePaste(book, sheet, target, text, clipboard.get());
    if (!result) return;
    clipboard.set();
    if (editing) {
      const { row, col } = editing;
      setDraft({ id: address(row, col), text: result.next.rows[row][col] });
    }
    const changes = view.state.changes(result.changes);
    if (changes.empty) return;
    // The editor selection may still be at the start of the note. Anchor the
    // viewport to the visible block instead, including edits above this table.
    view.dispatch({
      changes,
      effects: snapshot.map(changes),
      userEvent: "input.paste",
      annotations: isolateHistory.of("full"),
    });
  }
  async function readClipboard(snapshot = view.scrollSnapshot()) {
    try {
      pasteRange(await navigator.clipboard.readText(), snapshot);
    } catch {
      toast.error("Allow clipboard access or use the paste shortcut.");
    }
  }
  function sortAction(column: number, first: number, last: number): MenuAction {
    return {
      label: "Sort",
      icon: SortByUp01Icon,
      disabled: last <= Math.max(first, 1),
      submenu: ([1, -1] as const).map((direction) => ({
        label:
          (direction === 1 ? "Ascending" : "Descending") +
          " by " +
          columnName(column),
        icon: direction === 1 ? SortByUp01Icon : SortByDown01Icon,
        onSelect: () => {
          const { next, edit } = sortTable(
            table,
            values,
            column,
            first,
            last,
            direction,
            sheet.name,
          );
          save(next, false, edit);
        },
      })),
    };
  }
  function cellAtPointer(event: React.PointerEvent<HTMLTableElement>) {
    const td = event.currentTarget.ownerDocument
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest("td");
    if (!td || td.closest("table") !== grid.current) return null;
    const row = (td.parentElement as HTMLTableRowElement).sectionRowIndex;
    if (referenceStart && row === 0) return null;
    return { row, col: td.cellIndex - 1 };
  }
  function endSelection(event: React.PointerEvent<HTMLTableElement>) {
    if (event.pointerId !== dragId.current) return;
    dragId.current = null;
    if (!referenceStart) return;
    setReferenceStart(null);
    setExtent(draft ? selected : null);
    if (event.type !== "pointerup" || (!draft && !external)) return;
    const end = cellAtPointer(event) ?? extent ?? referenceStart;
    // Pointer capture also delivers a click after release. Insert only once.
    pickedOnRelease.current = true;
    pickRange(referenceStart, end);
  }
  function pickRange(referenceStart: typeof selected, end: typeof selected) {
    const first = address(
      Math.min(referenceStart.row, end.row),
      Math.min(referenceStart.col, end.col),
    );
    const last = address(
      Math.max(referenceStart.row, end.row),
      Math.max(referenceStart.col, end.col),
    );
    pickCell(first === last ? first : first + ":" + last);
  }
  const handleTouch = useEffectEvent<Parameters<typeof bindTableTouch>[2]>(
    (phase, g) => {
      if (phase === "move") {
        if (menuOpen.current) {
          closeMenu();
          g.start.focus({ preventScroll: true });
          setSelected(g.origin);
        }
        setExtent(g.end);
        return;
      }
      if (phase === "cancel" || phase === "end") {
        if (g.picking) {
          setReferenceStart(null);
          setExtent(draft ? selected : null);
          if (phase === "end") pickRange(g.origin, g.end);
        }
        return;
      }
      const id = address(g.origin.row, g.origin.col);
      const previous = lastTap.current;
      lastTap.current = { id: "", time: 0 };
      if (g.picking) {
        if (phase === "tap") pickCell(id);
        else {
          setReferenceStart(g.origin);
          setExtent(g.origin);
        }
        return;
      }
      if (
        phase === "hold" &&
        g.start.getAttribute("aria-selected") === "true"
      ) {
        openMenu(g.x, g.y, g.origin.col);
        return;
      }
      g.start.focus({ preventScroll: true });
      select(g.origin);
      if (phase === "tap") {
        const time = performance.now();
        if (previous.id === id && time - previous.time < 400)
          selectCellText(g.start);
        else lastTap.current = { id, time };
      }
    },
  );
  useEffect(() => {
    if (grid.current)
      return bindTableTouch(grid.current, view.scrollDOM, handleTouch);
  }, [view]);
  function focus(r: number, c: number) {
    grid.current?.rows[r + 1]?.cells[c + 1]?.focus();
  }
  function rangeKey(
    event: React.KeyboardEvent<HTMLTableCellElement>,
    r: number,
    c: number,
  ) {
    if (
      event.target !== event.currentTarget &&
      !(event.target as Element).closest('[data-slot="checkbox"]')
    )
      return;
    const key = event.key;
    const editor = event.currentTarget.querySelector("textarea");
    if (event.ctrlKey || event.metaKey) {
      const command = key.toLowerCase();
      if (command === "x" || command === "c") {
        event.preventDefault();
        void copyRange(command === "x");
        return;
      }
      if (command === "v") {
        // A non-editable cell can route paste to the document instead of the
        // focused td. Prefer the trusted event so paste works without permission.
        const cell = event.currentTarget;
        const doc = cell.ownerDocument;
        const snapshot = view.scrollSnapshot();
        const paste = (e: ClipboardEvent) => {
          if (!e.clipboardData || !cell.isConnected) return;
          window.clearTimeout(timer);
          e.preventDefault();
          e.stopPropagation();
          if (!cell.contains(doc.activeElement))
            cell.focus({ preventScroll: true });
          pasteRange(e.clipboardData.getData("text/plain"), snapshot);
        };
        doc.addEventListener("paste", paste, { capture: true, once: true });
        const timer = window.setTimeout(() => {
          doc.removeEventListener("paste", paste, true);
          if (cell.contains(doc.activeElement)) void readClipboard(snapshot);
        }, 100);
        return;
      }
      if (
        ["z", "y"].includes(key.toLowerCase()) &&
        runScopeHandlers(view, event.nativeEvent, "editor")
      )
        event.preventDefault();
      return;
    }
    if (event.altKey) return;
    if (
      !editor &&
      (key === " " || key === "Enter" || key.toLowerCase() === "x")
    ) {
      save(setChecked(table, r, c, rows[r][c] !== "x"));
    } else if (key === "Enter" || key === "F2") editor?.focus();
    else if (key === "Escape") event.currentTarget.blur();
    else if (key === "Backspace" || key === "Delete") {
      clearRange();
    } else if (key.startsWith("Arrow")) {
      const base = event.shiftKey && extent ? extent : { row: r, col: c };
      const y = Math.max(
        0,
        Math.min(
          rows.length - 1,
          base.row + Number(key === "ArrowDown") - Number(key === "ArrowUp"),
        ),
      );
      const x = Math.max(
        0,
        Math.min(
          separators.length - 1,
          base.col + Number(key === "ArrowRight") - Number(key === "ArrowLeft"),
        ),
      );
      if (event.shiftKey) setExtent({ row: y, col: x });
      else focus(y, x);
    } else if (editor && key.length === 1 && !event.nativeEvent.isComposing) {
      editor?.focus();
      changeCell(r, c, key);
      completions.update(editor, r, c, key, 1);
    } else return;
    event.preventDefault();
  }
  useLayoutEffect(() => {
    const node = grid.current;
    if (!node || !draft?.text.startsWith("=")) return;
    const pick = (event: Event) =>
      insertReference((event as CustomEvent<string>).detail);
    node.addEventListener(pickReference, pick);
    return () => node.removeEventListener(pickReference, pick);
  });
  function resize(axis: "row" | "col", index: number, delta: 1 | -1) {
    const next = resizeTable(table, axis, index, delta, {
      name: sheet.name,
      local: true,
    });
    setDraft(null);
    save(next, false, { axis, index, delta });
    const r = Math.min(axis === "row" ? index : row, next.rows.length - 1);
    const c = Math.min(
      axis === "col" ? index : col,
      next.separators.length - 1,
    );
    select({ row: r, col: c });
    requestAnimationFrame(() => focus(r, c));
  }
  function finishMove(to: number | null) {
    setPending(null);
    setGhost(null);
    if (!moving || to === null || to === moving.from) return;
    const { axis, from } = moving;
    save(
      moveTable(table, axis, from, to, { name: sheet.name, local: true }),
      false,
      { axis, from, to },
    );
    select(axis === "row" ? { row: to, col } : { row, col: to });
  }
  function header(axis: "row" | "col", index: number) {
    if (moving?.axis === axis)
      return (
        <MoveHeader
          key={index}
          axis={axis}
          index={index}
          source={moving.from === index}
          finish={finishMove}
        />
      );
    const isRow = axis === "row";
    const label = isRow ? "row" : "column";
    const name = isRow ? index : columnName(index);
    return (
      <ActionContextMenu
        key={index}
        trigger={
          <th
            scope={isRow ? "row" : "col"}
            data-selected={
              !!extent &&
              (isRow
                ? index >= top && index <= bottom
                : index >= left && index <= right)
            }
          />
        }
        actions={[
          {
            label: isRow ? "Insert row above" : "Insert column left",
            icon: Add01Icon,
            onSelect: () => resize(axis, index, 1),
          },
          {
            label: isRow ? "Insert row below" : "Insert column right",
            icon: Add01Icon,
            onSelect: () => resize(axis, index + 1, 1),
          },
          ...(!isRow
            ? [
                {
                  label: table.checkboxes[index]
                    ? "Convert to text"
                    : "Convert to checkboxes",
                  icon: CheckmarkSquare01Icon,
                  disabled:
                    !table.checkboxes[index] && !canCheckColumn(table, index),
                  onSelect: () => save(toggleCheckboxColumn(table, index)),
                },
                sortAction(index, 1, rows.length - 1),
              ]
            : []),
          {
            label: "Move",
            icon: Move01Icon,
            disabled: isRow ? rows.length < 3 : separators.length < 2,
            onSelect: () => {
              setDraft(null);
              setGhost(null);
              setPending({ axis, from: index, table });
              requestAnimationFrame(() =>
                grid.current
                  ?.querySelector<HTMLButtonElement>('[aria-label^="Drag "]')
                  ?.focus({ preventScroll: true }),
              );
            },
          },
          {
            label: "Delete " + label,
            icon: Delete02Icon,
            destructive: true,
            separatorBefore: true,
            disabled: !isRow && separators.length === 1,
            onSelect: () => resize(axis, index, -1),
          },
        ]}
      >
        <Button
          variant="ghost"
          type="button"
          aria-label={label + " " + name}
          aria-haspopup="menu"
          onClick={(event) => {
            // A tap or keyboard activation opens the same menu as a right click.
            const target = event.currentTarget;
            const bounds = target.getBoundingClientRect();
            target.dispatchEvent(
              new MouseEvent("contextmenu", {
                bubbles: true,
                cancelable: true,
                button: 2,
                clientX: bounds.left + Math.min(bounds.width / 2, 24),
                clientY: bounds.bottom,
              }),
            );
          }}
        >
          {name}
        </Button>
      </ActionContextMenu>
    );
  }
  return (
    <div className="cm-table-frame">
      {completions.popup}
      {menu && (
        <DropdownMenu
          open
          modal={false}
          onOpenChange={(open) => {
            if (!open) {
              closeMenu();
              grid.current?.rows[row + 1]?.cells[col + 1]?.focus({
                preventScroll: true,
              });
              setExtent(extent);
            }
          }}
        >
          <DropdownMenuContent
            className="w-44"
            finalFocus={false}
            anchor={{
              getBoundingClientRect: () => new DOMRect(menu.x, menu.y, 0, 0),
            }}
          >
            <ActionMenuItems
              actions={[
                {
                  label: "Cut",
                  icon: ScissorIcon,
                  onSelect: () => void copyRange(true),
                },
                {
                  label: "Copy",
                  icon: Copy01Icon,
                  onSelect: () => void copyRange(false),
                },
                {
                  label: "Paste",
                  icon: ClipboardPasteIcon,
                  onSelect: () => void readClipboard(),
                },
                ...(top !== bottom || left !== right
                  ? [sortAction(menu.column, top, bottom)]
                  : []),
              ]}
            />
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <TableTitle sheet={sheet} book={book} rename={rename} />
      <div className="overflow-hidden rounded-lg border border-[var(--rich-rule)]">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[
            ({ transform }) =>
              moving?.axis === "row"
                ? { ...transform, x: 0 }
                : { ...transform, y: 0 },
          ]}
          onDragStart={() => {
            if (moving && grid.current)
              setGhost(measureGhost(grid.current, moving, values));
          }}
          onDragEnd={({ over }) => finishMove(over ? Number(over.id) : null)}
          onDragCancel={() => finishMove(null)}
        >
          <SortableContext
            items={items}
            strategy={
              moving?.axis === "row"
                ? verticalListSortingStrategy
                : horizontalListSortingStrategy
            }
          >
            <table
              ref={grid}
              aria-label="Editable Markdown table"
              onBlur={(event) => {
                if (
                  !menuOpen.current &&
                  !event.currentTarget.contains(event.relatedTarget)
                )
                  setExtent(null);
              }}
              onPointerMove={(event) => {
                if (event.pointerId !== dragId.current || !(event.buttons & 1))
                  return;
                const cell = cellAtPointer(event);
                if (!cell) return;
                setExtent((old) =>
                  old?.row === cell.row && old.col === cell.col ? old : cell,
                );
              }}
              onPointerUp={endSelection}
              onPointerCancel={endSelection}
              onLostPointerCapture={endSelection}
            >
              <thead>
                <tr>
                  <th>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      title="Continue below table"
                      aria-label="Continue below table"
                      onClick={exitTable}
                    >
                      <HugeiconsIcon icon={ArrowDown01Icon} />
                    </Button>
                  </th>
                  {separators.map((_, c) => header("col", c))}
                </tr>
              </thead>
              <tbody>
                {rows.map((line, r) => (
                  <tr key={r}>
                    {r === 0 ? <th scope="row">#</th> : header("row", r)}
                    {line.map((raw, c) => {
                      const id = address(r, c);
                      const moveIndex = moving?.axis === "row" ? r : c;
                      const source = moving?.from === moveIndex;
                      const shift =
                        moving && (moving.axis === "col" || r > 0)
                          ? "--table-shift-" + moveIndex
                          : null;
                      const editing = draft?.id === id;
                      const picking =
                        r > 0 &&
                        !editing &&
                        (!!external || !!draft?.text.startsWith("="));
                      const value = values[r][c];
                      const checkbox =
                        r > 0 &&
                        table.checkboxes[c] &&
                        (raw === "x" || (!raw && !value));
                      const align = separators[c];
                      const preview =
                        !editing &&
                        !raw.startsWith("=") &&
                        /[\[*_`~]|:[+\w-]+:|@\(/.test(raw);

                      const text = editing
                        ? draft.text.trim() === raw
                          ? draft.text
                          : raw
                        : value;
                      return (
                        <td
                          key={c}
                          data-move={source ? "source" : undefined}
                          data-cut={
                            border &&
                            r >= border.top &&
                            r <= border.bottom &&
                            c >= border.left &&
                            c <= border.right
                              ? [
                                  r === border.top && "top",
                                  r === border.bottom && "bottom",
                                  c === border.left && "left",
                                  c === border.right && "right",
                                ]
                                  .filter(Boolean)
                                  .join(" ") || undefined
                              : undefined
                          }
                          tabIndex={0}
                          aria-selected={
                            !!extent &&
                            r >= top &&
                            r <= bottom &&
                            c >= left &&
                            c <= right
                          }
                          data-selected={!!extent && row === r && col === c}
                          data-editing={editing}
                          data-reference={picking}
                          onFocus={(event) => {
                            if (event.target === event.currentTarget)
                              select({ row: r, col: c });
                          }}
                          onPointerDown={(event) => {
                            if (
                              event.pointerType === "touch" ||
                              (event.ctrlKey &&
                                event.currentTarget.getAttribute(
                                  "aria-selected",
                                ) === "true") ||
                              event.button !== 0 ||
                              editing ||
                              event.isPrimary === false
                            )
                              return;
                            if (
                              !picking &&
                              (event.target as Element).closest(
                                'a, [data-slot="checkbox"]',
                              )
                            )
                              return;
                            dragId.current = event.pointerId;
                            event.currentTarget.setPointerCapture?.(
                              event.pointerId,
                            );
                            if (picking) {
                              event.preventDefault();
                              pickedOnRelease.current = false;
                              setReferenceStart({ row: r, col: c });
                              setExtent({ row: r, col: c });
                              return;
                            }
                            event.currentTarget.focus({ preventScroll: true });
                            select({ row: r, col: c });
                          }}
                          onMouseDown={(event) => {
                            if (
                              !editing &&
                              (event.button === 0 || event.button === 2) &&
                              !(event.target as Element).closest(
                                'a, [data-slot="checkbox"]',
                              )
                            )
                              event.preventDefault();
                          }}
                          onContextMenu={(event) => {
                            if (
                              editing ||
                              picking ||
                              event.defaultPrevented ||
                              (event.target as Element).closest("a")
                            )
                              return;
                            event.preventDefault();
                            event.stopPropagation();
                            if (
                              event.currentTarget.getAttribute(
                                "aria-selected",
                              ) !== "true"
                            ) {
                              event.currentTarget.focus({
                                preventScroll: true,
                              });
                              select({ row: r, col: c });
                            }
                            openMenu(event.clientX, event.clientY, c);
                          }}
                          onDoubleClick={(event) => {
                            if (editing) return;
                            if (
                              picking ||
                              (event.target as Element).closest("a")
                            )
                              return;
                            event.preventDefault();
                            selectCellText(event.currentTarget);
                          }}
                          onKeyDown={(event) => rangeKey(event, r, c)}
                          onCopy={(event) => {
                            if (editing) return;
                            event.preventDefault();
                            event.stopPropagation();
                            clipboard.set();
                            event.clipboardData.setData(
                              "text/plain",
                              rangeText(table, range),
                            );
                          }}
                          onCut={(event) => {
                            if (editing) return;
                            event.preventDefault();
                            event.stopPropagation();
                            const text = rangeText(table, range);
                            event.clipboardData.setData("text/plain", text);
                            clipboard.set({ sheet, range, text });
                          }}
                          onPaste={(event) => {
                            if (editing) return;
                            event.preventDefault();
                            event.stopPropagation();
                            pasteRange(
                              event.clipboardData.getData("text/plain"),
                            );
                          }}
                          style={{
                            transform: shift
                              ? "var(" + shift + ", none)"
                              : undefined,
                            transition: shift
                              ? "var(" + shift + "-transition, none)"
                              : undefined,
                            opacity: source && ghost ? 0 : undefined,
                            textAlign: align.endsWith(":")
                              ? align.startsWith(":")
                                ? "center"
                                : "right"
                              : align.startsWith(":") || r
                                ? "left"
                                : "center",
                          }}
                          onClick={(event) => {
                            if (picking) {
                              event.preventDefault();
                              event.stopPropagation();
                              if (!pickedOnRelease.current) pickCell(id);
                              pickedOnRelease.current = false;
                              return;
                            }
                            if (
                              editing ||
                              (event.target as Element).closest("a")
                            )
                              return;
                            if (event.detail === 0) event.currentTarget.focus();
                          }}
                        >
                          {checkbox ? (
                            <div className="cm-table-cell cm-table-check">
                              <Checkbox
                                aria-label={id}
                                checked={raw === "x"}
                                onFocus={() => select({ row: r, col: c })}
                                onCheckedChange={(checked) => {
                                  if (!picking)
                                    save(setChecked(table, r, c, checked));
                                }}
                              />
                            </div>
                          ) : (
                            <div className="cm-table-cell">
                              <Textarea
                                tabIndex={-1}
                                aria-label={id}
                                title={raw.startsWith("=") ? raw : undefined}
                                rows={1}
                                autoComplete="off"
                                autoCapitalize="off"
                                spellCheck={false}
                                className="absolute inset-0 size-full min-h-0 resize-none rounded-none border-none bg-transparent p-0 shadow-none focus-visible:ring-0 dark:bg-transparent"
                                value={text}
                                onFocus={() => {
                                  select({ row: r, col: c });
                                  setDraft({ id, text: raw });
                                }}
                                onSelect={(event) =>
                                  offerComment(event.currentTarget, r, c)
                                }
                                onPointerDown={completions.close}
                                onBlur={() => {
                                  setDraft(null);
                                  completions.close();
                                }}
                                onChange={(event) => {
                                  const text = event.target.value.replace(
                                    /[\r\n]+/g,
                                    " ",
                                  );
                                  changeCell(r, c, text);
                                  completions.update(
                                    event.currentTarget,
                                    r,
                                    c,
                                    text,
                                  );
                                }}
                                onPaste={(event) => {
                                  const text =
                                    event.clipboardData.getData("text/plain");
                                  const input = event.currentTarget;
                                  const wholeCell =
                                    input.selectionStart === 0 &&
                                    input.selectionEnd === input.value.length;
                                  if (
                                    !/[\t\n\r]/.test(text) &&
                                    !(
                                      wholeCell &&
                                      clipboard.get()?.text === text
                                    )
                                  )
                                    return;
                                  event.preventDefault();
                                  event.stopPropagation();
                                  pasteRange(text, view.scrollSnapshot(), {
                                    row: r,
                                    col: c,
                                  });
                                }}
                                onKeyDown={(event) => {
                                  if (event.nativeEvent.isComposing) return;
                                  if (completions.keydown(event)) return;
                                  const input = event.currentTarget;
                                  const key = event.key;
                                  if (
                                    (event.ctrlKey || event.metaKey) &&
                                    ["z", "y"].includes(key.toLowerCase())
                                  ) {
                                    if (
                                      runScopeHandlers(
                                        view,
                                        event.nativeEvent,
                                        "editor",
                                      )
                                    )
                                      event.preventDefault();
                                    return;
                                  }
                                  if (
                                    key === "Enter" &&
                                    (event.ctrlKey || event.metaKey)
                                  ) {
                                    event.preventDefault();
                                    exitTable();
                                    return;
                                  }
                                  if (key === "Escape") {
                                    focus(r, c);
                                    return;
                                  }
                                  if (
                                    event.ctrlKey ||
                                    event.metaKey ||
                                    event.altKey
                                  )
                                    return;
                                  let nr = r,
                                    nc = c;
                                  if (key === "Enter")
                                    nr += event.shiftKey ? -1 : 1;
                                  else if (
                                    key === "ArrowDown" &&
                                    input.selectionStart === input.value.length
                                  )
                                    nr++;
                                  else if (
                                    key === "ArrowUp" &&
                                    input.selectionEnd === 0
                                  )
                                    nr--;
                                  else if (
                                    key === "ArrowLeft" &&
                                    input.selectionEnd === 0
                                  )
                                    nc--;
                                  else if (
                                    key === "ArrowRight" &&
                                    input.selectionStart === input.value.length
                                  )
                                    nc++;
                                  else if (key === "Tab") {
                                    // Skip header menus when moving between rows.
                                    if (event.shiftKey && c === 0 && r > 0) {
                                      nr--;
                                      nc = line.length - 1;
                                    } else if (
                                      !event.shiftKey &&
                                      c === line.length - 1
                                    ) {
                                      nr++;
                                      nc = 0;
                                    } else return;
                                  } else return;
                                  event.preventDefault();
                                  if (
                                    nr === rows.length &&
                                    (key === "Tab" || key === "Enter")
                                  ) {
                                    save(
                                      resizeTable(table, "row", nr, 1, {
                                        name: sheet.name,
                                        local: true,
                                      }),
                                      false,
                                      { axis: "row", index: nr, delta: 1 },
                                    );
                                    requestAnimationFrame(() => focus(nr, nc));
                                  } else if (nr >= 0) focus(nr, nc);
                                }}
                              />
                              {preview ? (
                                <CellPreview
                                  raw={raw}
                                  renderCell={renderPreview}
                                />
                              ) : (
                                <div
                                  className="cm-table-measure"
                                  aria-hidden="true"
                                >
                                  {text || " "}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </SortableContext>
          <DragOverlay dropAnimation={null} style={{ pointerEvents: "none" }}>
            {moving && ghost && (
              <div
                aria-hidden="true"
                className="cm-table-ghost"
                data-axis={moving.axis}
              >
                {ghost.map(({ width, height, text, header, align }, i) => (
                  <div
                    key={i}
                    style={{ width, height, textAlign: align }}
                    data-heading={header}
                  >
                    {text}
                  </div>
                ))}
              </div>
            )}
          </DragOverlay>
        </DndContext>
      </div>
      {(["row", "col"] as const).map((axis) => {
        const label = axis === "row" ? "Add row" : "Add column";
        return (
          <Button
            key={axis}
            variant="ghost"
            type="button"
            aria-label={label}
            title={label}
            className="cm-table-edge"
            data-axis={axis}
            onPointerMove={(event) => {
              const edge = event.currentTarget;
              const bounds = edge.getBoundingClientRect();
              const offset =
                axis === "row"
                  ? event.clientX - bounds.left
                  : event.clientY - bounds.top;
              edge.style.setProperty("--edge-offset", offset + "px");
            }}
            onClick={() =>
              resize(axis, axis === "row" ? rows.length : separators.length, 1)
            }
          >
            <span>
              <HugeiconsIcon icon={MoreHorizontalIcon} aria-hidden="true" />
            </span>
          </Button>
        );
      })}
    </div>
  );
}

// Keep the React root and the focused input across CodeMirror transactions.
const roots = new WeakMap<HTMLElement, Root>();
class SmartTableWidget extends WidgetType {
  constructor(
    readonly sheet: NoteTable,
    readonly book: NoteTables,
    readonly renderCell: RenderCell,
  ) {
    super();
  }
  get blockFrom() {
    return this.sheet.blockFrom;
  }
  eq(other: SmartTableWidget) {
    return this.renderCell === other.renderCell && this.sheet === other.sheet;
  }
  ignoreEvent(event: Event) {
    return !(
      event.target instanceof Element &&
      event.target.closest("a.cm-markdoc-link")
    );
  }
  toDOM(view: EditorView) {
    const dom = view.dom.ownerDocument.createElement("div");
    dom.className = "cm-smart-table";
    roots.set(dom, createRoot(dom));
    this.updateDOM(dom, view);
    return dom;
  }
  updateDOM(dom: HTMLElement, view: EditorView) {
    const { sheet, book } = this;
    const { source, from, data: table } = sheet;
    const endOfTable = from + source.length;
    const editable = () =>
      !view.state.readOnly && noteTables(view.state) === book;
    const exitTable = () => {
      if (!editable()) return;
      const after = view.state.sliceDoc(endOfTable, endOfTable + 2);
      const insert = after.startsWith("\n\n")
        ? ""
        : after === "\n"
          ? "\n"
          : "\n\n";
      view.dispatch({
        changes: insert ? { from: endOfTable, insert } : undefined,
        selection: { anchor: endOfTable + 2 },
        scrollIntoView: true,
      });
      view.focus();
    };
    const save = (
      next: TableData,
      typing = false,
      edit?: TableEdit,
      rename?: string,
    ) => {
      if (!editable()) return;
      const changes = tableChanges(book, sheet, next, edit, rename);
      if (!changes.length) return;
      view.dispatch({
        changes,
        userEvent: typing ? "input.type" : "input",
        annotations: typing ? undefined : isolateHistory.of("full"),
      });
    };
    roots
      .get(dom)
      ?.render(
        <SmartTable
          renderCell={this.renderCell}
          view={view}
          book={book}
          sheet={sheet}
          rename={(name) => save(table, false, undefined, name)}
          exitTable={exitTable}
          save={save}
        />,
      );
    return true;
  }
  destroy(dom: HTMLElement) {
    const root = roots.get(dom);
    roots.delete(dom);
    queueMicrotask(() => root?.unmount());
  }
}

export function smartTableWidget(
  state: EditorState,
  from: number,
  renderCell: RenderCell,
) {
  const book = noteTables(state);
  const sheet = book.byPosition.get(from);
  return sheet ? new SmartTableWidget(sheet, book, renderCell) : null;
}
