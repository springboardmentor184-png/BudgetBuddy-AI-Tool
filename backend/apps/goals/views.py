from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.notifications.services import create_notification

from .models import SavingsGoal
from .serializers import SavingsGoalContributionSerializer, SavingsGoalSerializer


class SavingsGoalViewSet(viewsets.ModelViewSet):
    serializer_class = SavingsGoalSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return SavingsGoal.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @action(detail=True, methods=["post"], url_path="contribute")
    def contribute(self, request, pk=None):
        return self._add_money(request, pk)

    @action(detail=True, methods=["post"], url_path="add-money")
    def add_money(self, request, pk=None):
        return self._add_money(request, pk)

    def _add_money(self, request, pk):
        serializer = SavingsGoalContributionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        amount = serializer.validated_data["amount"]

        with transaction.atomic():
            queryset = self.filter_queryset(self.get_queryset()).select_for_update()
            goal = get_object_or_404(queryset, pk=pk)
            self.check_object_permissions(request, goal)
            remaining = goal.target_amount - goal.current_amount
            if amount > remaining:
                return Response(
                    {"amount": f"Cannot add more than the remaining {remaining}."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            goal.current_amount += amount
            goal.save(update_fields=["current_amount"])
            create_notification(
                user=goal.user,
                title=f"Money added to savings goal: {goal.name}",
                message=(
                    f"You added {amount} to {goal.name}. "
                    f"Your current savings are {goal.current_amount} of {goal.target_amount}."
                ),
                notification_type="goal_contribution",
            )

        return Response(SavingsGoalSerializer(goal).data)
