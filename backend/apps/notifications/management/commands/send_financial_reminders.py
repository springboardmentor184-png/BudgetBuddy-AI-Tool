from django.core.management.base import BaseCommand

from apps.goals.models import SavingsGoal

from ...signals import _check_goal_alerts


class Command(BaseCommand):
    help = "Create deduplicated savings-goal reminders and completion alerts."

    def handle(self, *args, **options):
        goals = SavingsGoal.objects.select_related("user").iterator()
        checked = 0
        for goal in goals:
            _check_goal_alerts(goal)
            checked += 1
        self.stdout.write(self.style.SUCCESS(f"Checked {checked} savings goals."))
