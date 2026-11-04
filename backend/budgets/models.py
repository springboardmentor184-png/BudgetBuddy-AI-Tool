from django.db import models
from django.conf import settings
from expenses.models import Category


# monthly budget of a user
# if category is empty, it is the overall budget for that month
class Budget(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    category = models.ForeignKey(Category, on_delete=models.CASCADE, null=True, blank=True)
    month = models.IntegerField()
    year = models.IntegerField()
    limit = models.DecimalField(max_digits=10, decimal_places=2)

    def __str__(self):
        return self.user.username + " - " + str(self.month) + "/" + str(self.year)