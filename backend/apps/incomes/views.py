from rest_framework import permissions, viewsets

from apps.notifications.services import create_notification
from .models import Income
from .serializers import IncomeSerializer


class IncomeViewSet(viewsets.ModelViewSet):
    serializer_class = IncomeSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Income.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        income = serializer.save(user=self.request.user)
        create_notification(
            self.request.user,
            "Income recorded",
            f"Income of {income.amount:.2f} from {income.source} was recorded on {income.received_on}.",
            send_email=True,
        )
