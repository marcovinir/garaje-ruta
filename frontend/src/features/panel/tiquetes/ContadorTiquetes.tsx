"use client";

import { useResumenTiquetes } from "./api";

/** Globo con los tiquetes abiertos al lado de «Tiquetes» en el menú. */
export function ContadorTiquetes({ className = "" }: { className?: string }) {
  const { data } = useResumenTiquetes();
  if (!data?.abiertos) return null;
  const n = data.abiertos > 99 ? "99+" : String(data.abiertos);
  return (
    <span
      className={`bg-rojo inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs leading-5 font-bold text-white ${className}`}
    >
      <span aria-hidden="true">{n}</span>
      <span className="sr-only">
        ({data.abiertos} {data.abiertos === 1 ? "abierto" : "abiertos"})
      </span>
    </span>
  );
}
