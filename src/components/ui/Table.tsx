import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { KeyboardEvent, ReactNode } from "react";
import { cx } from "@/lib/format";
import { Checkbox } from "./Checkbox";

export interface Column<T> {
  key: string;
  header: ReactNode;
  /** Visually hidden header text for icon/checkbox columns. */
  srHeader?: string;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  width?: string;
  align?: "left" | "right" | "center";
  className?: string;
}

export type SortState = { key: string; dir: "asc" | "desc" } | null;

/**
 * Sortable data table. Header sort buttons expose aria-sort; rows are reachable with
 * Tab (row actions) and Arrow Up/Down moves focus between rows when the row itself is focusable.
 */
export function Table<T>({
  caption,
  columns,
  rows,
  rowKey,
  sort,
  onSort,
  selection,
  onSelectionChange,
  onRowOpen,
  rowLabel,
  rowClassName,
  empty,
  className,
}: {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (r: T) => string;
  sort?: SortState;
  onSort?: (s: SortState) => void;
  selection?: string[];
  onSelectionChange?: (ids: string[]) => void;
  onRowOpen?: (r: T) => void;
  rowLabel?: (r: T) => string;
  rowClassName?: (r: T) => string | undefined;
  empty?: ReactNode;
  className?: string;
}) {
  const selectable = !!selection && !!onSelectionChange;
  const allIds = rows.map(rowKey);
  const allOn = selectable && allIds.length > 0 && allIds.every((id) => selection.includes(id));
  const someOn = selectable && !allOn && allIds.some((id) => selection.includes(id));

  const onRowKey = (e: KeyboardEvent<HTMLTableRowElement>, r: T) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" && onRowOpen) {
      e.preventDefault();
      onRowOpen(r);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const sib = (
        e.key === "ArrowDown" ? e.currentTarget.nextElementSibling : e.currentTarget.previousElementSibling
      ) as HTMLElement | null;
      sib?.focus();
    }
  };

  return (
    <div className={cx("overflow-x-auto", className)}>
      <table className="w-full border-collapse text-base">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line text-left">
            {selectable && (
              <th scope="col" className="w-12 px-3 py-2.5">
                <Checkbox
                  ariaLabel={allOn ? "Deselect all rows" : "Select all rows"}
                  checked={allOn ? true : someOn ? "indeterminate" : false}
                  onCheckedChange={() => onSelectionChange(allOn ? [] : allIds)}
                />
              </th>
            )}
            {columns.map((c) => {
              const active = sort?.key === c.key;
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={
                    c.sortable
                      ? active
                        ? sort.dir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                      : undefined
                  }
                  className={cx(
                    "whitespace-nowrap px-3 py-2.5 text-xs font-bold uppercase tracking-label text-muted",
                    c.align === "right" && "text-right",
                    c.align === "center" && "text-center",
                  )}
                  style={{ width: c.width }}
                >
                  {c.srHeader && !c.header ? (
                    <span className="sr-only">{c.srHeader}</span>
                  ) : c.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() =>
                        onSort(
                          active && sort.dir === "desc"
                            ? { key: c.key, dir: "asc" }
                            : { key: c.key, dir: active ? "desc" : "asc" },
                        )
                      }
                      className="relative inline-flex items-center gap-1 uppercase after:absolute after:-inset-x-1 after:-inset-y-3 after:content-[''] hover:text-ink"
                    >
                      {c.header}
                      {active ? (
                        sort.dir === "asc" ? (
                          <ArrowUp size={14} aria-hidden="true" />
                        ) : (
                          <ArrowDown size={14} aria-hidden="true" />
                        )
                      ) : (
                        <ArrowUpDown size={14} aria-hidden="true" className="opacity-50" />
                      )}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && empty && (
            <tr>
              <td colSpan={columns.length + (selectable ? 1 : 0)} className="p-4">
                {empty}
              </td>
            </tr>
          )}
          {rows.map((r) => {
            const id = rowKey(r);
            const on = selectable && selection.includes(id);
            return (
              <tr
                key={id}
                tabIndex={onRowOpen ? 0 : undefined}
                aria-label={onRowOpen && rowLabel ? rowLabel(r) : undefined}
                aria-selected={selectable ? on : undefined}
                onKeyDown={(e) => onRowKey(e, r)}
                className={cx(
                  "border-b border-line align-middle last:border-b-0",
                  on && "bg-row-selected",
                  onRowOpen && "focus-visible:outline-offset-[-3px]",
                  rowClassName?.(r),
                )}
              >
                {selectable && (
                  <td className="px-3 py-3">
                    <Checkbox
                      ariaLabel={`Select ${rowLabel?.(r) ?? id}`}
                      checked={on}
                      onCheckedChange={(v) =>
                        onSelectionChange(v ? [...selection, id] : selection.filter((x) => x !== id))
                      }
                    />
                  </td>
                )}
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={cx(
                      "density-row px-3 py-3",
                      c.align === "right" && "text-right",
                      c.align === "center" && "text-center",
                      c.className,
                    )}
                  >
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function sortRows<T>(
  rows: T[],
  sort: SortState,
  get: (r: T, key: string) => string | number | undefined,
): T[] {
  if (!sort) return rows;
  const m = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = get(a, sort.key) ?? "";
    const y = get(b, sort.key) ?? "";
    return (x < y ? -1 : x > y ? 1 : 0) * m;
  });
}
