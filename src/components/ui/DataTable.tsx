import * as React from 'react'
import {
  flexRender,
  type RowData,
  type RowSelectionState,
  type SortingState,
} from '@tanstack/react-table'
import {
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useLegacyTable,
  type LegacyColumnDef,
} from '@tanstack/react-table/legacy'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from './Button'

export type ColumnDef<TData extends RowData, TValue = unknown> = LegacyColumnDef<TData, TValue>

export interface DataTableProps<TData extends RowData> {
  data: TData[]
  columns: ColumnDef<TData, unknown>[]
  searchPlaceholder?: string
  searchValue?: string
  onSearchChange?: (val: string) => void
  enableRowSelection?: boolean
  onBulkSelectionChange?: (selectedRows: TData[]) => void
  toolbarExtras?: React.ReactNode
  bulkActions?: (selectedRows: TData[], clearSelection: () => void) => React.ReactNode
  emptyTitle?: string
  emptyDescription?: string
  emptyAction?: React.ReactNode
  pageSize?: number
  onRowClick?: (row: TData) => void
  getRowId?: (row: TData, index: number) => string
}

export function DataTable<TData extends RowData>({
  data,
  columns,
  searchPlaceholder = 'Search records...',
  searchValue,
  onSearchChange,
  enableRowSelection = false,
  onBulkSelectionChange,
  toolbarExtras,
  bulkActions,
  emptyTitle = 'No matching records',
  emptyDescription = 'Try adjusting your filters or create a new record.',
  emptyAction,
  pageSize = 12,
  onRowClick,
  getRowId,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = React.useState<SortingState>([])
  const [internalFilter, setInternalFilter] = React.useState('')
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({})

  const globalFilter = searchValue !== undefined ? searchValue : internalFilter
  const setGlobalFilter = onSearchChange ?? setInternalFilter

  const selectionCol: ColumnDef<TData, unknown> = {
    id: '__select',
    header: ({ table }) => (
      <input
        type="checkbox"
        aria-label="Select all rows on page"
        checked={table.getIsAllPageRowsSelected()}
        onChange={table.getToggleAllPageRowsSelectedHandler()}
        className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--brand-orange)] cursor-pointer"
      />
    ),
    cell: ({ row }) => (
      <input
        type="checkbox"
        aria-label="Select row"
        checked={row.getIsSelected()}
        onChange={row.getToggleSelectedHandler()}
        onClick={(e) => e.stopPropagation()}
        className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--brand-orange)] cursor-pointer"
      />
    ),
    size: 40,
  }

  const finalColumns = React.useMemo(
    () => (enableRowSelection ? [selectionCol, ...columns] : columns),
    [enableRowSelection, columns]
  )

  const table = useLegacyTable({
    data,
    columns: finalColumns,
    getRowId,
    state: {
      sorting,
      globalFilter,
      rowSelection,
    },
    initialState: {
      pagination: { pageSize, pageIndex: 0 },
    },
    enableRowSelection,
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  })

  const selectedRows = React.useMemo(
    () => table.getSelectedRowModel().rows.map((r) => r.original),
    [rowSelection, table, data]
  )

  React.useEffect(() => {
    onBulkSelectionChange?.(selectedRows)
  }, [selectedRows, onBulkSelectionChange])

  const clearSelection = React.useCallback(() => setRowSelection({}), [])

  return (
    <div className="rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)] overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="h-9 w-full rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus-visible:outline-none focus-visible:border-[var(--brand-orange)] focus-visible:ring-2 focus-visible:ring-[var(--brand-orange-soft)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedRows.length > 0 && bulkActions && (
            <div className="flex items-center gap-2 rounded-[6px] border border-[var(--brand-orange)]/30 bg-[var(--brand-orange-soft)] px-2.5 py-1 text-xs font-medium text-[var(--brand-orange)]">
              <span>{selectedRows.length} selected</span>
              {bulkActions(selectedRows, clearSelection)}
            </div>
          )}
          {toolbarExtras}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr
                key={headerGroup.id}
                className="border-b border-[var(--border-default)] bg-[var(--bg-surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]"
              >
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort()
                  const sorted = header.column.getIsSorted()
                  return (
                    <th
                      key={header.id}
                      style={{ width: header.getSize() !== 150 ? header.getSize() : undefined }}
                      className="px-4 py-2.5 whitespace-nowrap select-none"
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sorted === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5 text-[var(--brand-orange)]" />
                          ) : sorted === 'desc' ? (
                            <ArrowDown className="h-3.5 w-3.5 text-[var(--brand-orange)]" />
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-40" />
                          )}
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-[var(--border-default)]">
            {table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={finalColumns.length} className="px-6 py-12 text-center">
                  <p className="text-sm font-semibold text-[var(--text-primary)]">{emptyTitle}</p>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{emptyDescription}</p>
                  {emptyAction && <div className="mt-4 flex justify-center">{emptyAction}</div>}
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={() => onRowClick?.(row.original)}
                  className={cn(
                    'transition-colors hover:bg-[var(--bg-surface-hover)]/70',
                    onRowClick && 'cursor-pointer',
                    row.getIsSelected() && 'bg-[var(--brand-orange-soft)]/50'
                  )}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-4 py-2.5 align-middle text-[var(--text-primary)]">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      <div className="flex flex-col gap-2 border-t border-[var(--border-default)] bg-[var(--bg-surface-subtle)] px-4 py-2.5 text-xs text-[var(--text-secondary)] sm:flex-row sm:items-center sm:justify-between">
        <div>
          Showing{' '}
          <span className="font-semibold text-[var(--text-primary)] tabular-nums">
            {table.getFilteredRowModel().rows.length === 0
              ? 0
              : (table.getState().pagination?.pageIndex ?? 0) * (table.getState().pagination?.pageSize ?? pageSize) + 1}
          </span>
          –
          <span className="font-semibold text-[var(--text-primary)] tabular-nums">
            {Math.min(
              ((table.getState().pagination?.pageIndex ?? 0) + 1) * (table.getState().pagination?.pageSize ?? pageSize),
              table.getFilteredRowModel().rows.length
            )}
          </span>{' '}
          of{' '}
          <span className="font-semibold text-[var(--text-primary)] tabular-nums">
            {table.getFilteredRowModel().rows.length}
          </span>{' '}
          records
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </Button>
          <span className="px-2 tabular-nums">
            Page {(table.getState().pagination?.pageIndex ?? 0) + 1} of {Math.max(1, table.getPageCount())}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  )
}
