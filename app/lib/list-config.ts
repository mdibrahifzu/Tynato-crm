/**
 * Every page size in the frontend comes from here. Values are clamped, so a bad
 * environment value cannot break a list.
 *
 * NEXT_PUBLIC_* values are compiled in at build time: rebuild after changing them.
 */
function size(raw: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number.parseInt(raw ?? '', 10)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

export const LIST_PAGE_SIZE = size(process.env.NEXT_PUBLIC_LIST_PAGE_SIZE, 25, 1, 100)
export const PICKER_PAGE_SIZE = size(process.env.NEXT_PUBLIC_PICKER_PAGE_SIZE, 20, 1, 50)
export const PREVIEW_ROWS = size(process.env.NEXT_PUBLIC_PREVIEW_ROWS, 50, 1, 500)
export const NOTIFICATION_PREVIEW_SIZE = size(process.env.NEXT_PUBLIC_NOTIFICATION_PREVIEW_SIZE, 8, 1, 20)