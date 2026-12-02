import { expect, test } from "@playwright/test";

import { autosDisponibles } from "./ayudas";

test("Consultar abre WhatsApp con el código que Django guardó", async ({
  page,
  request,
  context,
}, info) => {
  await context.route("https://wa.me/**", (ruta) => ruta.fulfill({ body: "WhatsApp simulado" }));
  const autos = await autosDisponibles(request);
  const auto = autos[info.project.name === "celular" ? 0 : 1];
  await page.goto(auto.ruta);
  const nombre = info.project.name === "celular" ? "Consultar" : "Consultar por WhatsApp";
  const enlace = page.getByRole("main").getByRole("link", { name: nombre, exact: true });
  await expect(enlace).toBeVisible();

  const respuesta = page.waitForResponse(
    (res) =>
      new URL(res.url()).pathname === "/api/v1/eventos/" &&
      res.request().postDataJSON()?.tipo === "whatsapp_click",
  );
  const whatsapp = page.waitForEvent("popup");
  await enlace.click();
  const popup = await whatsapp;
  await popup.waitForURL("https://wa.me/**");
  const referencia = new URL(popup.url()).searchParams
    .get("text")
    ?.match(/Referencia: (GR-[A-Z2-9]{4})$/)?.[1];
  expect(referencia).toBeTruthy();
  const envio = await respuesta;
  expect(envio.status()).toBe(204);
  expect(envio.headers()["x-tiquete-codigo"]).toBe(referencia);
  expect(envio.request().postDataJSON()).toMatchObject({
    articulo: auto.id,
    contexto: { codigo: referencia },
  });
  await popup.close();
});
