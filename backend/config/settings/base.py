"""Configuración común a todos los entornos."""

import os
from pathlib import Path

import dj_database_url

BASE_DIR = Path(__file__).resolve().parent.parent.parent

SECRET_KEY = os.environ.get("SECRET_KEY", "")
DEBUG = False
ALLOWED_HOSTS = [h for h in os.environ.get("ALLOWED_HOSTS", "").split(",") if h]

INSTALLED_APPS = [
    "django.contrib.contenttypes",
    "django.contrib.auth",
    "django.contrib.sessions",
    "django.contrib.postgres",
    "rest_framework",
    "apps.comun",
    "apps.cuentas",
    "apps.catalogos",
    "apps.articulos",
    "apps.actividad",
    "apps.negocio",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

# Solo para las plantillas de los correos (la API responde JSON).
TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {},
    }
]
WSGI_APPLICATION = "config.wsgi.application"

DATABASES = {"default": dj_database_url.config(conn_max_age=0)}
DATABASES["default"]["DISABLE_SERVER_SIDE_CURSORS"] = True

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "es"
TIME_ZONE = "America/Costa_Rica"
USE_I18N = True
USE_TZ = True

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

AUTH_USER_MODEL = "cuentas.Usuario"

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework.authentication.SessionAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_PAGINATION_CLASS": "apps.comun.paginacion.PaginacionEstandar",
    "PAGE_SIZE": 20,
    "EXCEPTION_HANDLER": "apps.comun.errores.manejador_excepciones",
    "DEFAULT_THROTTLE_CLASSES": ["apps.comun.throttles.LimitePorAlcance"],
    "DEFAULT_THROTTLE_RATES": {
        "login": "10/min",
        "publico": "120/min",
        "vistas": "30/min",
        "eventos": "600/min",
    },
}

SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_HTTPONLY = False
CSRF_TRUSTED_ORIGINS = [o for o in os.environ.get("CSRF_TRUSTED_ORIGINS", "").split(",") if o]

FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:3000")
# Ruta pública del panel (igual a NEXT_PUBLIC_PANEL_RUTA del frontend): enlaces de los correos.
PANEL_RUTA = os.environ.get("PANEL_RUTA", "/panel").rstrip("/")

# `sembrar` solo acepta la clave de ejemplo del admin donde esto es True (desarrollo).
SEMILLA_CLAVE_LOCAL_PERMITIDA = False

# Fotos en Cloudinary (CLOUDINARY_URL); las pruebas usan el almacén en memoria.
# En el job E2E de CI se usa el almacén en memoria (sin Cloudinary).
ALMACEN_FOTOS = os.environ.get("ALMACEN_FOTOS", "apps.articulos.fotos.AlmacenCloudinary")

# Revalidación de Next por etiquetas (vacío = no avisa, p. ej. en local).
REVALIDACION_SECRETO = os.environ.get("REVALIDACION_SECRETO", "")
REVALIDADOR = "apps.comun.revalidacion.RevalidadorHttp"

# Fuentes del tipo de cambio, en orden (se usa la primera que responda).
TIPO_CAMBIO_PROVEEDORES = ["apps.actividad.tipo_cambio.OpenErApi"]

# Next se identifica con X-Servidor-Next para no agotar el límite por IP (vacío = nadie).
SERVIDOR_NEXT_SECRETO = os.environ.get("SERVIDOR_NEXT_SECRETO", "")

NOTIFICADOR = "apps.comun.notificaciones.NotificadorCorreo"
DEFAULT_FROM_EMAIL = os.environ.get(
    "DEFAULT_FROM_EMAIL", "Garaje Ruta <no-responder@garajeruta.test>"
)
