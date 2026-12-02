"use client";

import { usePathname } from "next/navigation";
import type { MouseEvent, SyntheticEvent } from "react";

import { paginaDeEvento, registrarEvento } from "@/shared/lib/eventos";
import { codigoDeTiquete } from "@/shared/lib/tiquetes";

import { enlaceWhatsapp, enlaceWhatsappGeneral } from "@/shared/lib/whatsapp";

import { IconoWhatsapp } from "./BotonWhatsapp";

// Ficha de un auto o repuesto: /autos/<slug>-<id> o /repuestos/<slug>-<id>.
const FICHA = /^\/(autos|repuestos)\/[^/]+$/;

/**
 * Botón circular fijo de WhatsApp en la web pública (#115). En la ficha lleva el título y el
 * enlace del artículo, y en el celular no se muestra: ahí ya está la barra fija con «Consultar».
 */
export function WhatsappFlotante({ numero }: { numero: string }) {
  const pathname = usePathname();
  const enFicha = FICHA.test(pathname);
  // El título se lee de la ficha al usar el enlace, cuando ya está pintada.
  const completar = (e: SyntheticEvent<HTMLAnchorElement>, registrar = false) => {
    const titulo = enFicha
      ? document.querySelector("[data-titulo-ficha]")?.textContent?.trim()
      : undefined;
    // Fuera de la ficha vuelve al general: al navegar sin recargar, React no reescribe el href.
    const ubicacion = paginaDeEvento(pathname);
    const { articulo } = ubicacion;
    // Sin título el mensaje es el general y no lleva referencia: tampoco se abre un tiquete.
    const codigo =
      registrar && titulo && articulo !== undefined ? codigoDeTiquete(articulo) : undefined;
    e.currentTarget.href = titulo
      ? enlaceWhatsapp(numero, titulo, window.location.origin + pathname, codigo)
      : enlaceWhatsappGeneral(numero);
    if (registrar) {
      registrarEvento("whatsapp_click", {
        articulo,
        contexto: { pagina: ubicacion.pagina, seccion: "flotante", codigo },
      });
    }
  };
  const alConsultar = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.type !== "auxclick" || e.button === 1) completar(e, true);
  };

  return (
    <a
      href={enlaceWhatsappGeneral(numero)}
      data-origen-whatsapp="flotante"
      data-registro-whatsapp="propio"
      onClick={alConsultar}
      onAuxClick={alConsultar}
      onFocus={(e) => completar(e)}
      onMouseEnter={(e) => completar(e)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Escribinos por WhatsApp"
      title="Escribinos por WhatsApp"
      className={`bg-whatsapp text-carbon fixed right-[max(1.25rem,env(safe-area-inset-right))] bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-40 flex size-13 items-center justify-center rounded-full shadow-lg transition-transform hover:scale-105 focus-visible:scale-105 motion-reduce:transition-none md:right-[max(1.5rem,env(safe-area-inset-right))] md:bottom-[max(1.5rem,env(safe-area-inset-bottom))] md:size-14 ${
        enFicha ? "max-lg:hidden" : ""
      }`}
    >
      <IconoWhatsapp tamano={28} />
    </a>
  );
}
