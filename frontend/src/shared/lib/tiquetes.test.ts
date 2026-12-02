import { afterEach, expect, it, vi } from "vitest";

import { codigoDeTiquete } from "./tiquetes";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
});

it("reutiliza el código por artículo durante 24 horas", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-26T14:00:00Z"));
  const azar = vi.spyOn(crypto, "getRandomValues");
  const primero = codigoDeTiquete(17);
  expect(primero).toMatch(/^GR-[A-HJ-NP-Z2-9]{4}$/);
  vi.advanceTimersByTime(24 * 60 * 60 * 1000 - 1);
  expect(codigoDeTiquete(17)).toBe(primero);
  expect(azar).toHaveBeenCalledTimes(1);
  codigoDeTiquete(18);
  vi.advanceTimersByTime(1);
  codigoDeTiquete(17);
  expect(azar).toHaveBeenCalledTimes(3);
});

it("sigue generando códigos si el almacenamiento no está disponible", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("almacenamiento bloqueado");
  });
  expect(codigoDeTiquete(17)).toMatch(/^GR-[A-HJ-NP-Z2-9]{4}$/);
});
