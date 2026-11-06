from django.db import models
from django.conf import settings


# one message shown to the user, like a budget alert
class Notification(models.Model):
    KINDS = [
        ("budget", "Budget"),
        ("goal", "Goal"),
        ("report", "Report"),
        ("general", "General"),
    ]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    kind = models.CharField(max_length=10, choices=KINDS, default="general")
    message = models.CharField(max_length=255)

    # used to stop the same alert from coming again and again
    key = models.CharField(max_length=100, blank=True)

    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.message