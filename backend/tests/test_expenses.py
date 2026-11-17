from datetime import date

from expenses.models import Category, Expense


def test_add_expense(auth_client, user, food):
    data = {"category": food.id, "amount": "150", "note": "lunch", "date": "2026-11-04"}
    response = auth_client.post("/api/expenses/", data, format="json")

    assert response.status_code == 201
    assert Expense.objects.count() == 1
    assert Expense.objects.first().user == user
    assert response.data["category_name"] == "Food"


def test_negative_amount_not_allowed(auth_client, food):
    data = {"category": food.id, "amount": "-50", "date": "2026-11-04"}
    response = auth_client.post("/api/expenses/", data, format="json")

    assert response.status_code == 400
    assert Expense.objects.count() == 0


def test_zero_amount_not_allowed(auth_client, food):
    data = {"category": food.id, "amount": "0", "date": "2026-11-04"}
    response = auth_client.post("/api/expenses/", data, format="json")
    assert response.status_code == 400


def test_user_sees_only_own_expenses(auth_client, user, other_user, food):
    Expense.objects.create(user=user, category=food, amount=100, date=date(2026, 11, 4))
    Expense.objects.create(user=other_user, category=food, amount=999, date=date(2026, 11, 4))

    response = auth_client.get("/api/expenses/")

    assert response.status_code == 200
    assert len(response.data) == 1
    assert float(response.data[0]["amount"]) == 100


def test_month_filter(auth_client, user, food):
    Expense.objects.create(user=user, category=food, amount=100, date=date(2026, 11, 4))
    Expense.objects.create(user=user, category=food, amount=200, date=date(2026, 10, 4))

    response = auth_client.get("/api/expenses/?month=11&year=2026")

    assert len(response.data) == 1
    assert float(response.data[0]["amount"]) == 100


def test_cannot_open_other_users_expense(auth_client, other_user, food):
    expense = Expense.objects.create(user=other_user, category=food, amount=50, date=date(2026, 11, 4))
    response = auth_client.get("/api/expenses/" + str(expense.id) + "/")
    assert response.status_code == 404


def test_cannot_use_other_users_category(auth_client, other_user):
    secret = Category.objects.create(name="Secret", user=other_user)
    data = {"category": secret.id, "amount": "50", "date": "2026-11-04"}
    response = auth_client.post("/api/expenses/", data, format="json")
    assert response.status_code == 400


def test_edit_expense(auth_client, user, food):
    expense = Expense.objects.create(user=user, category=food, amount=100, date=date(2026, 11, 4))
    data = {"category": food.id, "amount": "200", "note": "changed", "date": "2026-11-04"}

    response = auth_client.put("/api/expenses/" + str(expense.id) + "/", data, format="json")

    assert response.status_code == 200
    expense.refresh_from_db()
    assert float(expense.amount) == 200
    assert expense.note == "changed"


def test_delete_expense(auth_client, user, food):
    expense = Expense.objects.create(user=user, category=food, amount=100, date=date(2026, 11, 4))
    response = auth_client.delete("/api/expenses/" + str(expense.id) + "/")

    assert response.status_code == 204
    assert Expense.objects.count() == 0


def test_expenses_need_login(api_client):
    response = api_client.get("/api/expenses/")
    assert response.status_code == 401