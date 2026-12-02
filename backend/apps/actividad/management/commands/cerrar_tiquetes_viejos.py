from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.actividad.models import EstadoTiquete, Tiquete


class Command(BaseCommand):
    help = "Cierra como sin respuesta los tiquetes abiertos desde hace más de siete días."

    def handle(self, *args, **options):
        ahora = timezone.now()
        cantidad = Tiquete.objects.filter(
            estado=EstadoTiquete.ABIERTO,
            creado_en__lt=ahora - timedelta(days=7),
        ).update(estado=EstadoTiquete.SIN_RESPUESTA, cerrado_en=ahora)
        self.stdout.write(f"Tiquetes cerrados sin respuesta: {cantidad}")
