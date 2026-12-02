from secrets import choice

from django.db import transaction

from .models import EventoComercial, TipoEvento, Tiquete

ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def generar_codigo():
    return "GR-" + "".join(choice(ALFABETO) for _ in range(4))


@transaction.atomic
def guardar_evento(datos):
    evento = EventoComercial.objects.create(**datos)
    codigo = evento.contexto.get("codigo")
    if evento.tipo != TipoEvento.CLIC_WHATSAPP or evento.articulo_id is None or not codigo:
        return None

    # La referencia reservada serializa las colisiones de ese código entre artículos.
    art = evento.articulo
    campos = {
        "articulo": art,
        "titulo_articulo": art.titulo,
        "origen": evento.contexto,
        "dispositivo": evento.dispositivo,
    }
    tiquete, nuevo = Tiquete.objects.select_for_update().get_or_create(
        codigo=codigo, defaults=campos
    )
    if nuevo or tiquete.articulo_id == art.pk:
        return tiquete

    previo = Tiquete.objects.filter(articulo=art, origen__codigo=codigo).first()
    if previo is not None:
        return previo
    for _ in range(20):
        alterno, creado = Tiquete.objects.get_or_create(codigo=generar_codigo(), defaults=campos)
        if creado:
            return alterno

    # Si el espacio de referencias se agotara, la consulta todavía queda registrada.
    return None
