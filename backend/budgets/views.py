from rest_framework import viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated

from .models import Budget
from .serializers import BudgetSerializer


class BudgetViewSet(viewsets.ModelViewSet):
    serializer_class = BudgetSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        budgets = Budget.objects.filter(user=self.request.user)

        # optional filters like ?month=11&year=2026
        month = self.request.query_params.get("month")
        year = self.request.query_params.get("year")

        if month:
            budgets = budgets.filter(month=month)
        if year:
            budgets = budgets.filter(year=year)

        return budgets

    def perform_create(self, serializer):
        data = serializer.validated_data

        # only one budget for the same category and month
        already = Budget.objects.filter(
            user=self.request.user,
            category=data.get("category"),
            month=data["month"],
            year=data["year"],
        )
        if already.exists():
            raise ValidationError("A budget already exists for this category and month")

        serializer.save(user=self.request.user)