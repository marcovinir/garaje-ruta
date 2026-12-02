import { type Page, expect, test } from "@playwright/test";

import { RUTA_PANEL, autosDisponibles, entrar } from "./ayudas";

/**
 * Capturas del README (`docs/capturas/`), a 360 y 1280 px. No corre en CI: se lanza a mano con
 * `CAPTURAS=1 npx playwright test --grep @capturas --project=escritorio`.
 * - La web, contra producción: `E2E_URL=https://garajeruta.marcovinir.dev … --grep "@capturas web"`.
 * - El panel, contra una build local con datos de `sembrar` (inicia sesión con la clave local).
 *   Antes: `actualizar_tipo_cambio` (si no, sale el aviso de tipo de cambio viejo) y algunos
 *   tiquetes y consultas por WhatsApp, para que Tiquetes y Reportes no salgan vacíos:
 *   `E2E_URL=http://localhost:3001 … --grep "@capturas panel"`.
 */
test.skip(!process.env.CAPTURAS, "Solo a mano, con CAPTURAS=1.");

const ANCHOS = [
  { ancho: 360, alto: 780 },
  { ancho: 1280, alto: 800 },
];
const CARPETA = "../docs/capturas";

async function capturar(page: Page, nombre: string, ruta: string, listo: () => Promise<void>) {
  for (const { ancho, alto } of ANCHOS) {
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto(ruta);
    await listo();
    // Que carguen las fotos visibles antes de la captura (el panel nunca deja la red quieta:
    // `networkidle` no sirve).
    await page.waitForFunction(
      () =>
        [...document.images]
          .filter((img) => {
            const caja = img.getBoundingClientRect();
            return caja.bottom > 0 && caja.top < innerHeight && caja.width > 0;
          })
          .every((img) => img.complete && img.naturalWidth > 0),
      undefined,
      { timeout: 20_000 },
    );
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: `${CARPETA}/${nombre}-${ancho}.jpg`,
      type: "jpeg",
      quality: 82,
    });
  }
}

test("@capturas web: inicio, listado y ficha", async ({ page, request }) => {
  const [, auto] = await autosDisponibles(request);
  await capturar(page, "inicio", "/", () =>
    expect(page.getByRole("heading", { level: 1 })).toBeVisible(),
  );
  await capturar(page, "autos", "/autos", () =>
    expect(page.getByRole("heading", { level: 1 })).toBeVisible(),
  );
  await capturar(page, "ficha", auto.ruta, () =>
    expect(page.getByRole("heading", { level: 1, name: auto.titulo })).toBeVisible(),
  );
});

test("@capturas panel: listado y formulario", async ({ page, request }) => {
  const [auto] = await autosDisponibles(request);
  const id = auto.ruta.split("-").pop();
  await entrar(page);
  // Esperar la lista ya cargada (el contador «N artículos» sale con los datos, no con el esqueleto).
  await capturar(page, "panel-listado", `${RUTA_PANEL}/articulos?tipo=auto`, () =>
    expect(page.getByRole("status").filter({ hasText: /\d+ artículos?/ })).toBeVisible(),
  );
  await capturar(page, "panel-formulario", `${RUTA_PANEL}/articulos/${id}`, () =>
    expect(page.getByLabel("Título", { exact: true })).toHaveValue(auto.titulo),
  );
  await capturar(page, "panel-tiquetes", `${RUTA_PANEL}/tiquetes`, () =>
    expect(page.getByRole("article").first()).toBeVisible(),
  );
  await capturar(page, "panel-reportes", `${RUTA_PANEL}/reportes`, () =>
    expect(page.getByRole("heading", { name: "Más consultados por WhatsApp" })).toBeVisible(),
  );
});
