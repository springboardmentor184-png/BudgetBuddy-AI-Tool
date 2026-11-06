from rest_framework import serializers
from .models import SavingsGoal


class SavingsGoalSerializer(serializers.ModelSerializer):
    percent = serializers.SerializerMethodField()
    remaining = serializers.SerializerMethodField()
    completed = serializers.SerializerMethodField()

    class Meta:
        model = SavingsGoal
        fields = ["id", "title", "target_amount", "saved_amount", "deadline",
                  "percent", "remaining", "completed"]
        # saved amount changes only when money is added
        read_only_fields = ["saved_amount"]

    # how much of the target is saved, in percent
    def get_percent(self, obj):
        target = float(obj.target_amount)
        if target == 0:
            return 0
        percent = float(obj.saved_amount) / target * 100
        if percent > 100:
            percent = 100
        return round(percent, 1)

    # how much is still left to save
    def get_remaining(self, obj):
        left = float(obj.target_amount) - float(obj.saved_amount)
        if left < 0:
            left = 0
        return left

    def get_completed(self, obj):
        return obj.saved_amount >= obj.target_amount

    def validate_target_amount(self, value):
        if value <= 0:
            raise serializers.ValidationError("Target must be more than 0")
        return value