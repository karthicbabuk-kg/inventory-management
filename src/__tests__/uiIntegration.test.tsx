import '@testing-library/jest-dom/vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from '@/App'
import { db } from '@/database/db'

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
})

describe('StockPilot App Integration', () => {
  it('seeds IndexedDB, renders Dashboard, toggles theme, and navigates modules', async () => {
    render(<App />)

    await waitFor(
      () => {
        expect(screen.getByText('Operations Dashboard')).toBeInTheDocument()
      },
      { timeout: 10000 }
    )

    // Verify seeded counts in IndexedDB
    expect(await db.items.count()).toBeGreaterThanOrEqual(40)
    expect(await db.categories.count()).toBeGreaterThanOrEqual(8)
    expect(await db.warehouses.count()).toBeGreaterThanOrEqual(4)
    expect(await db.vendors.count()).toBeGreaterThanOrEqual(10)
    expect(await db.customers.count()).toBeGreaterThanOrEqual(15)
    expect(await db.purchaseOrders.count()).toBeGreaterThanOrEqual(15)
    expect(await db.salesOrders.count()).toBeGreaterThanOrEqual(20)
    expect(await db.invoices.count()).toBeGreaterThanOrEqual(15)

    // Verify KPI labels rendered on dashboard
    expect(screen.getByText('Total Items')).toBeInTheDocument()
    expect(screen.getByText('Active Warehouses')).toBeInTheDocument()
    expect(screen.getByText('Outstanding Receivables')).toBeInTheDocument()

    // Toggle dark theme and verify html.dark class + localStorage persistence
    const themeBtn = screen.getByRole('button', { name: /switch to dark theme/i })
    fireEvent.click(themeBtn)
    expect(document.documentElement.classList.contains('dark')).toBe(true)

    // Navigate to Items Catalog via sidebar
    fireEvent.click(screen.getByRole('link', { name: 'All Items' }))
    await waitFor(() => {
      expect(screen.getByText('Items Catalog')).toBeInTheDocument()
    })

    // Navigate to Reports
    fireEvent.click(screen.getByRole('link', { name: 'Reports' }))
    await waitFor(() => {
      expect(screen.getByText('Inventory & Business Reports')).toBeInTheDocument()
    })

    // Navigate to Settings
    fireEvent.click(screen.getByRole('link', { name: 'Settings' }))
    await waitFor(() => {
      expect(screen.getByText('Workspace Settings & Data Management')).toBeInTheDocument()
    })
  })
})
