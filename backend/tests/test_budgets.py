from datetime import date

from budgets.models import Budget
from expenses.models import Category, Expense


# helper: a Food budget of 100 for November 2026
def make_food_budget(user, food):
    return Budget.objects.create(user=user, category=food, month=11, year=2026, limit=100)


def get_first_budget(client):
    response = client.get("/api/budgets/?month=11&year=2026")
    return response.data[0]


def test_budget_warning_status(auth_client, user, food):
    make_food_budget(user, food)
    Expense.objects.create(user=user, category=food, amount=90, date=date(2026, 11, 4))

    budget = get_first_budget(auth_client)

    assert budget["spent"] == 90.0
    assert budget["percent"] == 90.0
    assert budget["status"] == "warning"


def test_budget_over_status(auth_client, user, food):
    make_food_budget(user, food)
    Expense.objects.create(user=user, category=food, amount=150, date=date(2026, 11, 4))

    budget = get_first_budget(auth_client)

    assert budget["percent"] == 150.0
    assert budget["status"] == "over"


def test_budget_ok_status(auth_client, user, food):
    make_food_budget(user, food)
    Expense.objects.create(user=user, category=food, amount=50, date=date(2026, 11, 4))

    budget = get_first_budget(auth_client)

    assert budget["percent"] == 50.0
    assert budget["status"] == "ok"


def test_overall_budget_counts_all_categories(auth_client, user, food):
    travel = Category.objects.create(name="Travel", user=None)
    # no category means overall budget
    Budget.objects.create(user=user, category=None, month=11, year=2026, limit=200)
    Expense.objects.create(user=user, category=food, amount=60, date=date(2026, 11, 4))
    Expense.objects.create(user=user, category=travel, amount=40, date=date(2026, 11, 5))

    budget = get_first_budget(auth_client)

    assert budget["category_name"] == "Overall"
    assert budget["spent"] == 100.0
    assert budget["percent"] == 50.0


def test_only_one_budget_per_category_and_month(auth_client, food):
    data = {"category": food.id, "month": 11, "year": 2026, "limit": "100"}

    first = auth_client.post("/api/budgets/", data, format="json")
    second = auth_client.post("/api/budgets/", data, format="json")

    assert first.status_code == 201
    assert second.status_code == 400


def test_budget_limit_cannot_be_zero(auth_client, food):
    data = {"category": food.id, "month": 11, "year": 2026, "limit": "0"}
    response = auth_client.post("/api/budgets/", data, format="json")
    assert response.status_code == 400


def test_month_must_be_between_1_and_12(auth_client, food):
    data = {"category": food.id, "month": 13, "year": 2026, "limit": "100"}
    response = auth_client.post("/api/budgets/", data, format="json")
    assert response.status_code == 400


def test_cannot_use_other_users_category_in_budget(auth_client, other_user):
    secret = Category.objects.create(name="Secret", user=other_user)
    data = {"category": secret.id, "month": 11, "year": 2026, "limit": "100"}
    response = auth_client.post("/api/budgets/", data, format="json")
    assert response.status_code == 400


def test_user_sees_only_own_budgets(auth_client, user, other_user, food):
    make_food_budget(user, food)
    Budget.objects.create(user=other_user, category=food, month=11, year=2026, limit=500)

    response = auth_client.get("/api/budgets/")

    assert len(response.data) == 1
    assert float(response.data[0]["limit"]) == 100