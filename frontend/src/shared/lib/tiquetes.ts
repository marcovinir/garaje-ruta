const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const UN_DIA = 24 * 60 * 60 * 1000;

function generarCodigo(): string {
  // Hay 32 símbolos, así que los bytes se distribuyen uniformemente entre ellos.
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return "GR-" + Array.from(bytes, (b) => ALFABETO[b % ALFABETO.length]).join("");
}

export function codigoDeTiquete(articulo: number): string {
  const ahora = Date.now();
  const clave = "tiquete-" + articulo;
  try {
    const guardado = JSON.parse(localStorage.getItem(clave) ?? "null");
    if (
      typeof guardado?.codigo === "string" &&
      /^GR-[A-HJ-NP-Z2-9]{4}$/.test(guardado.codigo) &&
      typeof guardado.creado === "number" &&
      guardado.creado <= ahora &&
      ahora - guardado.creado < UN_DIA
    )
      return guardado.codigo;
  } catch {
    // El código igual se puede generar con el almacenamiento bloqueado o dañado.
  }

  const codigo = generarCodigo();
  try {
    localStorage.setItem(clave, JSON.stringify({ codigo, creado: ahora }));
  } catch {
    // La referencia del mensaje funciona sin deduplicación local.
  }
  return codigo;
}
