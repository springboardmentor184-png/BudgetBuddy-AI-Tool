from django.db import migrations

names = ["Food", "Travel", "Shopping", "Education", "Entertainment", "Miscellaneous"]


# creates the default categories (the ones with no user)
def add_default_categories(apps, schema_editor):
    Category = apps.get_model("expenses", "Category")
    for name in names:
        Category.objects.get_or_create(name=name, user=None)


class Migration(migrations.Migration):

    dependencies = [
        ("expenses", "0002_alter_category_options"),
    ]

    operations = [
        migrations.RunPython(add_default_categories, migrations.RunPython.noop),
    ]