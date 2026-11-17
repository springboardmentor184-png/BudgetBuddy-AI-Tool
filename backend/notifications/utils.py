from budgets.models import Budget
from expenses.models import Expense
from .emails import send_email
from .models import Notification


# create a notification, but only if the same one is not already there
def make_notification(user, kind, message, key):
    already = Notification.objects.filter(user=user, key=key)
    if already.exists():
        return

    Notification.objects.create(user=user, kind=kind, message=message, key=key)

    # send the same message by email
    if kind == "budget":
        subject = "Budget alert"
    elif kind == "goal":
        subject = "Savings goal update"
    else:
        subject = "Notification"
    send_email(user, subject, "Hi " + user.username + ",\n\n" + message)


# check all the budgets of that month and send alerts if needed
def check_budget_alerts(user, month, year):
    budgets = Budget.objects.filter(user=user, month=month, year=year)

    for budget in budgets:
        # add up the expenses of this budget
        expenses = Expense.objects.filter(user=user, date__month=month, date__year=year)
        if budget.category:
            expenses = expenses.filter(category=budget.category)

        spent = 0
        for e in expenses:
            spent = spent + float(e.amount)

        limit = float(budget.limit)
        if limit == 0:
            continue

        percent = spent / limit * 100

        if budget.category:
            name = budget.category.name
        else:
            name = "overall"

        key = "budget-" + str(budget.id)

        if percent > 100:
            message = "You have crossed your " + name + " budget for " + str(month) + "/" + str(year) + "!"
            make_notification(user, "budget", message, key + "-over")
        elif percent >= 80:
            message = "You have used " + str(round(percent)) + "% of your " + name + " budget for " + str(month) + "/" + str(year) + "."
            make_notification(user, "budget", message, key + "-warning")


# when a budget is edited, remove its old alerts so they can come again
def clear_budget_alerts(budget):
    key = "budget-" + str(budget.id) + "-"
    Notification.objects.filter(user=budget.user, key__startswith=key).delete()


# send a notification when a savings goal reaches 25, 50, 75 or 100 percent
def check_goal_alerts(goal):
    target = float(goal.target_amount)
    if target == 0:
        return

    percent = float(goal.saved_amount) / target * 100
    key = "goal-" + str(goal.id) + "-"

    if percent >= 100:
        message = "Congratulations! You reached your goal: " + goal.title
        make_notification(goal.user, "goal", message, key + "100")
    else:
        for level in [75, 50, 25]:
            if percent >= level:
                message = "You have saved " + str(level) + "% of your goal: " + goal.title
                make_notification(goal.user, "goal", message, key + str(level))
                break