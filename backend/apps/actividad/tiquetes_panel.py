"""Panel de tiquetes de interés: encontrarlos por código y cerrarlos sin ir al inventario."""

from django.db import transaction
from django.db.models import Prefetch, Q
from django.utils import timezone
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.articulos import services
from apps.articulos.models import EstadoArticulo, Foto
from apps.articulos.presentacion import ruta_publica
from apps.articulos.serializers_publicos import foto_json
from apps.comun.errores import Conflicto
from apps.comun.permisos import tiene_permiso
from apps.cuentas.permisos import TIQUETES_ATENDER, TIQUETES_VER

from .models import EstadoTiquete, Tiquete

YA_CERRADO = "Este tiquete ya se cerró."
SIN_ARTICULO = "El artículo de este tiquete ya no existe."
YA_RESERVADO = "Este artículo ya está reservado."
YA_VENDIDO = "Este artículo ya se vendió."
RESULTADOS = {EstadoTiquete.NO_VENDIDO, EstadoTiquete.RESERVADO, EstadoTiquete.VENDIDO}


class TiqueteSerializer(serializers.ModelSerializer):
    estado_texto = serializers.CharField(source="get_estado_display", read_only=True)
    seccion = serializers.SerializerMethodField()
    articulo = serializers.SerializerMethodField()
    cerrado_por = serializers.SerializerMethodField()

    class Meta:
        model = Tiquete
        fields = [
            "id",
            "codigo",
            "estado",
            "estado_texto",
            "creado_en",
            "cerrado_en",
            "cerrado_por",
            "seccion",
            "dispositivo",
            "nombre",
            "telefono",
            "notas",
            "articulo",
        ]
        read_only_fields = ["codigo", "estado", "creado_en", "cerrado_en", "dispositivo"]
        extra_kwargs = {
            "nombre": {"max_length": 150},
            "telefono": {"max_length": 30},
            "notas": {"max_length": 2000},
        }

    def to_representation(self, tiquete):
        datos = super().to_representation(tiquete)
        # La cuenta demo es pública: no ve los datos que el patio anota de sus clientes.
        request = self.context.get("request")
        if request is not None and not request.user.tiene_permiso(TIQUETES_ATENDER):
            datos.update(nombre=None, telefono=None, notas=None)
        return datos

    def get_seccion(self, tiquete) -> str:
        return (tiquete.origen or {}).get("seccion", "")

    def get_cerrado_por(self, tiquete) -> dict | None:
        usuario = tiquete.cerrado_por
        return {"id": usuario.pk, "nombre": str(usuario)} if usuario else None

    def get_articulo(self, tiquete) -> dict:
        articulo = tiquete.articulo
        if articulo is None:
            return {"id": None, "titulo": tiquete.titulo_articulo or "Artículo eliminado"}
        fotos = list(articulo.fotos.all())
        return {
            "id": articulo.pk,
            "titulo": articulo.titulo,
            "tipo": articulo.tipo,
            "estado": articulo.estado,
            "agotado": articulo.agotado,
            "precio_colones": articulo.precio_colones,
            "ruta": ruta_publica(articulo),
            "foto": foto_json(fotos[0] if fotos else None),
        }


class TiquetesPanelViewSet(mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    serializer_class = TiqueteSerializer
    http_method_names = ["get", "patch", "post", "head", "options"]

    permission_classes = [tiene_permiso(TIQUETES_VER)]

    def get_permissions(self):
        extra = [] if self.action in ("list", "resumen") else [tiene_permiso(TIQUETES_ATENDER)]
        return [clase() for clase in [*self.permission_classes, *extra]]

    def get_queryset(self):
        qs = Tiquete.objects.select_related("articulo__repuesto", "cerrado_por").prefetch_related(
            Prefetch("articulo__fotos", queryset=Foto.objects.order_by("orden"))
        )
        if self.action != "list":
            return qs
        params = self.request.query_params
        if params.get("estado") == "cerrados":
            qs = qs.exclude(estado=EstadoTiquete.ABIERTO).order_by("-cerrado_en", "-id")
        else:
            qs = qs.filter(estado=EstadoTiquete.ABIERTO).order_by("-creado_en", "-id")
        if q := (params.get("q") or "").strip()[:100]:
            qs = qs.filter(
                Q(codigo__iexact=q)
                | Q(origen__codigo__iexact=q)
                | Q(articulo__titulo__icontains=q)
                | Q(titulo_articulo__icontains=q)
            )
        return qs

    @action(detail=False, methods=["get"])
    def resumen(self, request):
        return Response({"abiertos": Tiquete.objects.filter(estado=EstadoTiquete.ABIERTO).count()})

    @action(detail=True, methods=["post"])
    def cerrar(self, request, pk=None):
        resultado = serializers.ChoiceField(choices=sorted(RESULTADOS)).run_validation(
            request.data.get("resultado")
        )
        with transaction.atomic():
            tiquete = Tiquete.objects.select_for_update().get(pk=self.get_object().pk)
            if tiquete.estado != EstadoTiquete.ABIERTO:
                raise Conflicto(YA_CERRADO)
            articulo = tiquete.articulo
            if resultado != EstadoTiquete.NO_VENDIDO and articulo is None:
                raise Conflicto(SIN_ARTICULO)
            if articulo is not None and articulo.estado == EstadoArticulo.VENDIDO:
                if resultado != EstadoTiquete.NO_VENDIDO:
                    raise Conflicto(YA_VENDIDO)
            # Las acciones del inventario: quedan en el historial y avisan a la web.
            if resultado == EstadoTiquete.RESERVADO:
                if articulo.estado == EstadoArticulo.RESERVADO:
                    raise Conflicto(YA_RESERVADO)
                services.cambiar_estado(articulo, EstadoArticulo.RESERVADO, request.user)
            elif resultado == EstadoTiquete.VENDIDO:
                services.vender(articulo, request.user, 1)
            tiquete.estado = resultado
            tiquete.cerrado_en = timezone.now()
            tiquete.cerrado_por = request.user
            tiquete.save(update_fields=["estado", "cerrado_en", "cerrado_por"])
        return Response(self.get_serializer(self.get_queryset().get(pk=tiquete.pk)).data)
