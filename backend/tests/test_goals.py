from goals.models import SavingsGoal


def make_goal(user, target=1000):
    return SavingsGoal.objects.create(user=user, title="Laptop", target_amount=target)


def add_money(client, goal, amount):
    url = "/api/goals/" + str(goal.id) + "/add_money/"
    return client.post(url, {"amount": amount}, format="json")


def test_create_goal(auth_client, user):
    data = {"title": "New Laptop Fund", "target_amount": "60000", "deadline": "2026-12-31"}
    response = auth_client.post("/api/goals/", data, format="json")

    assert response.status_code == 201
    assert float(response.data["saved_amount"]) == 0
    assert response.data["percent"] == 0.0
    assert SavingsGoal.objects.first().user == user


def test_target_must_be_more_than_zero(auth_client):
    data = {"title": "Bad goal", "target_amount": "0"}
    response = auth_client.post("/api/goals/", data, format="json")
    assert response.status_code == 400


def test_add_money_changes_progress(auth_client, user):
    goal = make_goal(user, 1000)
    response = add_money(auth_client, goal, 250)

    assert response.status_code == 200
    assert float(response.data["saved_amount"]) == 250
    assert response.data["percent"] == 25.0
    assert response.data["remaining"] == 750.0
    assert response.data["completed"] is False


def test_goal_completes_and_percent_stops_at_100(auth_client, user):
    goal = make_goal(user, 1000)
    response = add_money(auth_client, goal, 1500)

    assert response.data["percent"] == 100.0
    assert response.data["remaining"] == 0.0
    assert response.data["completed"] is True


def test_negative_money_not_allowed(auth_client, user):
    goal = make_goal(user)
    response = add_money(auth_client, goal, -100)
    assert response.status_code == 400


def test_text_instead_of_amount_not_allowed(auth_client, user):
    goal = make_goal(user)
    response = add_money(auth_client, goal, "abc")
    assert response.status_code == 400


def test_saved_amount_cannot_be_changed_directly(auth_client, user):
    goal = make_goal(user, 1000)
    data = {"title": "Laptop", "target_amount": "1000", "saved_amount": "999"}

    auth_client.put("/api/goals/" + str(goal.id) + "/", data, format="json")

    goal.refresh_from_db()
    assert float(goal.saved_amount) == 0


def test_cannot_add_money_to_other_users_goal(auth_client, other_user):
    goal = make_goal(other_user)
    response = add_money(auth_client, goal, 100)
    assert response.status_code == 404