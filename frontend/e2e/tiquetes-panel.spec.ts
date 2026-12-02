import { expect, test } from "@playwright/test";

import { RUTA_PANEL, autosDisponibles, entrar } from "./ayudas";

/** #147: el tiquete del WhatsApp se cierra como «Vendido» desde el panel y el auto sale de la web. */
test("cerrar un tiquete como vendido saca el auto de la web", async ({ page, request }, info) => {
  // Autos distintos de los que usan vender.spec y tiquetes-whatsapp.spec.
  const autos = await autosDisponibles(request);
  const celular = info.project.name === "celular";
  const auto = autos[celular ? 3 : 4];
  const codigo = celular ? "GR-CEL2" : "GR-ESC2";

  const evento = await request.post("/api/v1/eventos/", {
    data: {
      tipo: "whatsapp_click",
      articulo: auto.id,
      dispositivo: celular ? "celular" : "escritorio",
      contexto: { pagina: "ficha_auto", seccion: "ficha", codigo },
    },
  });
  expect(evento.status()).toBe(204);

  await entrar(page);
  await page.goto(`${RUTA_PANEL}/tiquetes?q=${codigo}`);
  const tarjeta = page.getByRole("article", { name: new RegExp(codigo) });
  await expect(tarjeta).toContainText(auto.titulo);
  await tarjeta.getByRole("button", { name: "Vendido", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, vendido" }).click();
  await expect(page.getByText(`${codigo}: vendido`)).toBeVisible();

  await expect(async () => {
    await page.goto(auto.ruta);
    await expect(page.getByRole("heading", { name: "Este auto ya se vendió" })).toBeVisible();
  }).toPass({ timeout: 60_000 });

  // Deja el auto como estaba para las demás pruebas.
  await page.goto(`${RUTA_PANEL}/articulos?q=${encodeURIComponent(auto.titulo)}`);
  await page.getByRole("button", { name: "Más acciones" }).first().click();
  await page.getByRole("button", { name: "Deshacer venta" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sí, deshacer venta" }).click();
  await expect(page.getByText("Venta deshecha.")).toBeVisible();
});
