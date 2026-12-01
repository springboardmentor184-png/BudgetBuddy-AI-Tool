from datetime import date
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.core import mail
from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework.test import APIClient

from apps.budgets.models import Budget
from apps.expenses.models import Expense
from apps.goals.models import SavingsGoal
from apps.incomes.models import Income
from apps.notifications.models import FCMDevice, Notification
from apps.profiles.models import Profile
from apps.analytics.models import Report


class MilestoneSchemaTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username="student",
            email="student@example.com",
            password="A-safe-test-password-739!",
        )

    def test_models_are_associated_with_their_owner(self):
        profile = Profile.objects.create(user=self.user, currency="USD")
        income = Income.objects.create(
            user=self.user,
            source="Part-time job",
            amount=Decimal("125.00"),
            received_on=date(2026, 10, 1),
        )
        expense = Expense.objects.create(
            user=self.user,
            category="Books",
            amount=Decimal("45.00"),
            spent_on=date(2026, 10, 2),
        )
        budget = Budget.objects.create(
            user=self.user,
            name="October",
            amount=Decimal("300.00"),
            start_date=date(2026, 10, 1),
            end_date=date(2026, 10, 31),
        )
        goal = SavingsGoal.objects.create(
            user=self.user,
            name="Emergency fund",
            target_amount=Decimal("1000.00"),
        )
        notification = Notification.objects.create(user=self.user, title="Welcome", message="Getting started")
        report = Report.objects.create(
            user=self.user,
            title="October",
            period_start=date(2026, 10, 1),
            period_end=date(2026, 10, 31),
        )

        self.assertEqual(self.user.profile, profile)
        self.assertEqual(self.user.incomes.get(), income)
        self.assertEqual(self.user.expenses.get(), expense)
        self.assertEqual(self.user.budgets.get(), budget)
        self.assertEqual(self.user.savings_goals.get(), goal)
        self.assertEqual(self.user.notifications.get(title="Welcome"), notification)
        self.assertEqual(self.user.reports.get(), report)

    def test_income_amount_must_be_positive(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Income.objects.create(
                    user=self.user,
                    source="Invalid",
                    amount=Decimal("0.00"),
                    received_on=date(2026, 10, 1),
                )

    def test_budget_end_date_cannot_precede_start_date(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Budget.objects.create(
                    user=self.user,
                    name="Invalid",
                    amount=Decimal("100.00"),
                    start_date=date(2026, 10, 31),
                    end_date=date(2026, 10, 1),
                )

    def test_profile_includes_allowance_and_preferences(self):
        profile = Profile.objects.create(
            user=self.user,
            allowance_amount=Decimal("250.00"),
            preferences={"week_starts_on": "monday"},
        )

        self.assertEqual(profile.allowance_amount, Decimal("250.00"))
        self.assertEqual(profile.preferences, {"week_starts_on": "monday"})

    def test_registration_creates_profile(self):
        client = APIClient()
        response = client.post(
            "/api/auth/register/",
            {
                "username": "newstudent",
                "email": "newstudent@example.com",
                "password": "A-different-safe-password-851!",
                "password_confirm": "A-different-safe-password-851!",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 201)
        registered_user = get_user_model().objects.get(username="newstudent")
        self.assertTrue(Profile.objects.filter(user=registered_user).exists())


class FinanceWorkflowApiTests(TestCase):
    def setUp(self):
        user_model = get_user_model()
        self.user = user_model.objects.create_user(
            username="finance-user",
            email="finance@example.com",
            password="A-safe-test-password-739!",
        )
        self.other_user = user_model.objects.create_user(
            username="other-user",
            email="other@example.com",
            password="A-different-test-password-739!",
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.today = date.today()

    def test_savings_goal_contributions_validate_and_notify_on_completion(self):
        response = self.client.post(
            "/api/goals/",
            {"name": "Laptop", "target_amount": "500.00", "current_amount": "100.00"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        goal_id = response.data["id"]

        response = self.client.post(
            f"/api/goals/{goal_id}/contribute/",
            {"amount": "400.00"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["progress_percent"], 100)
        self.assertEqual(Notification.objects.filter(user=self.user, title="Savings goal reached").count(), 1)

        response = self.client.post(
            f"/api/goals/{goal_id}/contribute/",
            {"amount": "0.01"},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertEqual(SavingsGoal.objects.get(pk=goal_id).current_amount, Decimal("500.00"))

    def test_editing_a_goal_to_completion_creates_a_notification(self):
        response = self.client.post(
            "/api/goals/",
            {"name": "Textbooks", "target_amount": "120.00", "current_amount": "20.00"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)

        response = self.client.patch(
            f"/api/goals/{response.data['id']}/",
            {"current_amount": "120.00"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            Notification.objects.filter(user=self.user, title="Savings goal reached").count(),
            1,
        )

    def test_goal_records_are_private_to_their_owner(self):
        goal = SavingsGoal.objects.create(
            user=self.other_user,
            name="Private goal",
            target_amount=Decimal("100.00"),
        )

        response = self.client.get(f"/api/goals/{goal.pk}/")

        self.assertEqual(response.status_code, 404)

    def test_expense_changes_emit_deduplicated_budget_threshold_alerts(self):
        budget_response = self.client.post(
            "/api/budgets/",
            {
                "name": "Monthly",
                "amount": "100.00",
                "start_date": self.today.isoformat(),
                "end_date": self.today.isoformat(),
            },
            format="json",
        )
        self.assertEqual(budget_response.status_code, 201)

        expense_response = self.client.post(
            "/api/expenses/",
            {
                "category": "Books",
                "amount": "80.00",
                "spent_on": self.today.isoformat(),
            },
            format="json",
        )
        self.assertEqual(expense_response.status_code, 201)
        self.assertEqual(
            Notification.objects.filter(user=self.user, title__startswith="Budget alert").count(),
            1,
        )
        self.assertEqual(
            self.client.post("/api/notifications/", {"title": "User-created"}, format="json").status_code,
            405,
        )

        expense_id = expense_response.data["id"]
        response = self.client.patch(
            f"/api/expenses/{expense_id}/",
            {"amount": "100.00"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            Notification.objects.filter(user=self.user, title__startswith="Budget alert").count(),
            2,
        )

        response = self.client.post("/api/notifications/mark_all_read/")
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Notification.objects.filter(user=self.user, is_read=False).exists())

    def test_notifications_list_and_mark_read_are_owner_scoped(self):
        notification = Notification.objects.create(
            user=self.user,
            title="Budget alert",
            message="You reached 80% of your budget.",
        )
        private_notification = Notification.objects.create(
            user=self.other_user,
            title="Private alert",
            message="This belongs to another user.",
        )

        response = self.client.get("/api/notifications/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [notification.id])

        response = self.client.post(f"/api/notifications/{notification.id}/mark_read/")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["is_read"])

        response = self.client.post(f"/api/notifications/{private_notification.id}/mark_read/")
        self.assertEqual(response.status_code, 404)

    def test_push_device_registration_and_removal_are_owner_scoped(self):
        token = "test-browser-token"
        self.client.force_authenticate(user=self.user)

        response = self.client.post("/api/notifications/devices/", {"token": token}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertTrue(FCMDevice.objects.filter(user=self.user, token=token).exists())

        other_client = APIClient()
        other_client.force_authenticate(user=self.other_user)
        response = other_client.delete("/api/notifications/devices/", {"token": token}, format="json")
        self.assertEqual(response.status_code, 204)
        self.assertTrue(FCMDevice.objects.filter(user=self.user, token=token).exists())

        response = self.client.delete("/api/notifications/devices/", {"token": token}, format="json")
        self.assertEqual(response.status_code, 204)
        self.assertFalse(FCMDevice.objects.filter(token=token).exists())

    def test_income_creation_sends_email_after_commit(self):
        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(
                "/api/incomes/",
                {
                    "source": "Freelancing",
                    "amount": "250.00",
                    "received_on": self.today.isoformat(),
                },
                format="json",
            )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, [self.user.email])
        self.assertIn("Income recorded", mail.outbox[0].subject)
        notification = Notification.objects.get(user=self.user, title="Income recorded")
        self.assertIsNotNone(notification.email_sent_at)

    def test_budget_overflow_sends_email_and_80_percent_alert_does_not(self):
        budget_response = self.client.post(
            "/api/budgets/",
            {
                "name": "Monthly",
                "amount": "100.00",
                "start_date": self.today.isoformat(),
                "end_date": self.today.isoformat(),
            },
            format="json",
        )
        self.assertEqual(budget_response.status_code, 201)

        with self.captureOnCommitCallbacks(execute=True):
            response = self.client.post(
                "/api/expenses/",
                {
                    "category": "Books",
                    "amount": "100.00",
                    "spent_on": self.today.isoformat(),
                },
                format="json",
            )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(mail.outbox), 2)
        self.assertTrue(any("Budget alert: Monthly" in email.subject for email in mail.outbox))
        threshold_notifications = Notification.objects.filter(
            user=self.user,
            title="Budget alert: Monthly",
        )
        self.assertEqual(threshold_notifications.count(), 2)
        self.assertEqual(threshold_notifications.filter(email_sent_at__isnull=True).count(), 1)
        self.assertEqual(threshold_notifications.filter(email_sent_at__isnull=False).count(), 1)

    def test_analytics_and_on_demand_pdf_use_only_the_authenticated_users_data(self):
        Expense.objects.create(
            user=self.user,
            category="Books",
            amount=Decimal("25.00"),
            spent_on=self.today,
        )
        Income.objects.create(
            user=self.user,
            source="Allowance",
            amount=Decimal("100.00"),
            received_on=self.today,
        )
        Expense.objects.create(
            user=self.other_user,
            category="Private",
            amount=Decimal("999.00"),
            spent_on=self.today,
        )
        period = {
            "start_date": self.today.isoformat(),
            "end_date": self.today.isoformat(),
        }

        response = self.client.get("/api/analytics/overview/", period)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["income"], Decimal("100.00"))
        self.assertEqual(response.data["expenses"], Decimal("25.00"))
        self.assertEqual(response.data["net"], Decimal("75.00"))
        self.assertEqual(response.data["category_breakdown"][0]["category"], "Books")

        response = self.client.get("/api/analytics/trends/", period)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["monthly_trends"]), 1)

        response = self.client.get("/api/analytics/report.pdf", period)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "application/pdf")
        self.assertIn("attachment; filename=", response["Content-Disposition"])
        self.assertTrue(response.content.startswith(b"%PDF-"))
        self.assertEqual(Report.objects.filter(user=self.user).count(), 0)

        invalid_period = {"start_date": self.today.isoformat(), "end_date": "2020-01-01"}
        response = self.client.get("/api/analytics/categories/", invalid_period)
        self.assertEqual(response.status_code, 400)
        response = self.client.get("/api/analytics/report.pdf", invalid_period)
        self.assertEqual(response.status_code, 400)
