from datetime import date

from expenses.models import Expense
from incomes.models import Income

URL = "/api/analytics/summary/?month=11&year=2026"


def add_sample_data(user, food):
    Income.objects.create(user=user, source="pocket_money", amount=5000, date=date(2026, 11, 2))
    Expense.objects.create(user=user, category=food, amount=1500, date=date(2026, 11, 3))


def test_summary_totals(auth_client, user, food):
    add_sample_data(user, food)
    response = auth_client.get(URL)

    assert response.status_code == 200
    assert response.data["total_income"] == 5000.0
    assert response.data["total_expense"] == 1500.0
    assert response.data["savings"] == 3500.0
    assert response.data["savings_rate"] == 70.0


def test_top_category(auth_client, user, food):
    add_sample_data(user, food)
    response = auth_client.get(URL)

    assert response.data["top_category"] == "Food"
    assert response.data["by_category"][0]["percent"] == 100.0


def test_comparison_with_last_month(auth_client, user, food):
    add_sample_data(user, food)
    # October spending was 1000, November is 1500, so it is up by 50%
    Expense.objects.create(user=user, category=food, amount=1000, date=date(2026, 10, 3))

    response = auth_client.get(URL)
    assert response.data["expense_change_percent"] == 50.0


def test_no_comparison_when_last_month_is_empty(auth_client, user, food):
    add_sample_data(user, food)
    response = auth_client.get(URL)
    assert response.data["expense_change_percent"] is None


def test_trend_has_six_months(auth_client, user, food):
    add_sample_data(user, food)
    response = auth_client.get(URL)

    assert len(response.data["trend"]) == 6
    # the selected month comes last
    assert response.data["trend"][-1]["label"] == "11/2026"


def test_other_users_data_is_not_counted(auth_client, other_user, food):
    Expense.objects.create(user=other_user, category=food, amount=9999, date=date(2026, 11, 3))
    response = auth_client.get(URL)
    assert response.data["total_expense"] == 0


def test_wrong_month_gives_error(auth_client):
    response = auth_client.get("/api/analytics/summary/?month=13&year=2026")
    assert response.status_code == 400


def test_analytics_needs_login(api_client):
    response = api_client.get(URL)
    assert response.status_code == 401