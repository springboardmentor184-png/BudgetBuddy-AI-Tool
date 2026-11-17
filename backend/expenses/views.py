from django.db.models import Q
from rest_framework import viewsets
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated

from notifications.emails import send_expense_email
from notifications.utils import check_budget_alerts
from .models import Category, Expense
from .serializers import CategorySerializer, ExpenseSerializer


# categories: default ones (user is empty) + the user's own
class CategoryViewSet(viewsets.ModelViewSet):
    serializer_class = CategorySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return Category.objects.filter(Q(user=None) | Q(user=self.request.user))

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    def perform_update(self, serializer):
        # default categories should not be changed
        if serializer.instance.user is None:
            raise PermissionDenied("You can't edit default categories")
        serializer.save()

    def perform_destroy(self, instance):
        if instance.user is None:
            raise PermissionDenied("You can't delete default categories")
        instance.delete()


# expenses: each user sees only their own
class ExpenseViewSet(viewsets.ModelViewSet):
    serializer_class = ExpenseSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        expenses = Expense.objects.filter(user=self.request.user)

        # optional filters like ?month=11&year=2026&category=1
        month = self.request.query_params.get("month")
        year = self.request.query_params.get("year")
        category = self.request.query_params.get("category")

        if month:
            expenses = expenses.filter(date__month=month)
        if year:
            expenses = expenses.filter(date__year=year)
        if category:
            expenses = expenses.filter(category=category)

        return expenses.order_by("-date")

    def perform_create(self, serializer):
        expense = serializer.save(user=self.request.user)

        # email about the new expense
        send_expense_email(expense)

        # check if any budget crossed its limit
        check_budget_alerts(self.request.user, expense.date.month, expense.date.year)

    def perform_update(self, serializer):
        expense = serializer.save()
        check_budget_alerts(self.request.user, expense.date.month, expense.date.year)