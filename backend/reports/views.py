import io
from datetime import date

from django.http import HttpResponse
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from openpyxl import Workbook
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

from expenses.models import Expense
from incomes.models import Income

month_names = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]


# adds all the amounts in a list
def add_up(entries):
    total = 0
    for item in entries:
        total = total + float(item.amount)
    return total


# takes month and year from the url, or uses today's date
# gives back None if they are not valid
def get_month_year(request):
    today = date.today()

    try:
        month = int(request.query_params.get("month", today.month))
        year = int(request.query_params.get("year", today.year))
    except ValueError:
        return None, None

    if month < 1 or month > 12:
        return None, None

    return month, year


# name of the category of an expense
def category_name(expense):
    if expense.category:
        return expense.category.name
    return "No category"


# how much was spent in each category, like { "Food": 350, "Travel": 50 }
def spending_by_category(expenses):
    result = {}
    for e in expenses:
        name = category_name(e)
        if name in result:
            result[name] = result[name] + float(e.amount)
        else:
            result[name] = float(e.amount)
    return result


# makes a table with a coloured heading row
def make_table(rows, heading_color, widths):
    table = Table(rows, colWidths=widths)
    table.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(heading_color)),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
    ]))
    return table


# GET /api/reports/pdf/?month=11&year=2026
class PdfReportView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        month, year = get_month_year(request)
        if month is None:
            return Response({"error": "Enter a valid month and year"}, status=400)

        user = request.user
        expenses = Expense.objects.filter(user=user, date__month=month, date__year=year).order_by("date")
        incomes = Income.objects.filter(user=user, date__month=month, date__year=year).order_by("date")

        total_expense = add_up(expenses)
        total_income = add_up(incomes)
        balance = total_income - total_expense
        by_category = spending_by_category(expenses)

        styles = getSampleStyleSheet()
        content = []

        # heading
        title = "BudgetBuddy Report - " + month_names[month - 1] + " " + str(year)
        content.append(Paragraph(title, styles["Title"]))
        content.append(Paragraph("User: " + user.username, styles["Normal"]))
        content.append(Spacer(1, 15))

        # summary
        content.append(Paragraph("Summary", styles["Heading2"]))
        summary_rows = [
            ["Total Income", "%.2f" % total_income],
            ["Total Expenses", "%.2f" % total_expense],
            ["Balance", "%.2f" % balance],
        ]
        summary_table = Table(summary_rows, colWidths=[200, 150])
        summary_table.setStyle(TableStyle([
            ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
            ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#ccfbf1")),
        ]))
        content.append(summary_table)
        content.append(Spacer(1, 15))

        # spending by category
        content.append(Paragraph("Spending by category", styles["Heading2"]))
        if len(by_category) == 0:
            content.append(Paragraph("No expenses in this month.", styles["Normal"]))
        else:
            rows = [["Category", "Amount"]]
            for name in by_category:
                rows.append([name, "%.2f" % by_category[name]])
            content.append(make_table(rows, "#0f766e", [200, 150]))
        content.append(Spacer(1, 15))

        # list of expenses
        content.append(Paragraph("Expenses", styles["Heading2"]))
        if len(expenses) == 0:
            content.append(Paragraph("No expenses in this month.", styles["Normal"]))
        else:
            rows = [["Date", "Category", "Note", "Amount"]]
            for e in expenses:
                rows.append([str(e.date), category_name(e), e.note, "%.2f" % float(e.amount)])
            content.append(make_table(rows, "#dc2626", [80, 110, 160, 80]))
        content.append(Spacer(1, 15))

        # list of income
        content.append(Paragraph("Income", styles["Heading2"]))
        if len(incomes) == 0:
            content.append(Paragraph("No income in this month.", styles["Normal"]))
        else:
            rows = [["Date", "Source", "Note", "Amount"]]
            for i in incomes:
                rows.append([str(i.date), i.get_source_display(), i.note, "%.2f" % float(i.amount)])
            content.append(make_table(rows, "#16a34a", [80, 110, 160, 80]))

        # build the pdf in memory
        buffer = io.BytesIO()
        pdf = SimpleDocTemplate(buffer, pagesize=A4)
        pdf.build(content)

        # send it to the browser as a download
        response = HttpResponse(buffer.getvalue(), content_type="application/pdf")
        filename = "report-" + str(month) + "-" + str(year) + ".pdf"
        response["Content-Disposition"] = 'attachment; filename="' + filename + '"'
        return response


# GET /api/reports/excel/?month=11&year=2026
class ExcelReportView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        month, year = get_month_year(request)
        if month is None:
            return Response({"error": "Enter a valid month and year"}, status=400)

        user = request.user
        expenses = Expense.objects.filter(user=user, date__month=month, date__year=year).order_by("date")
        incomes = Income.objects.filter(user=user, date__month=month, date__year=year).order_by("date")

        total_expense = add_up(expenses)
        total_income = add_up(incomes)
        by_category = spending_by_category(expenses)

        workbook = Workbook()

        # first sheet: summary
        summary = workbook.active
        summary.title = "Summary"
        summary.append(["BudgetBuddy Report", month_names[month - 1] + " " + str(year)])
        summary.append(["User", user.username])
        summary.append([])
        summary.append(["Total Income", total_income])
        summary.append(["Total Expenses", total_expense])
        summary.append(["Balance", total_income - total_expense])
        summary.append([])
        summary.append(["Category", "Amount"])
        for name in by_category:
            summary.append([name, by_category[name]])

        # second sheet: expenses
        expense_sheet = workbook.create_sheet("Expenses")
        expense_sheet.append(["Date", "Category", "Note", "Amount"])
        for e in expenses:
            expense_sheet.append([str(e.date), category_name(e), e.note, float(e.amount)])

        # third sheet: income
        income_sheet = workbook.create_sheet("Income")
        income_sheet.append(["Date", "Source", "Note", "Amount"])
        for i in incomes:
            income_sheet.append([str(i.date), i.get_source_display(), i.note, float(i.amount)])

        # save the file in memory
        buffer = io.BytesIO()
        workbook.save(buffer)

        content_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        response = HttpResponse(buffer.getvalue(), content_type=content_type)
        filename = "report-" + str(month) + "-" + str(year) + ".xlsx"
        response["Content-Disposition"] = 'attachment; filename="' + filename + '"'
        return response