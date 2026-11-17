import pytest
from rest_framework.test import APIClient

from accounts.models import User
from expenses.models import Category


# every test gets a clean test database
@pytest.fixture(autouse=True)
def use_db(db):
    pass


# a client that is not logged in
@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def user():
    return User.objects.create_user(username="priya", email="priya@test.com", password="Priya123")


# a second user, to check that users cannot see each other's data
@pytest.fixture
def other_user():
    return User.objects.create_user(username="ravi", email="ravi@test.com", password="Ravi12345")


# a client that is logged in as priya
@pytest.fixture
def auth_client(user):
    client = APIClient()
    client.force_authenticate(user=user)
    return client


# a default category (no user)
@pytest.fixture
def food():
    return Category.objects.create(name="Food", user=None)