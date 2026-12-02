import segno
from django.test import override_settings

from apps.articulos.etiquetas import qr_svg
from apps.articulos.models import Compatibilidad
from apps.articulos.tests.fabricas import crear_auto, crear_repuesto, modelo
from apps.comun.pruebas import cliente_de
from apps.cuentas.models import Usuario

URL = "/api/v1/panel/etiquetas/"


def cliente(rol="demo"):
    usuario = Usuario.objects.crear_usuario(f"{rol}@x.test", rol.title(), "X", rol, activo=True)
    return cliente_de(usuario)


@override_settings(FRONTEND_URL="https://garajeruta.test")
def test_etiquetas_en_orden_con_qr_a_la_ficha(db, django_assert_max_num_queries):
    auto = crear_auto(precio=8_500_000)
    repuesto = crear_repuesto(titulo="Alternador Hyundai Accent", numero_parte="37300")
    Compatibilidad.objects.create(
        repuesto=repuesto.repuesto,
        modelo=modelo("Hyundai", "Accent"),
        anio_desde=2012,
        anio_hasta=2017,
    )
    c = cliente()
    with django_assert_max_num_queries(12):
        r = c.get(URL, {"ids": f"{repuesto.id},{auto.id},999999,{auto.id}"})
    assert r.status_code == 200
    rep, aut = r.json()
    assert aut["url"] == f"https://garajeruta.test/autos/toyota-corolla-2015-{auto.id}"
    assert aut["datos"] == ["2015", "120 000 km", "Automática", "Gasolina"]
    assert aut["precio_colones"] == 8_500_000
    assert rep["datos"] == ["Usado", "N.º 37300", "Para Hyundai Accent 2012–2017"]
    # El QR codifica la URL canónica de la ficha.
    assert aut["qr_svg"] == qr_svg(aut["url"])
    assert aut["qr_svg"].startswith("<svg") and "<path" in aut["qr_svg"]


def test_qr_corrige_errores_nivel_m():
    qr = segno.make("https://garajeruta.test/autos/x-1", error="m", boost_error=False)
    assert qr.error == "M"
    assert qr_svg("https://garajeruta.test/autos/x-1") != qr_svg(
        "https://garajeruta.test/autos/x-2"
    )


def test_validaciones_y_permisos(db):
    c = cliente()
    assert c.get(URL).status_code == 400
    assert c.get(URL, {"ids": "1,a"}).status_code == 400
    assert c.get(URL, {"ids": ",".join(str(i) for i in range(1, 62))}).status_code == 400
    assert cliente_de().get(URL, {"ids": "1"}).status_code == 403
