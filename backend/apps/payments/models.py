from django.conf import settings
from django.db import models

from common.models import TimeStampedModel

STATUS_CHOICES = [
    ('created', 'Created'),
    ('paid', 'Paid'),
]


class Payment(TimeStampedModel):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    order_id = models.CharField(max_length=100, unique=True)
    payment_id = models.CharField(max_length=100, blank=True)
    amount = models.PositiveIntegerField()
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='created')

    def __str__(self):
        return self.user.username + ' - ' + self.order_id + ' - ' + self.status