from django.db import models
from django.conf import settings


# one income entry
class Income(models.Model):
    SOURCES = [
        ("pocket_money", "Pocket Money"),
        ("scholarship", "Scholarship"),
        ("freelance", "Freelance"),
        ("other", "Other"),
    ]

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    source = models.CharField(max_length=20, choices=SOURCES)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    note = models.CharField(max_length=200, blank=True)
    date = models.DateField()

    def __str__(self):
        return self.user.username + " - " + str(self.amount)