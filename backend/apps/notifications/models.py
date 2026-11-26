from django.conf import settings
from django.db import models
from django.db.models import Q


class Notification(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    title = models.CharField(max_length=120)
    message = models.TextField()
    is_read = models.BooleanField(default=False)
    notification_type = models.CharField(max_length=30, default="general", blank=True)
    dedupe_key = models.CharField(max_length=160, default="", blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "users_notification"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=("user", "dedupe_key"),
                condition=~Q(dedupe_key=""),
                name="notification_owner_dedupe_key_unique",
            ),
        ]

    def __str__(self):
        return self.title


class FCMDevice(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="fcm_devices")
    token = models.CharField(max_length=512, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "notifications_fcmdevice"

    def __str__(self):
        return f"FCM device for {self.user_id}"
