from decimal import Decimal, InvalidOperation
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from notifications.emails import send_goal_email, send_goal_money_email
from notifications.utils import check_goal_alerts
from .models import SavingsGoal
from .serializers import SavingsGoalSerializer


class SavingsGoalViewSet(viewsets.ModelViewSet):
    serializer_class = SavingsGoalSerializer
    permission_classes = [IsAuthenticated]

    # each user sees only their own goals
    def get_queryset(self):
        return SavingsGoal.objects.filter(user=self.request.user).order_by("-created_at")

    def perform_create(self, serializer):
        goal = serializer.save(user=self.request.user)

        # email about the new goal
        send_goal_email(goal)

    # POST /api/goals/1/add_money/  with {"amount": 500}
    @action(detail=True, methods=["post"])
    def add_money(self, request, pk=None):
        goal = self.get_object()

        try:
            amount = Decimal(str(request.data.get("amount")))
        except (InvalidOperation, TypeError):
            return Response({"error": "Enter a valid amount"}, status=400)

        if not amount.is_finite() or amount <= 0:
            return Response({"error": "Amount must be more than 0"}, status=400)

        goal.saved_amount = goal.saved_amount + amount
        goal.save()

        # email about the money added
        send_goal_money_email(goal, amount)

        # send a notification if a milestone is reached
        check_goal_alerts(goal)

        serializer = self.get_serializer(goal)
        return Response(serializer.data)