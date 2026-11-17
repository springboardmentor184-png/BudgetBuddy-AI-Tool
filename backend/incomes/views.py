from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated

from notifications.emails import send_income_email
from .models import Income
from .serializers import IncomeSerializer


# income: each user sees only their own
class IncomeViewSet(viewsets.ModelViewSet):
    serializer_class = IncomeSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        incomes = Income.objects.filter(user=self.request.user)

        # optional filters like ?month=11&year=2026
        month = self.request.query_params.get("month")
        year = self.request.query_params.get("year")

        if month:
            incomes = incomes.filter(date__month=month)
        if year:
            incomes = incomes.filter(date__year=year)

        return incomes.order_by("-date")

    def perform_create(self, serializer):
        income = serializer.save(user=self.request.user)

        # email about the new income
        send_income_email(income)