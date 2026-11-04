from django.db import models
from django.conf import settings


# categories like Food, Travel etc.
# if user is empty, it is a default category for everyone
class Category(models.Model):
    name = models.CharField(max_length=50)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True)
    class Meta:
        verbose_name_plural = "categories"
    def __str__(self):
        return self.name


# one expense entry
class Expense(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    note = models.CharField(max_length=200, blank=True)
    date = models.DateField()

    def __str__(self):
        return self.user.username + " - " + str(self.amount)