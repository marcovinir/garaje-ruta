"use client";

import type { MouseEvent } from "react";

import { type AccionWhatsapp, paginaDeEvento, registrarEvento } from "@/shared/lib/eventos";
import { codigoDeTiquete } from "@/shared/lib/tiquetes";
import {
  type AutoWhatsapp,
  type RepuestoWhatsapp,
  enlaceConsultaAuto,
  enlaceVisitaAuto,
  enlaceConsultaRepuesto,
  enlaceCompatibilidadRepuesto,
} from "@/shared/lib/whatsapp";
import { BotonWhatsapp } from "./BotonWhatsapp";

type Props = (
  | { tipo: "auto"; datos: AutoWhatsapp }
  | { tipo: "repuesto"; datos: RepuestoWhatsapp; soloCompatibilidad?: boolean }
) & { numero: string; compacto?: boolean; articulo?: number };

export function BotonesWhatsappFicha(props: Props) {
  const { numero, articulo } = props;
  const consulta = (referencia?: string) =>
    props.tipo === "auto"
      ? enlaceConsultaAuto(numero, { ...props.datos, referencia })
      : enlaceConsultaRepuesto(numero, { ...props.datos, referencia });
  const secundaria = (referencia?: string) =>
    props.tipo === "auto"
      ? enlaceVisitaAuto(numero, { ...props.datos, referencia })
      : enlaceCompatibilidadRepuesto(numero, { ...props.datos, referencia });
  const accion = props.tipo === "auto" ? "visit_request" : "compatibility_request";

  function alConsultar(enlace: (codigo?: string) => string, adicional?: AccionWhatsapp) {
    if (articulo === undefined) return undefined;
    return (evento: MouseEvent<HTMLAnchorElement>) => {
      const codigo = codigoDeTiquete(articulo);
      evento.currentTarget.href = enlace(codigo);
      const { pagina } = paginaDeEvento(window.location.pathname);
      const datos = { articulo, contexto: { pagina, seccion: "ficha", codigo } } as const;
      registrarEvento("whatsapp_click", datos);
      if (adicional) registrarEvento(adicional, datos);
    };
  }

  if (props.compacto)
    return (
      <BotonWhatsapp
        enlace={consulta()}
        alConsultar={alConsultar(consulta)}
        texto="Consultar"
        className="flex-1"
      />
    );
  const botonSecundario = (
    <BotonWhatsapp
      enlace={secundaria()}
      alConsultar={alConsultar(secundaria, accion)}
      accion={accion}
      texto={props.tipo === "auto" ? "Agendar una visita" : "Confirmar compatibilidad"}
      secundario
    />
  );
  if (props.tipo === "repuesto" && props.soloCompatibilidad) return botonSecundario;
  return (
    <div className="flex flex-col gap-3">
      <BotonWhatsapp enlace={consulta()} alConsultar={alConsultar(consulta)} />
      {botonSecundario}
    </div>
  );
}
