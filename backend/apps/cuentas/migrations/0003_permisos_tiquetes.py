from django.db import migrations

NUEVOS = {
    "tiquetes.ver": "Ver los tiquetes de interés",
    "tiquetes.atender": "Cerrar los tiquetes de interés y anotar sus datos",
}
POR_ROL = {
    "admin": ["tiquetes.ver", "tiquetes.atender"],
    "colaborador": ["tiquetes.ver", "tiquetes.atender"],
    "demo": ["tiquetes.ver"],
}


def agregar(apps, schema_editor):
    Rol = apps.get_model("cuentas", "Rol")
    Permiso = apps.get_model("cuentas", "Permiso")
    RolPermiso = apps.get_model("cuentas", "RolPermiso")
    permisos = {
        codigo: Permiso.objects.update_or_create(codigo=codigo, defaults={"descripcion": texto})[0]
        for codigo, texto in NUEVOS.items()
    }
    for nombre, codigos in POR_ROL.items():
        rol = Rol.objects.filter(nombre=nombre).first()
        if rol is None:
            continue
        for codigo in codigos:
            RolPermiso.objects.get_or_create(rol=rol, permiso=permisos[codigo])


def quitar(apps, schema_editor):
    apps.get_model("cuentas", "Permiso").objects.filter(codigo__in=NUEVOS).delete()


class Migration(migrations.Migration):
    dependencies = [("cuentas", "0002_roles_y_permisos")]

    operations = [migrations.RunPython(agregar, quitar)]
