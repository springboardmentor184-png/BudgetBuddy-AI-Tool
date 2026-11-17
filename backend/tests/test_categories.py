from expenses.models import Category


def test_default_categories_visible(auth_client, food):
    response = auth_client.get("/api/categories/")

    names = []
    for c in response.data:
        names.append(c["name"])

    assert "Food" in names


def test_add_own_category(auth_client, user):
    response = auth_client.post("/api/categories/", {"name": "Gym"}, format="json")

    assert response.status_code == 201
    assert Category.objects.get(name="Gym").user == user
    assert response.data["is_default"] is False


def test_cannot_repeat_default_name(auth_client, food):
    # same name with different letters should also fail
    response = auth_client.post("/api/categories/", {"name": "food"}, format="json")
    assert response.status_code == 400


def test_cannot_repeat_own_name(auth_client, user):
    Category.objects.create(name="Gym", user=user)
    response = auth_client.post("/api/categories/", {"name": "Gym"}, format="json")
    assert response.status_code == 400


def test_cannot_delete_default_category(auth_client, food):
    response = auth_client.delete("/api/categories/" + str(food.id) + "/")

    assert response.status_code == 403
    assert Category.objects.filter(id=food.id).exists()


def test_cannot_edit_default_category(auth_client, food):
    response = auth_client.put("/api/categories/" + str(food.id) + "/", {"name": "Meals"}, format="json")
    assert response.status_code == 403


def test_delete_own_category(auth_client, user):
    category = Category.objects.create(name="Gym", user=user)
    response = auth_client.delete("/api/categories/" + str(category.id) + "/")

    assert response.status_code == 204
    assert Category.objects.filter(name="Gym").count() == 0


def test_other_users_category_is_hidden(auth_client, other_user):
    Category.objects.create(name="Secret", user=other_user)
    response = auth_client.get("/api/categories/")

    names = []
    for c in response.data:
        names.append(c["name"])

    assert "Secret" not in names