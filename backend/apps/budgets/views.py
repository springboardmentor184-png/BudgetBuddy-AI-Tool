from rest_framework import permissions, viewsets

from apps.notifications.services import check_budget_alerts
from .models import Budget
from .serializers import BudgetSerializer


class BudgetViewSet(viewsets.ModelViewSet):
    serializer_class = BudgetSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Budget.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        budget = serializer.save(user=self.request.user)
        check_budget_alerts(self.request.user, budget=budget)

    def perform_update(self, serializer):
        budget = serializer.save()
        check_budget_alerts(self.request.user, budget=budget)
