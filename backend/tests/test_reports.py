from datetime import date

from expenses.models import Expense
from incomes.models import Income


def add_sample_data(user, food):
    Income.objects.create(user=user, source="scholarship", amount=2000, date=date(2026, 11, 2))
    Expense.objects.create(user=user, category=food, amount=300, date=date(2026, 11, 3))


def test_pdf_report_downloads(auth_client, user, food):
    add_sample_data(user, food)
    response = auth_client.get("/api/reports/pdf/?month=11&year=2026")

    assert response.status_code == 200
    assert response["Content-Type"] == "application/pdf"
    # every pdf file starts with these letters
    assert response.content.startswith(b"%PDF")


def test_excel_report_downloads(auth_client, user, food):
    add_sample_data(user, food)
    response = auth_client.get("/api/reports/excel/?month=11&year=2026")

    assert response.status_code == 200
    assert "spreadsheetml" in response["Content-Type"]
    # an xlsx file is a zip file, and zip files start with PK
    assert response.content.startswith(b"PK")


def test_report_for_empty_month_still_works(auth_client):
    response = auth_client.get("/api/reports/pdf/?month=1&year=2020")
    assert response.status_code == 200


def test_wrong_month_gives_error(auth_client):
    assert auth_client.get("/api/reports/pdf/?month=13&year=2026").status_code == 400
    assert auth_client.get("/api/reports/excel/?month=abc&year=2026").status_code == 400


def test_reports_need_login(api_client):
    assert api_client.get("/api/reports/pdf/").status_code == 401
    assert api_client.get("/api/reports/excel/").status_code == 401