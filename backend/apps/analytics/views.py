from calendar import monthrange
from datetime import date
from decimal import Decimal
from io import BytesIO

from django.db.models import Sum
from django.http import HttpResponse
from django.utils.dateparse import parse_date
from django.utils import timezone
from rest_framework import permissions
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.budgets.models import Budget
from apps.expenses.models import Expense
from apps.goals.models import SavingsGoal
from apps.incomes.models import Income

from .models import Report
from .services import financial_analytics, parse_period


class AnalyticsOverviewView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        start, end = parse_period(request.query_params)
        return Response(financial_analytics(request.user, start, end))


class AnalyticsCategoriesView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        start, end = parse_period(request.query_params)
        data = financial_analytics(request.user, start, end)
        return Response({
            "period": data["period"],
            "category_breakdown": data["category_breakdown"],
        })


class AnalyticsTrendsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        start, end = parse_period(request.query_params)
        data = financial_analytics(request.user, start, end)
        return Response({
            "period": data["period"],
            "monthly_trends": data["monthly_trends"],
        })


class AnalyticsPdfReportView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        start, end = parse_period(request.query_params)
        data = financial_analytics(request.user, start, end)

        from reportlab.lib import colors
        from reportlab.lib.pagesizes import letter
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.lib.units import inch
        from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

        output = BytesIO()
        document = SimpleDocTemplate(output, pagesize=letter)
        styles = getSampleStyleSheet()
        elements = [
            Paragraph("BudgetBuddy Financial Report", styles["Title"]),
            Paragraph(f"Period: {start} to {end}", styles["Normal"]),
            Spacer(1, 0.2 * inch),
        ]
        summary = [
            ["Summary", "Amount"],
            ["Income", str(data["income"])],
            ["Expenses", str(data["expenses"])],
            ["Net savings", str(data["net"])],
            ["Savings rate", f'{data["savings_rate_percent"]}%'],
        ]
        summary_table = Table(summary, colWidths=[3 * inch, 2 * inch])
        summary_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#174e42")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.lightgrey),
            ("PADDING", (0, 0), (-1, -1), 6),
        ]))
        elements.extend([
            summary_table,
            Spacer(1, 0.2 * inch),
            Paragraph("Spending by category", styles["Heading2"]),
        ])
        categories = [["Category", "Amount", "Share"]]
        categories.extend([
            [row["category"], str(row["amount"]), f'{row["share_percent"]}%']
            for row in data["category_breakdown"]
        ])
        elements.append(Table(categories, repeatRows=1))
        document.build(elements)

        response = HttpResponse(output.getvalue(), content_type="application/pdf")
        response["Content-Disposition"] = (
            f'attachment; filename="budgetbuddy-report-{start}-{end}.pdf"'
        )
        return response


def _month_start(month: date) -> date:
    return month.replace(day=1)


def _shift_month(month: date, offset: int) -> date:
    month_number = month.year * 12 + month.month - 1 + offset
    year, month_index = divmod(month_number, 12)
    return date(year, month_index + 1, 1)


class AnalyticsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        try:
            months = int(request.query_params.get("months", "6"))
        except ValueError:
            raise ValidationError({"months": "Enter a whole number between 1 and 24."})
        if not 1 <= months <= 24:
            raise ValidationError({"months": "Enter a whole number between 1 and 24."})

        today = timezone.localdate()
        this_month = _month_start(today)
        trends = []
        for offset in range(months - 1, -1, -1):
            start = _shift_month(this_month, -offset)
            end_day = monthrange(start.year, start.month)[1]
            end = min(date(start.year, start.month, end_day), today)
            income = (
                Income.objects.filter(user=request.user, received_on__gte=start, received_on__lte=end)
                .aggregate(total=Sum("amount"))["total"]
                or Decimal("0")
            )
            expenses = (
                Expense.objects.filter(user=request.user, spent_on__gte=start, spent_on__lte=end)
                .aggregate(total=Sum("amount"))["total"]
                or Decimal("0")
            )
            trends.append({
                "month": start.strftime("%Y-%m"),
                "income": income,
                "expenses": expenses,
                "savings": income - expenses,
            })

        expense_period_start = _shift_month(this_month, -(months - 1))
        category_spending = list(
            Expense.objects.filter(
                user=request.user,
                spent_on__gte=expense_period_start,
                spent_on__lte=today,
            )
            .values("category")
            .annotate(total=Sum("amount"))
            .order_by("-total", "category")
        )
        budgets = Budget.objects.filter(
            user=request.user,
            start_date__lte=today,
            end_date__gte=today,
        )
        budget_utilization = []
        for budget in budgets:
            expenses = Expense.objects.filter(
                user=request.user,
                spent_on__gte=budget.start_date,
                spent_on__lte=budget.end_date,
            )
            if budget.category:
                expenses = expenses.filter(category__iexact=budget.category)
            spent = expenses.aggregate(total=Sum("amount"))["total"] or Decimal("0")
            budget_utilization.append({
                "id": budget.pk,
                "name": budget.name,
                "category": budget.category,
                "amount": budget.amount,
                "spent": spent,
                "remaining": budget.amount - spent,
                "utilization_percent": round(float(spent / budget.amount * 100), 1),
            })

        goals = list(
            SavingsGoal.objects.filter(user=request.user).values(
                "id", "name", "target_amount", "current_amount", "target_date"
            )
        )
        for goal in goals:
            goal["remaining"] = max(goal["target_amount"] - goal["current_amount"], Decimal("0"))
            goal["completion_percent"] = round(
                float(goal["current_amount"] / goal["target_amount"] * 100), 1
            )

        current_income = trends[-1]["income"]
        current_expenses = trends[-1]["expenses"]
        return Response({
            "months": trends,
            "category_spending": category_spending,
            "budget_utilization": budget_utilization,
            "savings_goals": goals,
            "total_savings": sum((goal["current_amount"] for goal in goals), Decimal("0")),
            "current_month": {
                "income": current_income,
                "expenses": current_expenses,
                "available_balance": current_income - current_expenses,
            },
        })


class ReportExportView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        try:
            start = parse_date(request.query_params.get("date_from", ""))
            end = parse_date(request.query_params.get("date_to", ""))
        except ValueError:
            start = end = None
        if not start or not end:
            raise ValidationError({"date_range": "Provide date_from and date_to in YYYY-MM-DD format."})
        if end < start:
            raise ValidationError({"date_to": "End date must be on or after date_from."})

        export_format = request.query_params.get("export_format", "pdf").lower()
        if export_format not in {"pdf", "xlsx"}:
            raise ValidationError({"export_format": "Choose either pdf or xlsx."})

        user = request.user
        expenses = list(
            Expense.objects.filter(user=user, spent_on__gte=start, spent_on__lte=end)
            .order_by("spent_on", "id")
            .values("category", "amount", "spent_on", "description")
        )
        incomes = list(
            Income.objects.filter(user=user, received_on__gte=start, received_on__lte=end)
            .order_by("received_on", "id")
            .values("source", "amount", "received_on", "notes")
        )
        budgets = list(Budget.objects.filter(user=user, start_date__lte=end, end_date__gte=start))
        goals = list(SavingsGoal.objects.filter(user=user))
        expense_total = sum((item["amount"] for item in expenses), Decimal("0"))
        income_total = sum((item["amount"] for item in incomes), Decimal("0"))
        budget_rows = []
        for budget in budgets:
            matching_expenses = Expense.objects.filter(
                user=user,
                spent_on__gte=max(start, budget.start_date),
                spent_on__lte=min(end, budget.end_date),
            )
            if budget.category:
                matching_expenses = matching_expenses.filter(category__iexact=budget.category)
            spent = matching_expenses.aggregate(total=Sum("amount"))["total"] or Decimal("0")
            budget_rows.append({
                "name": budget.name,
                "category": budget.category or "All categories",
                "amount": budget.amount,
                "spent": spent,
                "remaining": budget.amount - spent,
            })

        data = {
            "income_total": str(income_total),
            "expense_total": str(expense_total),
            "available_balance": str(income_total - expense_total),
            "incomes": [
                {**item, "amount": str(item["amount"]), "received_on": item["received_on"].isoformat()}
                for item in incomes
            ],
            "expenses": [
                {**item, "amount": str(item["amount"]), "spent_on": item["spent_on"].isoformat()}
                for item in expenses
            ],
            "budgets": [{key: str(value) for key, value in row.items()} for row in budget_rows],
            "savings_goals": [
                {
                    "name": goal.name,
                    "target_amount": str(goal.target_amount),
                    "current_amount": str(goal.current_amount),
                    "target_date": goal.target_date.isoformat() if goal.target_date else "",
                }
                for goal in goals
            ],
        }
        if export_format == "xlsx":
            content = self._build_excel(data, start, end)
            response = HttpResponse(
                content,
                content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
            extension = "xlsx"
        else:
            content = self._build_pdf(data, start, end)
            response = HttpResponse(content, content_type="application/pdf")
            extension = "pdf"
        Report.objects.create(
            user=user,
            title=f"Financial report {start} to {end}",
            period_start=start,
            period_end=end,
            data=data,
        )
        response["Content-Disposition"] = f'attachment; filename="budgetbuddy-report-{start}-{end}.{extension}"'
        return response

    @staticmethod
    def _build_excel(data, start, end):
        from openpyxl import Workbook

        workbook = Workbook()
        summary = workbook.active
        summary.title = "Summary"
        summary.append(["BudgetBuddy financial report", f"{start} to {end}"])
        summary.append(["Income", Decimal(data["income_total"])])
        summary.append(["Expenses", Decimal(data["expense_total"])])
        summary.append(["Available balance", Decimal(data["available_balance"])])

        for title, key, columns in (
            ("Income", "incomes", ("source", "amount", "received_on", "notes")),
            ("Expenses", "expenses", ("category", "amount", "spent_on", "description")),
            ("Budgets", "budgets", ("name", "category", "amount", "spent", "remaining")),
            ("Savings goals", "savings_goals", ("name", "target_amount", "current_amount", "target_date")),
        ):
            sheet = workbook.create_sheet(title)
            sheet.append(columns)
            for item in data[key]:
                values = []
                for column in columns:
                    value = item.get(column, "")
                    if column in {"amount", "target_amount", "current_amount", "spent", "remaining"}:
                        value = Decimal(value)
                    elif isinstance(value, str) and value.startswith(("=", "+", "-", "@")):
                        value = f"'{value}"
                    values.append(value)
                sheet.append(values)

        output = BytesIO()
        workbook.save(output)
        return output.getvalue()

    @staticmethod
    def _build_pdf(data, start, end):
        from reportlab.lib import colors
        from reportlab.lib.pagesizes import letter
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.lib.units import inch
        from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

        output = BytesIO()
        document = SimpleDocTemplate(output, pagesize=letter)
        styles = getSampleStyleSheet()
        elements = [
            Paragraph("BudgetBuddy Financial Report", styles["Title"]),
            Paragraph(f"Period: {start} to {end}", styles["Normal"]),
            Spacer(1, 0.2 * inch),
        ]
        summary = [
            ["Summary", "Amount"],
            ["Income", data["income_total"]],
            ["Expenses", data["expense_total"]],
            ["Available balance", data["available_balance"]],
        ]
        for title, key, columns in (
            ("Income records", "incomes", ("source", "amount", "received_on")),
            ("Expense records", "expenses", ("category", "amount", "spent_on")),
            ("Budgets", "budgets", ("name", "category", "amount", "spent", "remaining")),
            ("Savings goals", "savings_goals", ("name", "target_amount", "current_amount", "target_date")),
        ):
            rows = [list(columns)]
            rows.extend([[str(item.get(column, "")) for column in columns] for item in data[key]])
            elements.extend([
                Paragraph(title, styles["Heading2"]),
                Table(rows, repeatRows=1),
                Spacer(1, 0.15 * inch),
            ])
        summary_table = Table(summary, colWidths=[3 * inch, 2 * inch])
        summary_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#174e42")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.lightgrey),
            ("PADDING", (0, 0), (-1, -1), 6),
        ]))
        elements.insert(2, summary_table)
        elements.insert(3, Spacer(1, 0.2 * inch))
        document.build(elements)
        return output.getvalue()
