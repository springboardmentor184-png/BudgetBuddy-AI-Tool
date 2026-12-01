from decimal import Decimal

from django.utils import timezone
from rest_framework import serializers

from .models import SavingsGoal


class SavingsGoalContributionSerializer(serializers.Serializer):
    amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0.01"),
    )


class SavingsGoalSerializer(serializers.ModelSerializer):
    remaining = serializers.SerializerMethodField()
    remaining_amount = serializers.SerializerMethodField()
    completion_percent = serializers.SerializerMethodField()
    progress_percent = serializers.SerializerMethodField()
    status_label = serializers.SerializerMethodField()

    class Meta:
        model = SavingsGoal
        fields = (
            "id",
            "name",
            "target_amount",
            "current_amount",
            "target_date",
            "remaining",
            "remaining_amount",
            "completion_percent",
            "progress_percent",
            "status_label",
            "created_at",
        )
        read_only_fields = (
            "id",
            "remaining",
            "remaining_amount",
            "completion_percent",
            "progress_percent",
            "status_label",
            "created_at",
        )

    def get_remaining(self, obj):
        return max(obj.target_amount - obj.current_amount, 0)

    def get_remaining_amount(self, obj):
        return self.get_remaining(obj)

    def get_completion_percent(self, obj):
        if not obj.target_amount:
            return 0
        return round(float(obj.current_amount / obj.target_amount * 100), 1)

    def get_progress_percent(self, obj):
        return self.get_completion_percent(obj)

    def get_status_label(self, obj):
        if obj.current_amount >= obj.target_amount:
            return "completed"
        if obj.target_date and obj.target_date < timezone.localdate():
            return "overdue"
        return "active"

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Goal name is required.")
        return value

    def validate(self, attrs):
        target = attrs.get("target_amount", getattr(self.instance, "target_amount", None))
        current = attrs.get("current_amount", getattr(self.instance, "current_amount", None))
        if target is not None and current is not None and current > target:
            raise serializers.ValidationError({"current_amount": "Current savings cannot exceed the target amount."})
        return attrs
