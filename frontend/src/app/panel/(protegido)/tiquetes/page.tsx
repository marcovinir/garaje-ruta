import type { Metadata } from "next";
import { Suspense } from "react";

import { PaginaTiquetes } from "@/features/panel/tiquetes/PaginaTiquetes";

export const metadata: Metadata = { title: "Tiquetes" };
export const instant = false;

export default function Tiquetes() {
  return (
    <Suspense>
      <PaginaTiquetes />
    </Suspense>
  );
}
