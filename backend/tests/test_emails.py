from budgets.models import Budget


# helper: the subjects of all the emails that were sent
def get_subjects(mailoutbox):
    result = []
    for mail in mailoutbox:
        result.append(mail.subject)
    return result


def test_welcome_email_on_register(api_client, mailoutbox):
    data = {"username": "newuser", "email": "new@test.com", "password": "secret123"}
    api_client.post("/api/auth/register/", data, format="json")

    assert len(mailoutbox) == 1
    assert "Welcome" in mailoutbox[0].subject
    assert mailoutbox[0].to == ["new@test.com"]


def test_email_when_expense_added(auth_client, food, mailoutbox):
    data = {"category": food.id, "amount": "150", "note": "lunch", "date": "2026-11-04"}
    auth_client.post("/api/expenses/", data, format="json")

    assert len(mailoutbox) == 1
    assert "Expense added" in mailoutbox[0].subject
    assert "150" in mailoutbox[0].body
    assert "Food" in mailoutbox[0].body
    assert mailoutbox[0].to == ["priya@test.com"]


def test_email_when_income_added(auth_client, mailoutbox):
    data = {"source": "scholarship", "amount": "2000", "date": "2026-11-01"}
    auth_client.post("/api/incomes/", data, format="json")

    assert len(mailoutbox) == 1
    assert "Income added" in mailoutbox[0].subject
    assert "Scholarship" in mailoutbox[0].body


def test_email_when_budget_created(auth_client, food, mailoutbox):
    data = {"category": food.id, "month": 11, "year": 2026, "limit": "100"}
    auth_client.post("/api/budgets/", data, format="json")

    assert len(mailoutbox) == 1
    assert "Budget created" in mailoutbox[0].subject


def test_budget_alert_sends_a_second_email(auth_client, user, food, mailoutbox):
    Budget.objects.create(user=user, category=food, month=11, year=2026, limit=100)
    data = {"category": food.id, "amount": "120", "date": "2026-11-04"}
    auth_client.post("/api/expenses/", data, format="json")

    # one for the expense and one for the budget alert
    assert len(mailoutbox) == 2
    subjects = get_subjects(mailoutbox)
    assert "BudgetBuddy: Expense added" in subjects
    assert "BudgetBuddy: Budget alert" in subjects


def test_same_alert_email_is_not_repeated(auth_client, user, food, mailoutbox):
    Budget.objects.create(user=user, category=food, month=11, year=2026, limit=100)

    first = {"category": food.id, "amount": "85", "date": "2026-11-04"}
    second = {"category": food.id, "amount": "5", "date": "2026-11-05"}
    auth_client.post("/api/expenses/", first, format="json")
    auth_client.post("/api/expenses/", second, format="json")

    # 2 expense emails and only 1 warning email
    assert len(mailoutbox) == 3


def test_goal_emails(auth_client, mailoutbox):
    data = {"title": "Laptop", "target_amount": "1000"}
    response = auth_client.post("/api/goals/", data, format="json")
    goal_id = response.data["id"]

    assert len(mailoutbox) == 1
    assert "Goal created" in mailoutbox[0].subject

    url = "/api/goals/" + str(goal_id) + "/add_money/"
    auth_client.post(url, {"amount": 250}, format="json")

    # the goal email, the money added email and the 25 percent email
    assert len(mailoutbox) == 3
    assert "Money added to goal" in get_subjects(mailoutbox)[1]


def test_no_email_when_user_has_no_address(auth_client, user, food, mailoutbox):
    user.email = ""
    user.save()

    data = {"category": food.id, "amount": "150", "date": "2026-11-04"}
    response = auth_client.post("/api/expenses/", data, format="json")

    assert response.status_code == 201
    assert len(mailoutbox) == 0


def test_failed_email_does_not_break_the_app(auth_client, food, monkeypatch):
    def broken(*args, **kwargs):
        raise Exception("mail server is down")

    monkeypatch.setattr("notifications.emails.send_mail", broken)

    data = {"category": food.id, "amount": "150", "date": "2026-11-04"}
    response = auth_client.post("/api/expenses/", data, format="json")

    assert response.status_code == 201