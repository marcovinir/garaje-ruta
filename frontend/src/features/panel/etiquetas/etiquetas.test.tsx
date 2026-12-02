import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";

import { irA, router } from "@/test/navegacion";
import { renderPanel } from "@/test/render";
import { prepararServidor, servidor } from "@/test/servidor";

import { type Etiqueta, PaginaEtiquetas } from "./PaginaEtiquetas";

prepararServidor();

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 29 29"><path d="M4 4h1v1H4z"/></svg>';

const ETIQUETAS: Etiqueta[] = [
  {
    id: 101,
    tipo: "auto",
    titulo: "Toyota Corolla 2015",
    estado: "disponible",
    precio_colones: 6500000,
    precio_usd: 12750,
    datos: ["2015", "120 000 km", "Automática", "Gasolina"],
    url: "https://garajeruta.marcovinir.dev/autos/toyota-corolla-2015-101",
    qr_svg: SVG,
  },
  {
    id: 201,
    tipo: "repuesto",
    titulo: "Pastillas de freno Corolla",
    estado: "disponible",
    precio_colones: 45000,
    precio_usd: null,
    datos: ["Nuevo", "Para Toyota Corolla 2014–2019"],
    url: "https://garajeruta.marcovinir.dev/repuestos/pastillas-de-freno-corolla-201",
    qr_svg: SVG,
  },
];

describe("etiquetas con QR", () => {
  it("con ?ids muestra cada etiqueta con precio, datos, QR y URL, e imprime", async () => {
    const u = userEvent.setup();
    let pedido = "";
    servidor.use(
      http.get("*/api/v1/panel/etiquetas/", ({ request }) => {
        pedido = new URL(request.url).searchParams.get("ids") ?? "";
        return HttpResponse.json(ETIQUETAS);
      }),
    );
    const imprimir = vi.spyOn(window, "print").mockImplementation(() => {});
    irA("/panel/etiquetas", "?ids=101,201");
    renderPanel(<PaginaEtiquetas />, { usuario: "demo" });
    const auto = await screen.findByRole("article", { name: "Etiqueta de Toyota Corolla 2015" });
    expect(pedido).toBe("101,201");
    expect(within(auto).getByText(/6\s500\s000/)).toBeInTheDocument();
    expect(within(auto).getByText(/US\$12\s750/)).toBeInTheDocument();
    expect(within(auto).getByText("2015 · 120 000 km · Automática · Gasolina")).toBeInTheDocument();
    const qr = within(auto).getByRole("img", { name: /Código QR a https:\/\/garajeruta/ });
    expect(qr.getAttribute("src")).toBe(
      "data:image/svg+xml;charset=utf-8," + encodeURIComponent(SVG),
    );
    expect(
      within(auto).getByText("garajeruta.marcovinir.dev/autos/toyota-corolla-2015-101"),
    ).toBeInTheDocument();
    const repuesto = screen.getByRole("article", {
      name: "Etiqueta de Pastillas de freno Corolla",
    });
    expect(within(repuesto).queryByText(/US\$/)).not.toBeInTheDocument();
    // Varias: arranca en el tamaño chico (seis por hoja).
    expect(screen.getByRole("radio", { name: "Seis por hoja (estante)" })).toBeChecked();
    await u.click(screen.getByRole("button", { name: "Imprimir" }));
    expect(imprimir).toHaveBeenCalledOnce();
    imprimir.mockRestore();
  });

  it("una sola etiqueta arranca en tamaño grande", async () => {
    servidor.use(http.get("*/api/v1/panel/etiquetas/", () => HttpResponse.json([ETIQUETAS[0]])));
    irA("/panel/etiquetas", "?ids=101");
    renderPanel(<PaginaEtiquetas />);
    await screen.findByRole("article", { name: "Etiqueta de Toyota Corolla 2015" });
    expect(screen.getByRole("radio", { name: "Una por hoja (parabrisas)" })).toBeChecked();
  });

  it("sin ids deja elegir varios artículos", async () => {
    const u = userEvent.setup();
    irA("/panel/etiquetas");
    renderPanel(<PaginaEtiquetas />);
    const boton = await screen.findByRole("button", { name: "Elegí artículos" });
    expect(boton).toBeDisabled();
    await u.click(await screen.findByRole("checkbox", { name: /Toyota Corolla 2015/ }));
    await u.click(screen.getByRole("checkbox", { name: /Pastillas de freno Corolla/ }));
    await u.click(screen.getByRole("button", { name: "Ver 2 etiquetas" }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/panel/etiquetas?ids=101,201"));
  });
});
