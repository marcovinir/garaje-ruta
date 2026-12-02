"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { api } from "@/shared/api/navegador";
import { colones, dolares } from "@/shared/lib/dinero";

import { useArticulos } from "../articulos/api";
import { RequierePermiso } from "../estructura/RequierePermiso";
import { rutaPanel } from "../rutaPanel";
import { EncabezadoPagina } from "../ui/EncabezadoPagina";
import { BOTON_PRIMARIO, BOTON_SECUNDARIO, CAMPO, TARJETA } from "../ui/estilos";

export type Etiqueta = {
  id: number;
  tipo: "auto" | "repuesto";
  titulo: string;
  estado: string;
  precio_colones: number;
  precio_usd: number | null;
  datos: string[];
  url: string;
  qr_svg: string;
};

const MAX = 60;
const TAMANOS = { grande: "Una por hoja (parabrisas)", chica: "Seis por hoja (estante)" } as const;
type Tamano = keyof typeof TAMANOS;

function idsDe(texto: string | null): number[] {
  if (!texto || !/^\d{1,12}(,\d{1,12})*$/.test(texto)) return [];
  return [...new Set(texto.split(",").map(Number))].slice(0, MAX);
}

/** La etiqueta siempre es clara (va impresa), aunque el panel esté en modo oscuro. */
function TarjetaEtiqueta({ e, tamano }: { e: Etiqueta; tamano: Tamano }) {
  const grande = tamano === "grande";
  const usd = dolares(e.precio_usd);
  return (
    <article
      aria-label={`Etiqueta de ${e.titulo}`}
      className={`etiqueta flex flex-col items-center rounded-2xl border-2 border-[#1c1c1e] bg-white text-center text-[#1c1c1e] ${
        grande ? "etiqueta-grande gap-4 p-8" : "etiqueta-chica gap-1.5 p-3"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG local */}
      <img src="/marca/logo-completo.svg" alt="Garaje Ruta" className={grande ? "h-14" : "h-7"} />
      <h2 className={`titulo leading-tight ${grande ? "text-5xl" : "text-lg"}`}>{e.titulo}</h2>
      <p className={`titulo leading-none ${grande ? "text-6xl" : "text-2xl"}`}>
        {colones(e.precio_colones)}
      </p>
      {usd ? <p className={grande ? "text-2xl" : "text-xs"}>{usd}</p> : null}
      <p className={`font-semibold ${grande ? "text-2xl" : "text-xs"}`}>{e.datos.join(" · ")}</p>
      {/* eslint-disable-next-line @next/next/no-img-element -- QR en SVG generado por el backend */}
      <img
        src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(e.qr_svg)}`}
        alt={`Código QR a ${e.url}`}
        className={grande ? "size-80" : "size-28"}
        style={{ imageRendering: "pixelated" }}
      />
      <p className={`font-bold ${grande ? "text-2xl" : "text-[0.65rem] leading-tight"}`}>
        Escaneá para ver fotos y consultar por WhatsApp
      </p>
      <p className={`break-all ${grande ? "text-lg" : "text-[0.55rem] leading-tight"}`}>
        {e.url.replace(/^https?:\/\//, "")}
      </p>
    </article>
  );
}

function Elegir() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [buscado, setBuscado] = useState("");
  const [elegidos, setElegidos] = useState<number[]>([]);
  const consulta = useArticulos(buscado ? { q: buscado } : {});
  const alternar = (id: number) =>
    setElegidos((l) =>
      l.includes(id) ? l.filter((x) => x !== id) : l.length < MAX ? [...l, id] : l,
    );
  return (
    <>
      <EncabezadoPagina
        titulo="Etiquetas"
        descripcion="Elegí los artículos para imprimir su etiqueta con código QR a la ficha."
      />
      <form
        role="search"
        aria-label="Buscar artículos"
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setBuscado(q.trim());
        }}
      >
        <label htmlFor="buscar-etiquetas" className="sr-only">
          Buscar artículos
        </label>
        <input
          id="buscar-etiquetas"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Corolla, alternador…"
          className={`${CAMPO} w-full sm:w-72`}
        />
        <button type="submit" className={BOTON_SECUNDARIO}>
          Buscar
        </button>
      </form>
      {!consulta.data ? (
        <div aria-busy="true" className="bg-campo h-40 animate-pulse rounded-2xl" />
      ) : (
        <fieldset className={`${TARJETA} flex flex-col p-2`}>
          <legend className="sr-only">Artículos</legend>
          {consulta.data.results.map((fila) => (
            <label
              key={fila.id}
              className="hover:bg-campo flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3"
            >
              <input
                type="checkbox"
                checked={elegidos.includes(fila.id)}
                onChange={() => alternar(fila.id)}
                className="size-5 accent-[var(--color-rojo)]"
              />
              <span className="min-w-0 flex-1 truncate font-semibold">{fila.titulo}</span>
              <span className="text-tinta-suave text-sm">{colones(fila.precio_colones)}</span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="bg-fondo sticky bottom-20 flex justify-end py-2 md:bottom-0">
        <button
          type="button"
          disabled={!elegidos.length}
          onClick={() => router.push(rutaPanel(`etiquetas?ids=${elegidos.join(",")}`))}
          className={`${BOTON_PRIMARIO} disabled:opacity-50`}
        >
          {elegidos.length
            ? `Ver ${elegidos.length} etiqueta${elegidos.length > 1 ? "s" : ""}`
            : "Elegí artículos"}
        </button>
      </div>
    </>
  );
}

function Vista({ ids }: { ids: number[] }) {
  const [tamano, setTamano] = useState<Tamano>(ids.length === 1 ? "grande" : "chica");
  const consulta = useQuery({
    queryKey: ["panel", "etiquetas", ids],
    queryFn: () => api<Etiqueta[]>("/panel/etiquetas/", { query: { ids: ids.join(",") } }),
  });
  return (
    <>
      <div className="print:hidden">
        <EncabezadoPagina
          titulo={ids.length === 1 ? "Etiqueta" : "Etiquetas"}
          descripcion="Revisá la vista previa e imprimí en hoja carta (o en papel adhesivo)."
          acciones={
            <>
              <Link href={rutaPanel("etiquetas")} className={BOTON_SECUNDARIO}>
                Elegir otros
              </Link>
              <button
                type="button"
                className={BOTON_PRIMARIO}
                disabled={!consulta.data?.length}
                onClick={() => window.print()}
              >
                Imprimir
              </button>
            </>
          }
        />
        <fieldset className="mt-4 flex flex-wrap gap-4">
          <legend className="mb-2 text-sm font-semibold">Tamaño</legend>
          {(Object.keys(TAMANOS) as Tamano[]).map((t) => (
            <label key={t} className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="tamano"
                checked={tamano === t}
                onChange={() => setTamano(t)}
                className="size-5 accent-[var(--color-rojo)]"
              />
              {TAMANOS[t]}
            </label>
          ))}
        </fieldset>
      </div>
      {consulta.isError ? (
        <div className={`${TARJETA} flex flex-col items-start gap-3 p-5 print:hidden`}>
          <p role="alert">No pudimos armar las etiquetas.</p>
          <button type="button" className={BOTON_SECUNDARIO} onClick={() => consulta.refetch()}>
            Reintentar
          </button>
        </div>
      ) : !consulta.data ? (
        <div aria-busy="true" role="status" className="bg-campo h-96 animate-pulse rounded-2xl">
          <span className="sr-only">Armando las etiquetas</span>
        </div>
      ) : !consulta.data.length ? (
        <p className={`${TARJETA} p-5`}>Esos artículos ya no existen.</p>
      ) : (
        <div
          className={`hoja-etiquetas ${
            tamano === "grande"
              ? "flex flex-col items-center gap-6"
              : "grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2 print:gap-3"
          }`}
        >
          {consulta.data.map((e) => (
            <TarjetaEtiqueta key={e.id} e={e} tamano={tamano} />
          ))}
        </div>
      )}
    </>
  );
}

function Contenido() {
  const ids = idsDe(useSearchParams().get("ids"));
  return <div className="flex flex-col gap-5">{ids.length ? <Vista ids={ids} /> : <Elegir />}</div>;
}

export function PaginaEtiquetas() {
  return (
    <RequierePermiso codigo="articulos.ver">
      <Contenido />
    </RequierePermiso>
  );
}
