import pytest

from apps.actividad.models import AccionHistorial, HistorialCambio, Tiquete, Venta
from apps.articulos.models import EstadoArticulo, Foto
from apps.articulos.tests.fabricas import crear_auto, crear_repuesto
from apps.comun.pruebas import cliente_de
from apps.cuentas.models import Usuario

URL = "/api/v1/panel/tiquetes/"


def cliente(rol: str = "admin"):
    usuario = Usuario.objects.crear_usuario(f"{rol}@x.test", rol.title(), "X", rol, activo=True)
    return cliente_de(usuario)


def tiquete(articulo, codigo="GR-7K2Q", **campos):
    return Tiquete.objects.create(
        codigo=codigo,
        articulo=articulo,
        titulo_articulo=articulo.titulo if articulo else "",
        dispositivo="celular",
        origen={"codigo": codigo, "seccion": "ficha"},
        **campos,
    )


def test_lista_abiertos_con_foto_y_busca_por_codigo(db, django_assert_max_num_queries):
    auto = crear_auto()
    Foto.objects.create(articulo=auto, public_id="g/2", ancho=1, alto=1, orden=2)
    Foto.objects.create(articulo=auto, public_id="g/1", ancho=1, alto=1, orden=1)
    for n, codigo in enumerate(["GR-AAAA", "GR-BBBB", "GR-CCCC"]):
        tiquete(crear_auto(titulo=f"Auto {n}"), codigo)
    tiquete(auto, "GR-7K2Q")
    tiquete(auto, "GR-ZZZZ", estado="no_vendido")
    c = cliente()
    with django_assert_max_num_queries(8):
        datos = c.get(URL).json()
    assert datos["count"] == 4
    primero = datos["results"][0]
    assert primero["codigo"] == "GR-7K2Q"
    assert primero["seccion"] == "ficha"
    assert primero["articulo"]["foto"]["public_id"] == "g/1"
    assert primero["articulo"]["ruta"] == f"/autos/toyota-corolla-2015-{auto.id}"
    assert [t["codigo"] for t in c.get(URL, {"q": "gr-7k2q"}).json()["results"]] == ["GR-7K2Q"]
    assert c.get(URL, {"q": "Auto 1"}).json()["count"] == 1
    cerrados = c.get(URL, {"estado": "cerrados"}).json()["results"]
    assert [t["codigo"] for t in cerrados] == ["GR-ZZZZ"]
    assert c.get(URL + "resumen/").json() == {"abiertos": 4}


@pytest.mark.parametrize(
    ("rol", "ver", "atender"), [("admin", 200, 200), ("colaborador", 200, 200), ("demo", 200, 403)]
)
def test_permisos_por_rol(db, rol, ver, atender):
    t = tiquete(crear_auto())
    c = cliente(rol)
    assert c.get(URL).status_code == ver
    assert c.get(URL + "resumen/").status_code == ver
    assert c.patch(f"{URL}{t.id}/", {"notas": "x"}, format="json").status_code == atender
    r = c.post(f"{URL}{t.id}/cerrar/", {"resultado": "no_vendido"}, format="json")
    assert r.status_code == atender
    assert cliente_de().get(URL).status_code == 403


def test_anotar_nombre_telefono_y_notas(db):
    t = tiquete(crear_auto())
    r = cliente().patch(
        f"{URL}{t.id}/",
        {"nombre": "Ana", "telefono": "8888-0000", "notas": "Viene el sábado", "codigo": "GR-XXXX"},
        format="json",
    )
    assert r.status_code == 200
    t.refresh_from_db()
    assert (t.nombre, t.telefono, t.notas, t.codigo) == (
        "Ana",
        "8888-0000",
        "Viene el sábado",
        "GR-7K2Q",
    )


def test_cerrar_vendido_registra_la_venta_y_el_historial(db):
    auto = crear_auto()
    t = tiquete(auto)
    r = cliente().post(f"{URL}{t.id}/cerrar/", {"resultado": "vendido"}, format="json")
    assert r.status_code == 200, r.json()
    assert r.json()["estado"] == "vendido"
    assert r.json()["cerrado_por"]["nombre"]
    auto.refresh_from_db()
    assert auto.estado == EstadoArticulo.VENDIDO
    assert Venta.objects.filter(articulo=auto).count() == 1
    assert HistorialCambio.objects.filter(articulo=auto, accion=AccionHistorial.VENDER).exists()


def test_cerrar_vendido_en_repuesto_vende_uno(db):
    repuesto = crear_repuesto(cantidad=3)
    t = tiquete(repuesto)
    assert (
        cliente().post(f"{URL}{t.id}/cerrar/", {"resultado": "vendido"}, format="json").status_code
        == 200
    )
    repuesto.repuesto.refresh_from_db()
    assert repuesto.repuesto.cantidad == 2


def test_cerrar_reservado_cambia_el_estado(db):
    auto = crear_auto()
    t = tiquete(auto)
    assert (
        cliente()
        .post(f"{URL}{t.id}/cerrar/", {"resultado": "reservado"}, format="json")
        .status_code
        == 200
    )
    auto.refresh_from_db()
    assert auto.estado == EstadoArticulo.RESERVADO
    assert HistorialCambio.objects.filter(accion=AccionHistorial.CAMBIAR_ESTADO).exists()


def test_conflictos(db):
    c = cliente()
    vendido = crear_auto(estado=EstadoArticulo.VENDIDO)
    for resultado in ("vendido", "reservado"):
        r = c.post(
            f"{URL}{tiquete(vendido, 'GR-' + resultado[:4].upper()).id}/cerrar/",
            {"resultado": resultado},
            format="json",
        )
        assert r.status_code == 409
        assert "ya se vendió" in r.json()["detalle"]
    reservado = tiquete(crear_auto(estado=EstadoArticulo.RESERVADO), "GR-RRRR")
    r = c.post(f"{URL}{reservado.id}/cerrar/", {"resultado": "reservado"}, format="json")
    assert r.status_code == 409
    # Ya reservado sí se puede vender.
    assert (
        c.post(f"{URL}{reservado.id}/cerrar/", {"resultado": "vendido"}, format="json").status_code
        == 200
    )
    assert (
        c.post(
            f"{URL}{reservado.id}/cerrar/", {"resultado": "no_vendido"}, format="json"
        ).status_code
        == 409
    )
    agotado = tiquete(crear_repuesto(cantidad=0), "GR-AGOT")
    assert (
        c.post(f"{URL}{agotado.id}/cerrar/", {"resultado": "vendido"}, format="json").status_code
        == 409
    )
    huerfano = tiquete(None, "GR-HUER")
    assert (
        c.post(f"{URL}{huerfano.id}/cerrar/", {"resultado": "vendido"}, format="json").status_code
        == 409
    )
    r = c.post(f"{URL}{huerfano.id}/cerrar/", {"resultado": "no_vendido"}, format="json")
    assert r.status_code == 200 and r.json()["articulo"] == {
        "id": None,
        "titulo": "Artículo eliminado",
    }
    assert (
        c.post(f"{URL}{huerfano.id}/cerrar/", {"resultado": "abierto"}, format="json").status_code
        == 400
    )
    # Un 409 no deja el tiquete a medias.
    assert Tiquete.objects.get(codigo="GR-VEND").estado == "abierto"


def test_el_demo_no_ve_los_datos_del_cliente(db):
    tiquete(crear_auto(), nombre="Ana", telefono="8888-0000", notas="Viene el sábado")
    visto = cliente("demo").get(URL).json()["results"][0]
    assert (visto["nombre"], visto["telefono"], visto["notas"]) == (None, None, None)
    assert visto["codigo"] == "GR-7K2Q"
    admin = cliente("admin").get(URL).json()["results"][0]
    assert (admin["nombre"], admin["telefono"]) == ("Ana", "8888-0000")
