import type { Metadata } from "next";
import { Suspense } from "react";

import { PaginaEtiquetas } from "@/features/panel/etiquetas/PaginaEtiquetas";

export const metadata: Metadata = { title: "Etiquetas" };
export const instant = false;

export default function Etiquetas() {
  return (
    <Suspense>
      <PaginaEtiquetas />
    </Suspense>
  );
}
