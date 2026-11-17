def test_register_works(api_client):
    data = {"username": "newuser", "email": "new@test.com", "password": "secret123"}
    response = api_client.post("/api/auth/register/", data, format="json")

    assert response.status_code == 201
    assert response.data["username"] == "newuser"
    # the password should never come back
    assert "password" not in response.data


def test_register_same_username_twice(api_client, user):
    data = {"username": "priya", "email": "other@test.com", "password": "secret123"}
    response = api_client.post("/api/auth/register/", data, format="json")
    assert response.status_code == 400


def test_register_short_password(api_client):
    data = {"username": "newuser", "email": "new@test.com", "password": "123"}
    response = api_client.post("/api/auth/register/", data, format="json")
    assert response.status_code == 400


def test_login_gives_tokens(api_client, user):
    data = {"username": "priya", "password": "Priya123"}
    response = api_client.post("/api/auth/login/", data, format="json")

    assert response.status_code == 200
    assert "access" in response.data
    assert "refresh" in response.data


def test_login_wrong_password(api_client, user):
    data = {"username": "priya", "password": "wrongpass"}
    response = api_client.post("/api/auth/login/", data, format="json")
    assert response.status_code == 401


def test_me_needs_login(api_client):
    response = api_client.get("/api/auth/me/")
    assert response.status_code == 401


def test_me_gives_user_details(auth_client):
    response = auth_client.get("/api/auth/me/")

    assert response.status_code == 200
    assert response.data["username"] == "priya"
    # new users are students by default
    assert response.data["role"] == "student"