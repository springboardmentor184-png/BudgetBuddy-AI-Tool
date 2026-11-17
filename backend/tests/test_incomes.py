from datetime import date

from incomes.models import Income


def test_add_income(auth_client, user):
    data = {"source": "pocket_money", "amount": "5000", "date": "2026-11-01"}
    response = auth_client.post("/api/incomes/", data, format="json")

    assert response.status_code == 201
    assert Income.objects.count() == 1
    assert Income.objects.first().user == user


def test_zero_income_not_allowed(auth_client):
    data = {"source": "pocket_money", "amount": "0", "date": "2026-11-01"}
    response = auth_client.post("/api/incomes/", data, format="json")
    assert response.status_code == 400


def test_wrong_source_not_allowed(auth_client):
    data = {"source": "lottery", "amount": "500", "date": "2026-11-01"}
    response = auth_client.post("/api/incomes/", data, format="json")
    assert response.status_code == 400


def test_user_sees_only_own_income(auth_client, user, other_user):
    Income.objects.create(user=user, source="scholarship", amount=2000, date=date(2026, 11, 1))
    Income.objects.create(user=other_user, source="freelance", amount=9000, date=date(2026, 11, 1))

    response = auth_client.get("/api/incomes/")

    assert len(response.data) == 1
    assert float(response.data[0]["amount"]) == 2000