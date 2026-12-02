import { useQuery } from "@tanstack/react-query";

import { api } from "@/shared/api/navegador";
import type { FotoApi, Pagina } from "@/shared/api/tipos";

import { useSesion } from "../auth/useSesion";
import type { EstadoArticulo } from "../articulos/tipos";

export type ResultadoTiquete = "no_vendido" | "reservado" | "vendido";
export type EstadoTiquete = "abierto" | ResultadoTiquete | "sin_respuesta";

export type Tiquete = {
  id: number;
  codigo: string;
  estado: EstadoTiquete;
  estado_texto: string;
  creado_en: string;
  cerrado_en: string | null;
  cerrado_por: { id: number; nombre: string } | null;
  seccion: string;
  dispositivo: "celular" | "escritorio";
  /** null para quien no atiende tiquetes (la cuenta demo es pública). */
  nombre: string | null;
  telefono: string | null;
  notas: string | null;
  articulo:
    | { id: null; titulo: string }
    | {
        id: number;
        titulo: string;
        tipo: "auto" | "repuesto";
        estado: EstadoArticulo;
        agotado: boolean;
        precio_colones: number;
        ruta: string;
        foto: FotoApi | null;
      };
};

export const CLAVE_TIQUETES = ["panel", "tiquetes"] as const;

export const tiquetesApi = {
  listar: (filtros: Record<string, string>) =>
    api<Pagina<Tiquete>>("/panel/tiquetes/", { query: filtros }),
  cerrar: (id: number, resultado: ResultadoTiquete) =>
    api<Tiquete>(`/panel/tiquetes/${id}/cerrar/`, { metodo: "POST", cuerpo: { resultado } }),
  anotar: (id: number, datos: { nombre: string; telefono: string; notas: string }) =>
    api<Tiquete>(`/panel/tiquetes/${id}/`, { metodo: "PATCH", cuerpo: datos }),
};

/** Abiertos, para el contador del menú. Se refresca cada minuto mientras el panel está abierto. */
export function useResumenTiquetes() {
  const { puede } = useSesion();
  return useQuery({
    queryKey: [...CLAVE_TIQUETES, "resumen"],
    queryFn: () => api<{ abiertos: number }>("/panel/tiquetes/resumen/"),
    enabled: puede("tiquetes.ver"),
    refetchInterval: 60_000,
  });
}
