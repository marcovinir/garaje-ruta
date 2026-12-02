"""Etiquetas imprimibles con QR a la ficha pública (para el parabrisas o el estante)."""

import io

import segno
from django.conf import settings
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.actividad.models import TipoCambio
from apps.comun.permisos import tiene_permiso
from apps.cuentas.permisos import ARTICULOS_VER

from .marketplace import miles
from .models import TipoArticulo
from .presentacion import precio_usd, ruta_publica
from .selectors import articulo_con_relaciones
from .serializers_publicos import resumen_compatibilidad

MAX_ETIQUETAS = 60


def qr_svg(url: str) -> str:
    """SVG del QR: corrección M (aguanta ~15 % sucio o rayado) y zona tranquila de 4 módulos."""
    qr = segno.make(url, error="m", boost_error=False)
    salida = io.BytesIO()
    qr.save(salida, kind="svg", border=4, xmldecl=False, svgns=True, omitsize=True)
    return salida.getvalue().decode()


def datos_clave(articulo) -> list[str]:
    if articulo.tipo == TipoArticulo.AUTO:
        auto = articulo.auto
        return [
            str(auto.anio),
            f"{miles(auto.kilometraje)} km",
            auto.transmision.nombre,
            auto.combustible.nombre,
        ]
    repuesto = articulo.repuesto
    datos = [repuesto.get_condicion_display()]
    if repuesto.numero_parte:
        datos.append(f"N.º {repuesto.numero_parte}")
    if compatibilidad := resumen_compatibilidad(repuesto):
        datos.append(f"Para {compatibilidad}")
    return datos


class Ids(serializers.Serializer):
    ids = serializers.RegexField(r"^\d{1,12}(,\d{1,12})*$", max_length=1000)


class EtiquetasPanelView(APIView):
    """GET ?ids=3,1,2 → una etiqueta por artículo, en ese orden (los que no existen se omiten)."""

    permission_classes = [tiene_permiso(ARTICULOS_VER)]

    def get(self, request):
        entrada = Ids(data=request.query_params)
        entrada.is_valid(raise_exception=True)
        ids = list(dict.fromkeys(int(i) for i in entrada.validated_data["ids"].split(",")))
        if len(ids) > MAX_ETIQUETAS:
            raise serializers.ValidationError(
                {"ids": [f"Se pueden imprimir hasta {MAX_ETIQUETAS} etiquetas a la vez."]}
            )
        articulos = articulo_con_relaciones().in_bulk(ids)
        tipo_cambio = TipoCambio.vigente()
        etiquetas = []
        for pk in ids:
            if (articulo := articulos.get(pk)) is None:
                continue
            ruta = ruta_publica(articulo)
            etiquetas.append(
                {
                    "id": articulo.pk,
                    "tipo": articulo.tipo,
                    "titulo": articulo.titulo,
                    "estado": articulo.estado,
                    "precio_colones": articulo.precio_colones,
                    "precio_usd": precio_usd(articulo.precio_colones, tipo_cambio),
                    "datos": datos_clave(articulo),
                    "url": f"{settings.FRONTEND_URL}{ruta}",
                    "qr_svg": qr_svg(f"{settings.FRONTEND_URL}{ruta}"),
                }
            )
        return Response(etiquetas)
