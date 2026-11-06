from datetime import date

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from expenses.models import Expense
from incomes.models import Income


# adds all the amounts in a list
def add_up(entries):
    total = 0
    for item in entries:
        total = total + float(item.amount)
    return total


# used to sort the categories, biggest first
def get_total(item):
    return item["total"]


class SummaryView(APIView):
    permission_classes = [IsAuthenticated]

    # example: /api/analytics/summary/?month=11&year=2026
    def get(self, request):
        user = request.user
        today = date.today()

        # take month and year from the url, or use today's date
        try:
            month = int(request.query_params.get("month", today.month))
            year = int(request.query_params.get("year", today.year))
        except ValueError:
            return Response({"error": "Month and year must be numbers"}, status=400)

        if month < 1 or month > 12:
            return Response({"error": "Month must be between 1 and 12"}, status=400)

        # expenses and income of this month
        expenses = Expense.objects.filter(user=user, date__month=month, date__year=year)
        incomes = Income.objects.filter(user=user, date__month=month, date__year=year)

        total_expense = add_up(expenses)
        total_income = add_up(incomes)
        savings = total_income - total_expense

        savings_rate = 0
        if total_income > 0:
            savings_rate = round(savings / total_income * 100, 1)

        # how much was spent in each category
        by_category = {}
        for e in expenses:
            if e.category:
                name = e.category.name
            else:
                name = "No category"

            if name in by_category:
                by_category[name] = by_category[name] + float(e.amount)
            else:
                by_category[name] = float(e.amount)

        category_list = []
        for name in by_category:
            percent = 0
            if total_expense > 0:
                percent = round(by_category[name] / total_expense * 100, 1)
            category_list.append({
                "name": name,
                "total": by_category[name],
                "percent": percent,
            })

        category_list.sort(key=get_total, reverse=True)

        # how much income came from each source
        by_source = {}
        for i in incomes:
            name = i.get_source_display()
            if name in by_source:
                by_source[name] = by_source[name] + float(i.amount)
            else:
                by_source[name] = float(i.amount)

        source_list = []
        for name in by_source:
            source_list.append({"name": name, "total": by_source[name]})

        # last 6 months, we start from this month and go back
        trend = []
        m = month
        y = year
        for i in range(6):
            month_expense = add_up(Expense.objects.filter(user=user, date__month=m, date__year=y))
            month_income = add_up(Income.objects.filter(user=user, date__month=m, date__year=y))
            trend.append({
                "label": str(m) + "/" + str(y),
                "income": month_income,
                "expense": month_expense,
            })

            # go one month back
            m = m - 1
            if m == 0:
                m = 12
                y = y - 1

        # oldest month should come first
        trend.reverse()

        # last month's spending, to compare
        prev_month = month - 1
        prev_year = year
        if prev_month == 0:
            prev_month = 12
            prev_year = year - 1

        prev_expense = add_up(Expense.objects.filter(user=user, date__month=prev_month, date__year=prev_year))

        change = None
        if prev_expense > 0:
            change = round((total_expense - prev_expense) / prev_expense * 100, 1)

        # average spending per day
        if month == today.month and year == today.year:
            days = today.day
        else:
            days = 30
        daily_average = round(total_expense / days, 2)

        top_category = None
        if len(category_list) > 0:
            top_category = category_list[0]["name"]

        return Response({
            "month": month,
            "year": year,
            "total_income": total_income,
            "total_expense": total_expense,
            "savings": savings,
            "savings_rate": savings_rate,
            "daily_average": daily_average,
            "top_category": top_category,
            "last_month_expense": prev_expense,
            "expense_change_percent": change,
            "by_category": category_list,
            "income_by_source": source_list,
            "trend": trend,
        })