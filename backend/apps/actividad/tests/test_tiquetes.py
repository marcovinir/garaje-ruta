from datetime import timedelta
from io import StringIO

import pytest
from django.core.management import call_command
from django.utils import timezone
from rest_framework.test import APIClient

from apps.articulos.tests.fabricas import crear_auto


def enviar(codigo, articulo=None, tipo="whatsapp_click"):
    datos = {
        "tipo": tipo,
        "dispositivo": "celular",
        "contexto": {"codigo": codigo, "pagina": "ficha_auto", "seccion": "ficha"},
    }
    if articulo is not None:
        datos["articulo"] = articulo.pk
    return APIClient().post("/api/v1/eventos/", datos, format="json", REMOTE_ADDR="192.0.2.99")


def test_clic_crea_un_tiquete_y_acciones_especificas_no_lo_duplican(db):
    from apps.actividad.models import EventoComercial, Tiquete

    auto = crear_auto()
    primera = enviar("GR-7K2Q", auto)
    assert primera.status_code == 204
    assert primera.headers["X-Tiquete-Codigo"] == "GR-7K2Q"
    assert not primera.cookies
    assert enviar("GR-7K2Q", auto).headers["X-Tiquete-Codigo"] == "GR-7K2Q"
    assert enviar("GR-7K2Q", auto, "visit_request").status_code == 204
    assert enviar("GR-7K2Q").status_code == 400
    tiquete = Tiquete.objects.get()
    assert tiquete.codigo == "GR-7K2Q"
    assert tiquete.articulo == auto
    assert tiquete.estado == "abierto"
    assert tiquete.origen == {"codigo": "GR-7K2Q", "pagina": "ficha_auto", "seccion": "ficha"}
    assert tiquete.dispositivo == "celular"
    assert tiquete.nombre == tiquete.telefono == tiquete.notas == ""
    assert EventoComercial.objects.count() == 3


def test_colision_con_otro_articulo_reasigna_sin_duplicar(db, monkeypatch):
    from apps.actividad.models import Tiquete

    primero, segundo = crear_auto(), crear_auto()
    assert enviar("GR-7K2Q", primero).status_code == 204
    monkeypatch.setattr("apps.actividad.tiquetes.generar_codigo", lambda: "GR-HL3T")
    for _ in range(2):
        assert enviar("GR-7K2Q", segundo).headers["X-Tiquete-Codigo"] == "GR-HL3T"
    assert dict(Tiquete.objects.values_list("codigo", "articulo_id")) == {
        "GR-7K2Q": primero.id,
        "GR-HL3T": segundo.id,
    }


@pytest.mark.parametrize("codigo", ["GR-1000", "GR-7K2QQ", "gr-7K2Q", "GR-7K2Q\n", 42])
def test_rechaza_referencia_invalida(db, codigo):
    assert enviar(codigo, crear_auto()).status_code == 400


def test_cierra_solo_abiertos_de_mas_de_siete_dias(db):
    from apps.actividad.models import Tiquete

    hoy = timezone.now()
    a = crear_auto()
    for codigo, dias, estado in [
        ("GR-AAAA", 8, "abierto"),
        ("GR-BBBB", 6, "abierto"),
        ("GR-CCCC", 12, "vendido"),
    ]:
        t = Tiquete.objects.create(codigo=codigo, articulo=a, dispositivo="celular", estado=estado)
        Tiquete.objects.filter(pk=t.pk).update(creado_en=hoy - timedelta(days=dias))
    call_command("cerrar_tiquetes_viejos", stdout=StringIO())
    call_command("cerrar_tiquetes_viejos", stdout=StringIO())
    cerrado, reciente, vendido = (
        Tiquete.objects.get(codigo=c) for c in ["GR-AAAA", "GR-BBBB", "GR-CCCC"]
    )
    assert cerrado.estado == "sin_respuesta" and cerrado.cerrado_en is not None
    assert cerrado.cerrado_por is None
    assert reciente.estado == "abierto" and reciente.cerrado_en is None
    assert vendido.estado == "vendido"


def test_tope_por_articulo_y_hora(db, monkeypatch):
    from apps.actividad import tiquetes
    from apps.actividad.models import EventoComercial, Tiquete

    monkeypatch.setattr(tiquetes, "TOPE_POR_ARTICULO_HORA", 2)
    auto, otro = crear_auto(), crear_auto()
    for codigo in ("GR-AAAA", "GR-BBBB", "GR-CCCC"):
        assert enviar(codigo, auto).status_code == 204
    # El mismo código sigue respondiendo con su tiquete; el tercero ya no abre uno nuevo.
    assert enviar("GR-AAAA", auto).headers["X-Tiquete-Codigo"] == "GR-AAAA"
    assert "X-Tiquete-Codigo" not in enviar("GR-DDDD", auto).headers
    assert set(Tiquete.objects.values_list("codigo", flat=True)) == {"GR-AAAA", "GR-BBBB"}
    assert EventoComercial.objects.filter(articulo=auto).count() == 5  # las consultas sí cuentan
    assert enviar("GR-EEEE", otro).headers["X-Tiquete-Codigo"] == "GR-EEEE"


def test_tope_total_por_hora(db, monkeypatch):
    from apps.actividad import tiquetes

    monkeypatch.setattr(tiquetes, "TOPE_TOTAL_HORA", 1)
    assert enviar("GR-AAAA", crear_auto()).headers["X-Tiquete-Codigo"] == "GR-AAAA"
    assert "X-Tiquete-Codigo" not in enviar("GR-BBBB", crear_auto()).headers
