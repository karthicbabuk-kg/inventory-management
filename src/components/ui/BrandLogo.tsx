import { cn } from '@/lib/utils'

export function BrandLogo({
  collapsed = false,
  className,
}: {
  collapsed?: boolean
  className?: string
}) {
  return (
    <div className={cn('flex items-center gap-2.5 select-none', className)}>
      <svg
        width="32"
        height="32"
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect width="64" height="64" rx="14" fill="#E95420" />
        <path
          d="M32 14L48 23.2V40.8L32 50L16 40.8V23.2L32 14Z"
          fill="#2C001E"
          fillOpacity="0.22"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path d="M16 23.2L32 32.4L48 23.2" stroke="#FFFFFF" strokeWidth="3" strokeLinejoin="round" />
        <path d="M32 32.4V50" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
        <circle cx="32" cy="14" r="3.5" fill="#FFFFFF" />
        <circle cx="48" cy="40.8" r="3.5" fill="#FFFFFF" />
        <circle cx="16" cy="40.8" r="3.5" fill="#FFFFFF" />
      </svg>
      {!collapsed && (
        <div className="flex flex-col leading-none">
          <span className="text-[15px] font-bold tracking-tight text-white">
            Stock<span className="text-[#FF8C66]">Pilot</span>
          </span>
          <span className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-white/60">
            Inventory Suite
          </span>
        </div>
      )}
    </div>
  )
}
