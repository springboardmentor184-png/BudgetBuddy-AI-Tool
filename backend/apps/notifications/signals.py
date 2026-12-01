from decimal import Decimal

from django.db.models import Sum
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver
from django.utils import timezone

from apps.budgets.models import Budget
from apps.expenses.models import Expense
from apps.goals.models import SavingsGoal
from apps.incomes.models import Income

from .services import create_notification


def _check_budget_alerts(budget):
    expenses = Expense.objects.filter(
        user=budget.user,
        spent_on__gte=budget.start_date,
        spent_on__lte=budget.end_date,
    )
    if budget.category:
        expenses = expenses.filter(category__iexact=budget.category)
    spent = expenses.aggregate(total=Sum("amount"))["total"] or Decimal("0")
    if not budget.amount:
        return

    utilization = spent / budget.amount * Decimal("100")
    if utilization >= Decimal("100"):
        create_notification(
            user=budget.user,
            title=f"Budget alert: {budget.name}",
            message=(
                f"You have used {utilization.quantize(Decimal('0.1'))}% of this budget "
                f"({spent} of {budget.amount})."
            ),
            notification_type="budget_overspending",
            dedupe_key=(
                f"budget:{budget.pk}:{budget.start_date}:{budget.end_date}:"
                f"{budget.amount}:100"
            ),
        )
    if utilization >= Decimal("80"):
        create_notification(
            user=budget.user,
            title=f"Budget alert: {budget.name}",
            message=(
                f"You have used {utilization.quantize(Decimal('0.1'))}% of this budget "
                f"({spent} of {budget.amount})."
            ),
            notification_type="budget_warning",
            dedupe_key=(
                f"budget:{budget.pk}:{budget.start_date}:{budget.end_date}:"
                f"{budget.amount}:80"
            ),
            email=False,
        )


def _check_goal_alerts(goal):
    if goal.current_amount >= goal.target_amount * Decimal("0.8"):
        create_notification(
            user=goal.user,
            title=f"80% savings goal reached: {goal.name}",
            message=(
                f"You have saved {goal.current_amount} of {goal.target_amount} "
                f"for {goal.name}, reaching 80% of your goal."
            ),
            notification_type="goal_progress",
            dedupe_key=f"goal:{goal.pk}:progress:80",
        )

    if goal.current_amount >= goal.target_amount:
        create_notification(
            user=goal.user,
            title=f"Savings goal reached: {goal.name}",
            message=f"You reached your savings goal: {goal.name} ({goal.current_amount} of {goal.target_amount}).",
            notification_type="goal_completed",
            dedupe_key=f"goal:{goal.pk}:completed",
        )
        return

    if goal.target_date:
        remaining_days = (goal.target_date - timezone.localdate()).days
        if 0 <= remaining_days <= 7:
            create_notification(
                user=goal.user,
                title=f"Savings reminder: {goal.name}",
                message=f"{goal.target_amount - goal.current_amount} remains for {goal.name}, due in {remaining_days} days.",
                notification_type="goal_reminder",
                dedupe_key=f"goal:{goal.pk}:reminder:{goal.target_date}",
            )


@receiver(post_save, sender=Expense)
@receiver(post_delete, sender=Expense)
def check_expense_budget_alerts(sender, instance, **kwargs):
    budgets = Budget.objects.filter(
        user=instance.user,
        start_date__lte=instance.spent_on,
        end_date__gte=instance.spent_on,
    )
    for budget in budgets:
        _check_budget_alerts(budget)


@receiver(post_save, sender=Expense)
def notify_expense_recorded(sender, instance, created, raw=False, **kwargs):
    if not created or raw:
        return

    create_notification(
        user=instance.user,
        title=f"Expense recorded: {instance.category}",
        message=f"You recorded an expense of {instance.amount} for {instance.category} on {instance.spent_on}.",
        notification_type="expense_recorded",
        dedupe_key=f"expense:{instance.pk}:recorded",
    )


@receiver(post_save, sender=Income)
def notify_income_recorded(sender, instance, created, raw=False, **kwargs):
    if not created or raw:
        return

    create_notification(
        user=instance.user,
        title="Income recorded",
        message=(
            f"You recorded income of {instance.amount} from {instance.source} "
            f"on {instance.received_on}."
        ),
        notification_type="income_recorded",
        dedupe_key=f"income:{instance.pk}:recorded",
    )


@receiver(post_save, sender=Budget)
def check_budget_alert(sender, instance, **kwargs):
    _check_budget_alerts(instance)


@receiver(post_save, sender=SavingsGoal)
def check_savings_goal_alert(sender, instance, **kwargs):
    _check_goal_alerts(instance)
