const paths = {
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  calendar:
    'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M7 14h1m4 0h1m4 0h.2M7 18h1m4 0h1',
  people: 'M16 21v-2c0-6-13-6-13 0v2M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4c4 1 4 6 0 7m2 4q4 1 3 6',
  crown: 'M3 7l5 4 4-7 4 7 5-4-2 10H5L3 7ZM6 20h12',
  ticket: 'M3 5h18v4a3 3 0 0 0 0 6v4H3v-4a3 3 0 0 0 0-6V5ZM15 6v1m0 4v2m0 4v1',
  shop: 'M3 10L5 4h14l2 6c0 4-5 4-6 0-1 4-5 4-6 0-1 4-6 4-6 0ZM5 13v7h14v-7M10 20v-5h4v5',
  money: 'M3 7v12q0 2 2 2h14q2 0 2-2V9q0-2-2-2H5C2 7 2 3 5 3h12v4M21 12h-5a2 2 0 0 0 0 4h5',
  chart: 'M4 20V10m6 10V4m6 16v-7m5 7V7',
  refresh: 'M4 7a9 9 0 1 1-1 8M4 2v6h6',
  exit: 'M10 4H4v16h6m6-13 5 5-5 5m5-5H9',
  out: 'M5 19 19 5M6 5h13v13',
  scissors:
    'M10 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M10 17a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M9 9l12 11M9 15 21 4',
  adjust:
    'M3 7h3m4 0h11M3 17h11m4 0h3M6 7a2 2 0 1 1 4 0 2 2 0 1 1-4 0M14 17a2 2 0 1 1 4 0 2 2 0 1 1-4 0',
}

export type IconName = keyof typeof paths

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
