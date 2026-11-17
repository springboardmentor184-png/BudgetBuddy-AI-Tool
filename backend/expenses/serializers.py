from rest_framework import serializers
from .models import Category, Expense


class CategorySerializer(serializers.ModelSerializer):
    is_default = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ["id", "name", "is_default"]

    # default categories have no user
    def get_is_default(self, obj):
        if obj.user is None:
            return True
        return False

    # same category name should not come twice
    def validate_name(self, value):
        value = value.strip()
        user = self.context["request"].user

        default_names = Category.objects.filter(user=None, name__iexact=value)
        my_names = Category.objects.filter(user=user, name__iexact=value)

        # while editing, ignore the same category
        if self.instance:
            my_names = my_names.exclude(id=self.instance.id)

        if default_names.exists() or my_names.exists():
            raise serializers.ValidationError("This category already exists")

        return value


class ExpenseSerializer(serializers.ModelSerializer):
    # to show category name in the list
    category_name = serializers.CharField(source="category.name", read_only=True)

    class Meta:
        model = Expense
        fields = ["id", "category", "category_name", "amount", "note", "date"]
         # amount cannot be zero or negative
    def validate_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Amount must be more than 0")
        return value

    # user should not use another user's category
    def validate_category(self, value):
        user = self.context["request"].user
        if value is not None and value.user is not None and value.user != user:
            raise serializers.ValidationError("Invalid category")
        return value