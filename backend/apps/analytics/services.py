from calendar import monthrange
from datetime import date
from decimal import Decimal

from django.db.models import Sum
from django.db.models.functions import TruncMonth
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework.exceptions import ValidationError

from apps.expenses.models import Expense
from apps.incomes.models import Income


def _shift_month(value, delta):
    month_index = value.year * 12 + value.month - 1 + delta
    year, month = divmod(month_index, 12)
    month += 1
    return date(year, month, min(value.day, monthrange(year, month)[1]))


def parse_period(query_params):
    today = timezone.localdate()
    default_start = _shift_month(today.replace(day=1), -5)
    start_text = query_params.get("start_date")
    end_text = query_params.get("end_date")
    start = parse_date(start_text) if start_text else default_start
    end = parse_date(end_text) if end_text else today
    if start is None:
        raise ValidationError({"start_date": "Enter a valid ISO date (YYYY-MM-DD)."})
    if end is None:
        raise ValidationError({"end_date": "Enter a valid ISO date (YYYY-MM-DD)."})
    if end < start:
        raise ValidationError({"end_date": "End date must be on or after start date."})
    return start, end


def month_keys(start, end):
    current = start.replace(day=1)
    last = end.replace(day=1)
    while current <= last:
        yield current.strftime("%Y-%m")
        current = _shift_month(current, 1)


def financial_analytics(user, start, end):
    expenses = Expense.objects.filter(user=user, spent_on__range=(start, end))
    incomes = Income.objects.filter(user=user, received_on__range=(start, end))
    expense_total = expenses.aggregate(total=Sum("amount"))["total"] or Decimal("0")
    income_total = incomes.aggregate(total=Sum("amount"))["total"] or Decimal("0")
    categories = list(
        expenses.values("category").annotate(total=Sum("amount")).order_by("-total", "category")
    )
    monthly_expenses = {
        row["month"].strftime("%Y-%m"): row["total"]
        for row in expenses.annotate(month=TruncMonth("spent_on"))
        .values("month")
        .annotate(total=Sum("amount"))
    }
    monthly_incomes = {
        row["month"].strftime("%Y-%m"): row["total"]
        for row in incomes.annotate(month=TruncMonth("received_on"))
        .values("month")
        .annotate(total=Sum("amount"))
    }
    trends = [
        {
            "month": key,
            "income": monthly_incomes.get(key, Decimal("0")),
            "expenses": monthly_expenses.get(key, Decimal("0")),
        }
        for key in month_keys(start, end)
    ]
    return {
        "period": {"start_date": start, "end_date": end},
        "income": income_total,
        "expenses": expense_total,
        "net": income_total - expense_total,
        "savings_rate_percent": (
            round(float((income_total - expense_total) / income_total * 100), 1)
            if income_total
            else 0
        ),
        "category_breakdown": [
            {
                "category": row["category"],
                "amount": row["total"],
                "share_percent": round(float(row["total"] / expense_total * 100), 1)
                if expense_total
                else 0,
            }
            for row in categories
        ],
        "monthly_trends": trends,
    }


