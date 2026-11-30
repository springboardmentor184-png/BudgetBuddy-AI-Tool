from django.contrib import admin

from .models import Budget, Expense, Income, Notification, Profile, SavingsGoal

admin.site.register([Profile, Income, Expense, Budget, SavingsGoal, Notification])
