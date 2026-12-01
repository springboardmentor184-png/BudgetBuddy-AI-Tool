from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("notifications", "0003_notification_email_sent_at"),
        ("notifications", "0004_fcmdevice"),
    ]

    operations = []
