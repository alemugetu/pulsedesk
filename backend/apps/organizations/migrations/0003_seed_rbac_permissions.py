from django.db import migrations


def seed_rbac_permissions_and_roles(apps, schema_editor):
    from organizations.services import RBACService
    from organizations.models import Organization

    RBACService.seed_permissions()
    for org in Organization.objects.all():
        RBACService.seed_system_roles(org)


def reverse_noop(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ("organizations", "0002_rbac"),
    ]

    operations = [
        migrations.RunPython(seed_rbac_permissions_and_roles, reverse_noop),
    ]
