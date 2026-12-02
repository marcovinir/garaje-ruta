"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { Foto } from "@/features/publico/componentes/Foto";
import { Paginacion } from "@/features/publico/filtros/Paginacion";
import { aQueryString } from "@/features/publico/filtros/filtrosDesdeUrl";
import { colones } from "@/shared/lib/dinero";

import { CLAVE_ARTICULOS } from "../articulos/api";
import { mensajeDe } from "../auth/api";
import { useSesion } from "../auth/useSesion";
import { RequierePermiso } from "../estructura/RequierePermiso";
import { rutaPanel } from "../rutaPanel";
import { Campo } from "../ui/Campo";
import { useAvisos } from "../ui/contextoAvisos";
import { Dialogo } from "../ui/Dialogo";
import { EncabezadoPagina } from "../ui/EncabezadoPagina";
import { BOTON_PRIMARIO, BOTON_SECUNDARIO, CAMPO, TARJETA } from "../ui/estilos";
import { CLAVE_TIQUETES, type ResultadoTiquete, type Tiquete, tiquetesApi } from "./api";

const FECHA = new Intl.DateTimeFormat("es-CR", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Costa_Rica",
});
const ORIGEN: Record<string, string> = { ficha: "desde la ficha", flotante: "botón flotante" };
const DISPOSITIVO = { celular: "celular", escritorio: "computadora" } as const;

const RESULTADOS: Record<
  ResultadoTiquete,
  { boton: string; titulo: string; texto: (t: string) => string; confirmar: string }
> = {
  no_vendido: {
    boton: "No se vendió",
    titulo: "¿Cerrar sin venta?",
    texto: (t) => `El tiquete se cierra y «${t}» queda igual en la web.`,
    confirmar: "Sí, cerrar",
  },
  reservado: {
    boton: "Reservado",
    titulo: "¿Reservar?",
    texto: (t) => `«${t}» sigue en la web, marcado como reservado, y el tiquete se cierra.`,
    confirmar: "Sí, reservar",
  },
  vendido: {
    boton: "Vendido",
    titulo: "¿Marcar como vendido?",
    texto: (t) => `Se registra la venta de «${t}» y el tiquete se cierra.`,
    confirmar: "Sí, vendido",
  },
};

function filtrosDe(params: Pick<URLSearchParams, "get">): Record<string, string> {
  const filtros: Record<string, string> = {};
  if (params.get("estado") === "cerrados") filtros.estado = "cerrados";
  const q = params.get("q")?.trim();
  if (q) filtros.q = q.slice(0, 100);
  const page = params.get("page");
  if (page && /^[1-9]\d{0,5}$/.test(page)) filtros.page = page;
  return filtros;
}

/** Por qué un botón no aplica (o null si se puede usar). */
function bloqueo(t: Tiquete, resultado: ResultadoTiquete): string | null {
  const a = t.articulo;
  if (resultado === "no_vendido") return null;
  if (a.id === null) return "Artículo eliminado";
  if (a.estado === "vendido") return "Ya vendido";
  if (resultado === "reservado" && a.estado === "reservado") return "Ya reservado";
  if (resultado === "vendido" && a.agotado) return "Agotado";
  return null;
}

function TarjetaTiquete({
  tiquete: t,
  alCerrar,
  alAbrir,
}: {
  tiquete: Tiquete;
  alCerrar: (resultado: ResultadoTiquete) => void;
  alAbrir: () => void;
}) {
  const { puede } = useSesion();
  const a = t.articulo;
  const abierto = t.estado === "abierto";
  const aviso =
    a.id === null
      ? "Artículo eliminado"
      : a.estado === "vendido"
        ? "Ya vendido"
        : a.estado === "reservado"
          ? "Ya reservado"
          : a.agotado
            ? "Agotado"
            : null;
  const idTitulo = `tiquete-${t.id}`;
  return (
    <article aria-labelledby={idTitulo} className={`${TARJETA} flex flex-col overflow-hidden`}>
      <div className="relative flex min-h-36">
        {/* Foto a la izquierda que se desvanece hacia el texto (diseño aprobado en #105). */}
        <div
          className="relative w-32 shrink-0 [mask-image:linear-gradient(to_right,black_45%,transparent)] sm:w-44"
          aria-hidden="true"
        >
          {a.id !== null ? (
            <Foto foto={a.foto} alt="" sizes="176px" className="absolute inset-0 h-full" />
          ) : (
            <div className="bg-campo absolute inset-0" />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1 py-3 pr-3">
          <div className="flex items-start justify-between gap-2">
            <h2 id={idTitulo} className="titulo text-2xl leading-none">
              <button
                type="button"
                onClick={alAbrir}
                className="hover:text-rojo-oscuro text-left underline-offset-4 hover:underline"
                aria-label={`${t.codigo}: ver detalle`}
              >
                {t.codigo}
              </button>
            </h2>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                abierto ? "bg-rojo text-white" : "bg-campo text-tinta-suave"
              }`}
            >
              {t.estado_texto}
            </span>
          </div>
          <p className="truncate font-semibold">{a.titulo}</p>
          {a.id !== null ? (
            <p className="titulo text-xl leading-none">{colones(a.precio_colones)}</p>
          ) : null}
          <p className="text-tinta-suave text-sm">
            <time dateTime={t.creado_en}>{FECHA.format(new Date(t.creado_en))}</time>
          </p>
          <p className="text-tinta-suave text-sm">
            {ORIGEN[t.seccion] ?? "por WhatsApp"} · {DISPOSITIVO[t.dispositivo]}
          </p>
          {aviso ? <p className="text-rojo-oscuro text-sm font-semibold">{aviso}</p> : null}
          {!abierto && t.cerrado_en ? (
            <p className="text-tinta-suave text-sm">
              Cerrado {FECHA.format(new Date(t.cerrado_en))}
              {t.cerrado_por ? ` por ${t.cerrado_por.nombre}` : " automáticamente"}
            </p>
          ) : null}
        </div>
      </div>
      {abierto && puede("tiquetes.atender") ? (
        <div className="border-borde grid grid-cols-3 gap-2 border-t p-3">
          {(Object.keys(RESULTADOS) as ResultadoTiquete[]).map((r) => {
            const motivo = bloqueo(t, r);
            return (
              <button
                key={r}
                type="button"
                disabled={motivo !== null}
                title={motivo ?? undefined}
                onClick={() => alCerrar(r)}
                className={`${r === "vendido" ? BOTON_PRIMARIO : BOTON_SECUNDARIO} px-2 text-sm disabled:cursor-not-allowed disabled:opacity-50`}
              >
                {RESULTADOS[r].boton}
              </button>
            );
          })}
        </div>
      ) : null}
    </article>
  );
}

function DetalleTiquete({ tiquete: t, alCerrar }: { tiquete: Tiquete; alCerrar: () => void }) {
  const { puede } = useSesion();
  const qc = useQueryClient();
  const { avisar } = useAvisos();
  const editable = puede("tiquetes.atender");
  const [datos, setDatos] = useState({
    nombre: t.nombre ?? "",
    telefono: t.telefono ?? "",
    notas: t.notas ?? "",
  });
  const ocultos = t.nombre === null;
  const guardar = useMutation({
    mutationFn: () => tiquetesApi.anotar(t.id, datos),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: CLAVE_TIQUETES });
      avisar(`Guardado: ${t.codigo}`);
      alCerrar();
    },
    onError: (error) => avisar(mensajeDe(error), { tipo: "error" }),
  });
  const a = t.articulo;
  const campo = (clave: "nombre" | "telefono", etiqueta: string, tipo = "text") => (
    <Campo id={`${clave}-${t.id}`} etiqueta={etiqueta}>
      <input
        id={`${clave}-${t.id}`}
        type={tipo}
        maxLength={clave === "nombre" ? 150 : 30}
        value={datos[clave]}
        readOnly={!editable}
        onChange={(e) => setDatos((d) => ({ ...d, [clave]: e.target.value }))}
        className={CAMPO}
      />
    </Campo>
  );
  return (
    <Dialogo abierto titulo={`Tiquete ${t.codigo}`} alCerrar={alCerrar}>
      <form
        className="text-tinta flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          guardar.mutate();
        }}
      >
        <p className="font-semibold">{a.titulo}</p>
        <div className="flex flex-wrap gap-2 text-sm">
          {a.id !== null && a.estado !== "oculto" ? (
            <a
              href={a.ruta}
              target="_blank"
              rel="noopener noreferrer"
              className="text-rojo-oscuro font-semibold underline underline-offset-4"
            >
              Ver la ficha pública
            </a>
          ) : null}
          {a.id !== null && puede("articulos.editar") ? (
            <Link
              href={rutaPanel(`articulos/${a.id}`)}
              className="text-rojo-oscuro font-semibold underline underline-offset-4"
            >
              Abrir en el inventario
            </Link>
          ) : null}
        </div>
        {ocultos ? (
          <p className="text-tinta-suave text-sm">
            Los datos del cliente (nombre, teléfono y notas) no se muestran en esta cuenta.
          </p>
        ) : null}
        {ocultos ? null : campo("nombre", "Nombre")}
        {ocultos ? null : campo("telefono", "Teléfono", "tel")}
        {ocultos ? null : (
          <Campo id={`notas-${t.id}`} etiqueta="Notas">
            <textarea
              id={`notas-${t.id}`}
              rows={3}
              maxLength={2000}
              value={datos.notas}
              readOnly={!editable}
              onChange={(e) => setDatos((d) => ({ ...d, notas: e.target.value }))}
              className={CAMPO}
            />
          </Campo>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={BOTON_SECUNDARIO} onClick={alCerrar}>
            {editable ? "Cancelar" : "Cerrar"}
          </button>
          {editable ? (
            <button type="submit" disabled={guardar.isPending} className={BOTON_PRIMARIO}>
              Guardar
            </button>
          ) : null}
        </div>
      </form>
    </Dialogo>
  );
}

function Contenido() {
  const params = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const { avisar } = useAvisos();
  const filtros = filtrosDe(params);
  const base = rutaPanel("tiquetes");
  const cerrados = filtros.estado === "cerrados";
  const consulta = useQuery({
    queryKey: [...CLAVE_TIQUETES, filtros],
    queryFn: () => tiquetesApi.listar(filtros),
  });
  const [confirmar, setConfirmar] = useState<{ t: Tiquete; r: ResultadoTiquete } | null>(null);
  const [detalle, setDetalle] = useState<Tiquete | null>(null);
  const cerrar = useMutation({
    mutationFn: ({ t, r }: { t: Tiquete; r: ResultadoTiquete }) => tiquetesApi.cerrar(t.id, r),
    onSuccess: (t) => {
      avisar(`${t.codigo}: ${t.estado_texto.toLowerCase()}`);
      qc.invalidateQueries({ queryKey: CLAVE_TIQUETES });
      qc.invalidateQueries({ queryKey: CLAVE_ARTICULOS });
    },
    onError: (error) => {
      avisar(mensajeDe(error), { tipo: "error" });
      qc.invalidateQueries({ queryKey: CLAVE_TIQUETES });
    },
    onSettled: () => setConfirmar(null),
  });
  const pestana = (valor: "abiertos" | "cerrados", texto: string) => {
    const actual = (valor === "cerrados") === cerrados;
    return (
      <Link
        href={base + (valor === "cerrados" ? "?estado=cerrados" : "")}
        aria-current={actual ? "page" : undefined}
        className={`flex min-h-11 items-center rounded-xl px-4 font-semibold ${
          actual ? "bg-carbon text-white" : "text-tinta-suave hover:bg-campo"
        }`}
      >
        {texto}
      </Link>
    );
  };

  return (
    <div className="flex flex-col gap-5">
      <EncabezadoPagina
        titulo="Tiquetes"
        descripcion="Consultas por WhatsApp desde las fichas. Buscá el código que trae el mensaje."
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Tiquetes" className="flex gap-1">
          {pestana("abiertos", "Abiertos")}
          {pestana("cerrados", "Cerrados")}
        </nav>
        <form
          role="search"
          aria-label="Buscar tiquetes"
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const q = String(new FormData(e.currentTarget).get("q") ?? "");
            // Buscar vuelve a la primera página y conserva la pestaña.
            const nuevos = new URLSearchParams({ q, ...(cerrados ? { estado: "cerrados" } : {}) });
            router.replace(base + aQueryString(filtrosDe(nuevos)));
          }}
        >
          <label htmlFor="buscar-tiquete" className="sr-only">
            Código o artículo
          </label>
          <input
            id="buscar-tiquete"
            key={filtros.q ?? ""}
            name="q"
            type="search"
            defaultValue={filtros.q}
            placeholder="GR-7K2Q o Corolla"
            className={`${CAMPO} w-full sm:w-64`}
          />
          <button type="submit" className={BOTON_SECUNDARIO}>
            Buscar
          </button>
        </form>
      </div>

      {consulta.isError ? (
        <div className={`${TARJETA} flex flex-col items-start gap-3 p-5`}>
          <p role="alert">No pudimos cargar los tiquetes.</p>
          <button type="button" className={BOTON_SECUNDARIO} onClick={() => consulta.refetch()}>
            Reintentar
          </button>
        </div>
      ) : !consulta.data ? (
        <div aria-busy="true" role="status" className="bg-campo h-40 animate-pulse rounded-2xl">
          <span className="sr-only">Cargando tiquetes</span>
        </div>
      ) : !consulta.data.results.length ? (
        <p className={`${TARJETA} p-5`}>
          {filtros.q
            ? "No hay tiquetes con esa búsqueda."
            : cerrados
              ? "Todavía no hay tiquetes cerrados."
              : "No hay tiquetes abiertos. Cuando alguien consulte por WhatsApp desde una ficha, aparece aquí."}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {consulta.data.results.map((t) => (
              <TarjetaTiquete
                key={t.id}
                tiquete={t}
                alAbrir={() => setDetalle(t)}
                alCerrar={(r) => setConfirmar({ t, r })}
              />
            ))}
          </div>
          <Paginacion base={base} filtros={filtros} total={consulta.data.count} />
        </>
      )}

      <Dialogo
        abierto={confirmar !== null}
        titulo={confirmar ? RESULTADOS[confirmar.r].titulo : ""}
        textoConfirmar={confirmar ? RESULTADOS[confirmar.r].confirmar : undefined}
        textoCancelar="No"
        ocupado={cerrar.isPending}
        alConfirmar={() => confirmar && cerrar.mutate(confirmar)}
        alCerrar={() => setConfirmar(null)}
      >
        {confirmar ? RESULTADOS[confirmar.r].texto(confirmar.t.articulo.titulo) : null}
      </Dialogo>
      {detalle ? <DetalleTiquete tiquete={detalle} alCerrar={() => setDetalle(null)} /> : null}
    </div>
  );
}

export function PaginaTiquetes() {
  return (
    <RequierePermiso codigo="tiquetes.ver">
      <Contenido />
    </RequierePermiso>
  );
}
