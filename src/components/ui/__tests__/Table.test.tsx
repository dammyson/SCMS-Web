import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { sortRows, Table, type SortState } from "../Table";

const ROWS = [
  { id: "a", name: "Bravo", n: 2 },
  { id: "b", name: "Alpha", n: 3 },
  { id: "c", name: "Charlie", n: 1 },
];

function Harness({ onOpen }: { onOpen?: (id: string) => void }) {
  const [sort, setSort] = useState<SortState>(null);
  const [sel, setSel] = useState<string[]>([]);
  return (
    <Table
      caption="Rows"
      columns={[
        { key: "name", header: "Name", sortable: true, cell: (r) => r.name },
        { key: "n", header: "Count", sortable: true, cell: (r) => r.n },
      ]}
      rows={sortRows(ROWS, sort, (r, k) => (k === "n" ? r.n : r.name))}
      rowKey={(r) => r.id}
      rowLabel={(r) => r.name}
      sort={sort}
      onSort={setSort}
      selection={sel}
      onSelectionChange={setSel}
      onRowOpen={onOpen ? (r) => onOpen(r.id) : undefined}
    />
  );
}

const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((r) => within(r).getAllByRole("cell")[1]!.textContent);

describe("Table", () => {
  it("sorts with header buttons and exposes aria-sort", async () => {
    const u = userEvent.setup();
    render(<Harness />);
    const nameHeader = screen.getByRole("columnheader", { name: /name/i });
    expect(nameHeader).toHaveAttribute("aria-sort", "none");
    await u.click(within(nameHeader).getByRole("button"));
    expect(nameHeader).toHaveAttribute("aria-sort", "ascending");
    expect(names()).toEqual(["Alpha", "Bravo", "Charlie"]);
    await u.click(within(nameHeader).getByRole("button"));
    expect(nameHeader).toHaveAttribute("aria-sort", "descending");
    expect(names()).toEqual(["Charlie", "Bravo", "Alpha"]);
  });

  it("selects rows and all rows with labelled checkboxes", async () => {
    const u = userEvent.setup();
    render(<Harness />);
    await u.click(screen.getByRole("checkbox", { name: "Select Alpha" }));
    expect(screen.getByRole("checkbox", { name: "Select Alpha" })).toBeChecked();
    await u.click(screen.getByRole("checkbox", { name: "Select all rows" }));
    expect(screen.getAllByRole("checkbox", { checked: true })).toHaveLength(4);
  });

  it("supports keyboard row navigation and Enter to open", async () => {
    const u = userEvent.setup();
    const onOpen = vi.fn();
    render(<Harness onOpen={onOpen} />);
    const first = screen.getByRole("row", { name: "Bravo" });
    first.focus();
    await u.keyboard("{ArrowDown}");
    expect(screen.getByRole("row", { name: "Alpha" })).toHaveFocus();
    await u.keyboard("{Enter}");
    expect(onOpen).toHaveBeenCalledWith("b");
  });
});
