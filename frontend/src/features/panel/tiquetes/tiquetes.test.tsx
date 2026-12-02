import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeAll, describe, expect, it } from "vitest";

import { yoDe } from "@/test/datos";
import { irA, router } from "@/test/navegacion";
import { renderPanel } from "@/test/render";
import { prepararServidor, servidor } from "@/test/servidor";

import { MarcoPanel } from "../estructura/MarcoPanel";
import type { Tiquete } from "./api";
import { PaginaTiquetes } from "./PaginaTiquetes";

prepararServidor();

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

const articulo = {
  id: 101,
  titulo: "Toyota Corolla 2015",
  tipo: "auto" as const,
  estado: "disponible" as const,
  agotado: false,
  precio_colones: 6500000,
  ruta: "/autos/toyota-corolla-2015-101",
  foto: null,
};

function tiquete(campos: Partial<Tiquete> = {}): Tiquete {
  return {
    id: 1,
    codigo: "GR-7K2Q",
    estado: "abierto",
    estado_texto: "Abierto",
    creado_en: "2026-11-24T21:42:00Z",
    cerrado_en: null,
    cerrado_por: null,
    seccion: "ficha",
    dispositivo: "celular",
    nombre: "",
    telefono: "",
    notas: "",
    articulo,
    ...campos,
  };
}

function responder(lista: Tiquete[]) {
  const pedidos: URLSearchParams[] = [];
  servidor.use(
    http.get("*/api/v1/panel/tiquetes/", ({ request }) => {
      pedidos.push(new URL(request.url).searchParams);
      return HttpResponse.json({ count: lista.length, next: null, previous: null, results: lista });
    }),
  );
  return pedidos;
}

async function tarjeta() {
  return screen.findByRole("article", { name: /GR-7K2Q/ });
}

describe("tiquetes de interés", () => {
  it("muestra la tarjeta del diseño: código, artículo, precio, fecha y origen", async () => {
    responder([tiquete()]);
    renderPanel(<PaginaTiquetes />);
    const t = await tarjeta();
    expect(within(t).getByText("Toyota Corolla 2015")).toBeInTheDocument();
    expect(within(t).getByText(/6\s500\s000/)).toBeInTheDocument();
    expect(within(t).getByText("desde la ficha · celular")).toBeInTheDocument();
    expect(within(t).getByText(/24 nov/)).toBeInTheDocument();
  });

  it("«Vendido» pide confirmación y cierra el tiquete", async () => {
    const u = userEvent.setup();
    responder([tiquete()]);
    let cuerpo: unknown;
    servidor.use(
      http.post("*/api/v1/panel/tiquetes/1/cerrar/", async ({ request }) => {
        cuerpo = await request.json();
        return HttpResponse.json(tiquete({ estado: "vendido", estado_texto: "Vendido" }));
      }),
    );
    renderPanel(<PaginaTiquetes />);
    await u.click(within(await tarjeta()).getByRole("button", { name: "Vendido" }));
    const dialogo = await screen.findByRole("dialog", { name: "¿Marcar como vendido?" });
    await u.click(within(dialogo).getByRole("button", { name: "Sí, vendido" }));
    await waitFor(() => expect(cuerpo).toEqual({ resultado: "vendido" }));
    expect(await screen.findByText("GR-7K2Q: vendido")).toBeInTheDocument();
  });

  it("si el artículo ya se vendió por otro lado, solo queda «No se vendió»", async () => {
    responder([tiquete({ articulo: { ...articulo, estado: "vendido" } })]);
    renderPanel(<PaginaTiquetes />);
    const t = await tarjeta();
    expect(within(t).getByText("Ya vendido")).toBeInTheDocument();
    expect(within(t).getByRole("button", { name: "Vendido" })).toBeDisabled();
    expect(within(t).getByRole("button", { name: "Reservado" })).toBeDisabled();
    expect(within(t).getByRole("button", { name: "No se vendió" })).toBeEnabled();
  });

  it("ya reservado desactiva solo «Reservado»", async () => {
    responder([tiquete({ articulo: { ...articulo, estado: "reservado" } })]);
    renderPanel(<PaginaTiquetes />);
    const t = await tarjeta();
    expect(within(t).getByText("Ya reservado")).toBeInTheDocument();
    expect(within(t).getByRole("button", { name: "Reservado" })).toBeDisabled();
    expect(within(t).getByRole("button", { name: "Vendido" })).toBeEnabled();
  });

  it("el demo ve los tiquetes sin botones ni datos del cliente", async () => {
    const u = userEvent.setup();
    responder([tiquete({ nombre: null, telefono: null, notas: null })]);
    renderPanel(<PaginaTiquetes />, { usuario: "demo" });
    const t = await tarjeta();
    expect(within(t).queryByRole("button", { name: "Vendido" })).not.toBeInTheDocument();
    await u.click(within(t).getByRole("button", { name: "GR-7K2Q: ver detalle" }));
    const dialogo = await screen.findByRole("dialog", { name: "Tiquete GR-7K2Q" });
    expect(within(dialogo).getByText(/datos del cliente .* no se muestran/)).toBeInTheDocument();
    expect(within(dialogo).queryByLabelText("Nombre")).not.toBeInTheDocument();
    expect(within(dialogo).queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument();
  });

  it("el detalle guarda nombre, teléfono y notas", async () => {
    const u = userEvent.setup();
    responder([tiquete()]);
    let cuerpo: unknown;
    servidor.use(
      http.patch("*/api/v1/panel/tiquetes/1/", async ({ request }) => {
        cuerpo = await request.json();
        return HttpResponse.json(tiquete());
      }),
    );
    renderPanel(<PaginaTiquetes />);
    await u.click(within(await tarjeta()).getByRole("button", { name: "GR-7K2Q: ver detalle" }));
    const dialogo = await screen.findByRole("dialog", { name: "Tiquete GR-7K2Q" });
    expect(within(dialogo).getByRole("link", { name: "Ver la ficha pública" })).toHaveAttribute(
      "href",
      "/autos/toyota-corolla-2015-101",
    );
    await u.type(within(dialogo).getByLabelText("Nombre"), "Ana");
    await u.type(within(dialogo).getByLabelText("Teléfono"), "8888-0000");
    await u.click(within(dialogo).getByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(cuerpo).toEqual({ nombre: "Ana", telefono: "8888-0000", notas: "" }),
    );
  });

  it("pestañas y búsqueda viven en la URL", async () => {
    const u = userEvent.setup();
    irA("/panel/tiquetes", "?estado=cerrados&q=corolla");
    const pedidos = responder([]);
    renderPanel(<PaginaTiquetes />);
    expect(await screen.findByText("No hay tiquetes con esa búsqueda.")).toBeInTheDocument();
    expect(pedidos[0].get("estado")).toBe("cerrados");
    expect(pedidos[0].get("q")).toBe("corolla");
    expect(screen.getByRole("link", { name: "Cerrados" })).toHaveAttribute("aria-current", "page");
    const buscador = screen.getByRole("searchbox");
    await u.clear(buscador);
    await u.type(buscador, "GR-7K2Q{Enter}");
    expect(router.replace).toHaveBeenLastCalledWith("/panel/tiquetes?estado=cerrados&q=GR-7K2Q");
  });

  it("el menú muestra el contador de abiertos", async () => {
    servidor.use(
      http.get("*/api/v1/panel/tiquetes/resumen/", () => HttpResponse.json({ abiertos: 3 })),
    );
    renderPanel(
      <MarcoPanel yo={yoDe("admin")}>
        <p>contenido</p>
      </MarcoPanel>,
    );
    const menu = screen.getByRole("navigation", { name: "Panel" });
    const enlace = within(menu).getByRole("link", { name: /Tiquetes/ });
    await waitFor(() => expect(enlace).toHaveTextContent("(3 abiertos)"));
  });
});
