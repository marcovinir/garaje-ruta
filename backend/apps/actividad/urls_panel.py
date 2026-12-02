from django.urls import path
from rest_framework.routers import SimpleRouter

from .reportes import ReportesPanelView
from .tiquetes_panel import TiquetesPanelViewSet
from .views_panel import AutoresHistorialView, HistorialPanelView

router = SimpleRouter()
router.register("tiquetes", TiquetesPanelViewSet, basename="panel-tiquetes")

urlpatterns = [
    path("reportes/", ReportesPanelView.as_view(), name="panel-reportes"),
    path("historial/usuarios/", AutoresHistorialView.as_view(), name="panel-historial-usuarios"),
    path("historial/", HistorialPanelView.as_view(), name="panel-historial"),
    *router.urls,
]
