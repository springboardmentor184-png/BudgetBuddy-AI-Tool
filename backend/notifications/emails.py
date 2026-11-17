from django.conf import settings
from django.core.mail import send_mail


# sends one email to the user
# if sending fails (no internet, wrong password), the app should not stop
def send_email(user, subject, message):
    # the user has no email address, so nothing to send
    if not user.email:
        return

    try:
        send_mail(
            "BudgetBuddy: " + subject,
            message + "\n\n- Team BudgetBuddy",
            settings.DEFAULT_FROM_EMAIL,
            [user.email],
        )
    except Exception as error:
        print("Could not send email:", error)


def send_welcome_email(user):
    message = "Hi " + user.username + ",\n\n"
    message += "Welcome to BudgetBuddy! Your account is ready.\n"
    message += "You can now add your income and expenses, set monthly budgets and track your savings goals."
    send_email(user, "Welcome!", message)


def send_expense_email(expense):
    if expense.category:
        category = expense.category.name
    else:
        category = "No category"

    message = "Hi " + expense.user.username + ",\n\n"
    message += "A new expense was added to your account.\n\n"
    message += "Category: " + category + "\n"
    message += "Amount: " + str(expense.amount) + "\n"
    message += "Date: " + str(expense.date) + "\n"
    if expense.note:
        message += "Note: " + expense.note + "\n"
    send_email(expense.user, "Expense added", message)


def send_income_email(income):
    message = "Hi " + income.user.username + ",\n\n"
    message += "New income was added to your account.\n\n"
    message += "Source: " + income.get_source_display() + "\n"
    message += "Amount: " + str(income.amount) + "\n"
    message += "Date: " + str(income.date) + "\n"
    if income.note:
        message += "Note: " + income.note + "\n"
    send_email(income.user, "Income added", message)


def send_budget_email(budget):
    if budget.category:
        name = budget.category.name
    else:
        name = "Overall"

    message = "Hi " + budget.user.username + ",\n\n"
    message += "A new budget was created.\n\n"
    message += "Budget: " + name + "\n"
    message += "Month: " + str(budget.month) + "/" + str(budget.year) + "\n"
    message += "Limit: " + str(budget.limit) + "\n"
    send_email(budget.user, "Budget created", message)


def send_goal_email(goal):
    message = "Hi " + goal.user.username + ",\n\n"
    message += "A new savings goal was created.\n\n"
    message += "Goal: " + goal.title + "\n"
    message += "Target: " + str(goal.target_amount) + "\n"
    if goal.deadline:
        message += "Deadline: " + str(goal.deadline) + "\n"
    send_email(goal.user, "Goal created", message)


def send_goal_money_email(goal, amount):
    percent = 0
    if goal.target_amount > 0:
        percent = round(float(goal.saved_amount) / float(goal.target_amount) * 100, 1)
        if percent > 100:
            percent = 100

    message = "Hi " + goal.user.username + ",\n\n"
    message += "You added " + str(amount) + " to your goal.\n\n"
    message += "Goal: " + goal.title + "\n"
    message += "Saved so far: " + str(goal.saved_amount) + " of " + str(goal.target_amount)
    message += " (" + str(percent) + "%)\n"
    send_email(goal.user, "Money added to goal", message)