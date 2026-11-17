from rest_framework import serializers
from expenses.models import Expense
from .models import Budget


class BudgetSerializer(serializers.ModelSerializer):
    category_name = serializers.SerializerMethodField()
    spent = serializers.SerializerMethodField()
    percent = serializers.SerializerMethodField()
    status = serializers.SerializerMethodField()

    class Meta:
        model = Budget
        fields = ["id", "category", "category_name", "month", "year",
                  "limit", "spent", "percent", "status"]

    def get_category_name(self, obj):
        if obj.category:
            return obj.category.name
        return "Overall"

    # total expenses of that month (for that category if it is set)
    def get_spent(self, obj):
        expenses = Expense.objects.filter(
            user=obj.user, date__month=obj.month, date__year=obj.year
        )
        if obj.category:
            expenses = expenses.filter(category=obj.category)
        total = 0
        for e in expenses:
            total = total + float(e.amount)
        return total

    def get_percent(self, obj):
        limit = float(obj.limit)
        if limit == 0:
            return 0
        return round(self.get_spent(obj) / limit * 100, 1)

    # ok = below 80%, warning = 80% to 100%, over = more than 100%
    def get_status(self, obj):
        percent = self.get_percent(obj)
        if percent > 100:
            return "over"
        if percent >= 80:
            return "warning"
        return "ok"

    def validate_month(self, value):
        if value < 1 or value > 12:
            raise serializers.ValidationError("Month must be between 1 and 12")
        return value

    def validate_limit(self, value):
        if value <= 0:
            raise serializers.ValidationError("Budget limit must be more than 0")
        return value

    def validate_year(self, value):
        if value < 2000 or value > 2100:
            raise serializers.ValidationError("Enter a valid year")
        return value

    # user should not use another user's category
    def validate_category(self, value):
        user = self.context["request"].user
        if value is not None and value.user is not None and value.user != user:
            raise serializers.ValidationError("Invalid category")
        return value