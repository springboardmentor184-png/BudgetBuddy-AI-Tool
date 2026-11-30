from decimal import Decimal, InvalidOperation

from django.utils.dateparse import parse_date
from rest_framework import permissions, viewsets
from rest_framework.exceptions import ValidationError

from apps.notifications.services import check_budget_alerts, create_notification
from .models import Expense
from .serializers import ExpenseSerializer


class ExpenseViewSet(viewsets.ModelViewSet):
    serializer_class = ExpenseSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        queryset = Expense.objects.filter(user=self.request.user)
        params = self.request.query_params

        for param, lookup in (("date_from", "spent_on__gte"), ("date_to", "spent_on__lte")):
            value = params.get(param)
            if value:
                try:
                    date_value = parse_date(value)
                except ValueError:
                    date_value = None
                if date_value is None:
                    raise ValidationError({param: "Enter a valid date in YYYY-MM-DD format."})
                queryset = queryset.filter(**{lookup: date_value})

        category = params.get("category")
        if category:
            queryset = queryset.filter(category__iexact=category.strip())

        for param, lookup in (("min_amount", "amount__gte"), ("max_amount", "amount__lte")):
            value = params.get(param)
            if value:
                try:
                    amount = Decimal(value)
                    if not amount.is_finite() or amount < 0:
                        raise InvalidOperation
                except (InvalidOperation, ValueError):
                    raise ValidationError({param: "Enter a valid non-negative amount."})
                queryset = queryset.filter(**{lookup: amount})

        return queryset

    def perform_create(self, serializer):
        expense = serializer.save(user=self.request.user)
        create_notification(
            self.request.user,
            "Expense recorded",
            f"An expense of {expense.amount:.2f} for {expense.category} was recorded on {expense.spent_on}.",
            send_email=True,
        )
        check_budget_alerts(self.request.user, dates=(expense.spent_on,))

    def perform_update(self, serializer):
        previous_date = serializer.instance.spent_on
        expense = serializer.save()
        check_budget_alerts(self.request.user, dates=(previous_date, expense.spent_on))
