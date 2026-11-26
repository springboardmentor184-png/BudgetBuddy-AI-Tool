from datetime import date, timedelta
from decimal import Decimal
from io import BytesIO, StringIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core import mail
from django.db import IntegrityError, transaction
from django.core.management import call_command
from django.test import TestCase, override_settings
from openpyxl import load_workbook
from rest_framework.test import APIClient

from apps.analytics.models import Report
from apps.budgets.models import Budget
from apps.expenses.models import Expense
from apps.goals.models import SavingsGoal
from apps.incomes.models import Income
from apps.notifications.models import FCMDevice, Notification
from apps.notifications.services import create_notification
from apps.profiles.models import Profile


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
        self.assertEqual(self.user.notifications.get(), notification)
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

    def test_profile_api_uses_username_and_does_not_expose_display_name(self):
        client = APIClient()
        client.force_authenticate(self.user)

        response = client.get("/api/profiles/me/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["username"], self.user.username)
        self.assertNotIn("display_name", response.data)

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

    def test_jwt_login_authorizes_owner_scoped_api(self):
        user = get_user_model().objects.create_user(
            username="jwt-student",
            password="A-different-safe-password-855!",
        )
        client = APIClient()
        token = client.post(
            "/api/auth/token/",
            {"username": user.username, "password": "A-different-safe-password-855!"},
            format="json",
        )
        self.assertEqual(token.status_code, 200)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.data['access']}")
        self.assertEqual(client.get("/api/expenses/").status_code, 200)
        self.assertEqual(APIClient().get("/api/expenses/").status_code, 401)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_savings_goal_completion_generates_notification_and_email(self):
        client = APIClient()
        client.force_authenticate(self.user)

        with self.captureOnCommitCallbacks(execute=True) as callbacks:
            response = client.post(
                "/api/goals/",
                {
                    "name": "Emergency fund",
                    "target_amount": "100.00",
                    "current_amount": "100.00",
                    "target_date": "2026-12-31",
                },
                format="json",
            )

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["status_label"], "completed")
        self.assertEqual(len(callbacks), 1)
        notification = Notification.objects.get(user=self.user, notification_type="goal_completed")
        self.assertFalse(notification.is_read)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("Savings goal completed", mail.outbox[0].subject)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_savings_goal_reaching_80_percent_generates_one_notification_and_email(self):
        client = APIClient()
        client.force_authenticate(self.user)
        goal = SavingsGoal.objects.create(
            user=self.user,
            name="Travel fund",
            target_amount=Decimal("1000.00"),
            current_amount=Decimal("700.00"),
        )

        with self.captureOnCommitCallbacks(execute=True):
            response = client.patch(
                f"/api/goals/{goal.pk}/",
                {"current_amount": "800.00"},
                format="json",
            )
            self.assertEqual(response.status_code, 200)

            response = client.patch(
                f"/api/goals/{goal.pk}/",
                {"current_amount": "850.00"},
                format="json",
            )
            self.assertEqual(response.status_code, 200)

        notification = Notification.objects.get(
            user=self.user,
            notification_type="goal_progress",
            dedupe_key=f"goal:{goal.pk}:progress:80",
        )
        self.assertIn("800.00 of your 1000.00 target", notification.message)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, [self.user.email])
        self.assertIn("80% savings goal reached", mail.outbox[0].subject)
        self.assertIn(notification.message, mail.outbox[0].body)
        self.assertEqual(
            Notification.objects.filter(
                user=self.user,
                notification_type="goal_progress",
                dedupe_key=f"goal:{goal.pk}:progress:80",
            ).count(),
            1,
        )

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_add_money_to_savings_goal_sends_email_and_rejects_excess_contribution(self):
        goal = SavingsGoal.objects.create(
            user=self.user,
            name="Travel fund",
            target_amount=Decimal("1000.00"),
            current_amount=Decimal("100.00"),
        )
        client = APIClient()
        client.force_authenticate(self.user)

        with self.captureOnCommitCallbacks(execute=True):
            added = client.post(
                f"/api/goals/{goal.pk}/add-money/",
                {"amount": "125.00"},
                format="json",
            )
        self.assertEqual(added.status_code, 200)
        self.assertEqual(added.data["current_amount"], "225.00")
        self.assertEqual(added.data["remaining"], Decimal("775.00"))
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, [self.user.email])
        self.assertIn("Money added to savings goal", mail.outbox[0].subject)

        excess = client.post(
            f"/api/goals/{goal.pk}/add-money/",
            {"amount": "775.01"},
            format="json",
        )
        self.assertEqual(excess.status_code, 400)
        goal.refresh_from_db()
        self.assertEqual(goal.current_amount, Decimal("225.00"))

        other = get_user_model().objects.create_user(
            username="other-goal-owner",
            email="other-goal-owner@example.com",
            password="Another-safe-password-852!",
        )
        client.force_authenticate(other)
        self.assertEqual(
            client.post(
                f"/api/goals/{goal.pk}/add-money/",
                {"amount": "10.00"},
                format="json",
            ).status_code,
            404,
        )

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_expense_and_80_percent_budget_warning_send_emails(self):
        client = APIClient()
        client.force_authenticate(self.user)
        budget = client.post(
            "/api/budgets/",
            {
                "name": "November",
                "amount": "100.00",
                "start_date": "2026-11-01",
                "end_date": "2026-11-30",
            },
            format="json",
        )
        self.assertEqual(budget.status_code, 201)

        with self.captureOnCommitCallbacks(execute=True):
            expense = client.post(
                "/api/expenses/",
                {
                    "category": "Food",
                    "amount": "80.00",
                    "spent_on": "2026-11-18",
                },
                format="json",
            )

        self.assertEqual(expense.status_code, 201)
        self.assertEqual(len(mail.outbox), 2)
        self.assertTrue(any("Expense recorded" in item.subject for item in mail.outbox))
        self.assertTrue(any("Budget approaching limit" in item.subject for item in mail.outbox))
        self.assertTrue(all(item.to == [self.user.email] for item in mail.outbox))

    def test_savings_reminder_command_generates_due_reminder(self):
        target_date = date.today() + timedelta(days=9)
        goal = SavingsGoal.objects.create(
            user=self.user,
            name="Travel fund",
            target_amount=Decimal("1000.00"),
            current_amount=Decimal("200.00"),
            target_date=target_date,
        )
        client = APIClient()
        client.force_authenticate(self.user)
        self.assertEqual(client.get("/api/notifications/").data, [])

        with patch("apps.notifications.signals.timezone.localdate", return_value=target_date - timedelta(days=5)):
            call_command("send_financial_reminders", stdout=StringIO())

        reminder = Notification.objects.get(
            user=self.user,
            notification_type="goal_reminder",
            dedupe_key=f"goal:{goal.pk}:reminder:{target_date}",
        )
        self.assertIn("800.00 remains", reminder.message)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_budget_overspend_is_deduplicated_and_email_is_sent_once(self):
        client = APIClient()
        client.force_authenticate(self.user)
        budget = client.post(
            "/api/budgets/",
            {
                "name": "November",
                "amount": "50.00",
                "start_date": "2026-11-01",
                "end_date": "2026-11-30",
            },
            format="json",
        )
        self.assertEqual(budget.status_code, 201)

        with self.captureOnCommitCallbacks(execute=True) as callbacks:
            first = client.post(
                "/api/expenses/",
                {
                    "category": "Food",
                    "amount": "60.00",
                    "spent_on": "2026-11-18",
                },
                format="json",
            )
            second = client.post(
                "/api/expenses/",
                {
                    "category": "Travel",
                    "amount": "5.00",
                    "spent_on": "2026-11-19",
                },
                format="json",
            )
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 201)

        alerts = Notification.objects.filter(
            user=self.user,
            notification_type="budget_overspending",
        )
        self.assertEqual(alerts.count(), 1)
        self.assertEqual(len(callbacks), 3)
        overspend_emails = [message for message in mail.outbox if "overspent" in message.body or "exceeded" in message.subject.lower()]
        self.assertEqual(len(overspend_emails), 1)

    def test_notification_owner_and_read_actions(self):
        other = get_user_model().objects.create_user(
            username="other",
            email="other@example.com",
            password="Another-safe-password-852!",
        )
        own = Notification.objects.create(user=self.user, title="Own", message="Own message")
        Notification.objects.create(user=other, title="Other", message="Other message")

        client = APIClient()
        client.force_authenticate(self.user)
        listing = client.get("/api/notifications/")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual([item["id"] for item in listing.data], [own.id])

        marked = client.patch(f"/api/notifications/{own.id}/read/")
        self.assertEqual(marked.status_code, 200)
        own.refresh_from_db()
        self.assertTrue(own.is_read)

        second = Notification.objects.create(user=self.user, title="Second", message="Unread")
        marked_all = client.post("/api/notifications/read-all/")
        self.assertEqual(marked_all.status_code, 200)
        second.refresh_from_db()
        self.assertTrue(second.is_read)

    def test_fcm_device_registration_is_authenticated_and_owner_scoped(self):
        client = APIClient()
        self.assertEqual(
            client.post("/api/notifications/devices/", {"token": "browser-token"}, format="json").status_code,
            401,
        )

        client.force_authenticate(self.user)
        registered = client.post(
            "/api/notifications/devices/",
            {"token": "browser-token"},
            format="json",
        )
        self.assertEqual(registered.status_code, 201)
        self.assertEqual(FCMDevice.objects.get().user, self.user)
        repeated = client.post(
            "/api/notifications/devices/",
            {"token": "browser-token"},
            format="json",
        )
        self.assertEqual(repeated.status_code, 200)

        with patch("apps.notifications.services._get_firebase_app", return_value=object()), patch(
            "firebase_admin.messaging.send"
        ) as send_push:
            with self.captureOnCommitCallbacks(execute=True):
                create_notification(
                    user=self.user,
                    title="Push test",
                    message="Push body",
                    email=False,
                )
        send_push.assert_called_once()

        other = get_user_model().objects.create_user(
            username="other-device-user",
            email="other-device@example.com",
            password="Another-safe-password-852!",
        )
        client.force_authenticate(other)
        removed = client.delete(
            "/api/notifications/devices/",
            {"token": "browser-token"},
            format="json",
        )
        self.assertEqual(removed.status_code, 204, removed.data)
        self.assertEqual(FCMDevice.objects.get().user, self.user)

    def test_expense_income_budget_and_goal_crud(self):
        client = APIClient()
        client.force_authenticate(self.user)
        records = (
            (
                "/api/expenses/",
                {"category": "Food", "amount": "12.00", "spent_on": "2026-11-18"},
                {"category": "Books"},
            ),
            (
                "/api/incomes/",
                {"source": "Allowance", "amount": "120.00", "received_on": "2026-11-18"},
                {"source": "Scholarship"},
            ),
            (
                "/api/budgets/",
                {
                    "name": "Books",
                    "category": "Books",
                    "amount": "60.00",
                    "start_date": "2026-11-01",
                    "end_date": "2026-11-30",
                },
                {"amount": "70.00"},
            ),
            (
                "/api/goals/",
                {"name": "Laptop", "target_amount": "500.00", "current_amount": "100.00"},
                {"current_amount": "150.00"},
            ),
        )
        for endpoint, payload, update in records:
            created = client.post(endpoint, payload, format="json")
            self.assertEqual(created.status_code, 201)
            record_id = created.data["id"]
            self.assertEqual(client.get(f"{endpoint}{record_id}/").status_code, 200)
            changed = client.patch(f"{endpoint}{record_id}/", update, format="json")
            self.assertEqual(changed.status_code, 200)
            self.assertEqual(client.delete(f"{endpoint}{record_id}/").status_code, 204)

    def test_expense_filters_are_applied_and_validated(self):
        Expense.objects.create(
            user=self.user,
            category="Food",
            amount=Decimal("25.00"),
            spent_on=date(2026, 11, 10),
        )
        Expense.objects.create(
            user=self.user,
            category="Travel",
            amount=Decimal("100.00"),
            spent_on=date(2026, 11, 12),
        )
        other = get_user_model().objects.create_user(
            username="filter-other",
            password="Another-safe-password-853!",
        )
        Expense.objects.create(
            user=other,
            category="Food",
            amount=Decimal("1.00"),
            spent_on=date(2026, 11, 10),
        )

        client = APIClient()
        client.force_authenticate(self.user)
        filtered = client.get(
            "/api/expenses/?category=Food&date_from=2026-11-01&date_to=2026-11-30&min_amount=20&max_amount=30"
        )
        self.assertEqual(filtered.status_code, 200)
        self.assertEqual(len(filtered.data), 1)
        self.assertEqual(filtered.data[0]["category"], "Food")
        self.assertEqual(client.get("/api/expenses/?date_from=invalid").status_code, 400)
        self.assertEqual(client.get("/api/expenses/?date_to=2026-99-99").status_code, 400)
        self.assertEqual(client.get("/api/expenses/?min_amount=nan").status_code, 400)

    def test_analytics_endpoint_returns_owner_scoped_trends_and_budgets(self):
        Expense.objects.create(
            user=self.user,
            category="Books",
            amount=Decimal("30.00"),
            spent_on=date(2026, 11, 10),
        )
        Income.objects.create(
            user=self.user,
            source="Job",
            amount=Decimal("100.00"),
            received_on=date(2026, 11, 11),
        )
        Budget.objects.create(
            user=self.user,
            name="Books",
            category="Books",
            amount=Decimal("50.00"),
            start_date=date(2026, 11, 1),
            end_date=date(2026, 11, 30),
        )
        client = APIClient()
        client.force_authenticate(self.user)

        response = client.get("/api/analytics/?months=3")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data["months"]), 3)
        self.assertEqual(response.data["current_month"]["available_balance"], Decimal("100") - Decimal("30"))
        self.assertEqual(response.data["budget_utilization"][0]["utilization_percent"], 60.0)
        self.assertEqual(client.get("/api/analytics/?months=25").status_code, 400)
        summary = client.get("/api/dashboard/summary/")
        self.assertEqual(summary.status_code, 200)
        self.assertEqual(len(summary.data["recent_transactions"]), 2)

    def test_pdf_and_excel_reports_are_date_filtered_and_owner_scoped(self):
        Expense.objects.create(
            user=self.user,
            category="Books",
            amount=Decimal("30.00"),
            spent_on=date(2026, 11, 10),
            description="=HYPERLINK(\"https://example.invalid\")",
        )
        other = get_user_model().objects.create_user(
            username="report-other",
            password="Another-safe-password-854!",
        )
        Expense.objects.create(
            user=other,
            category="Travel",
            amount=Decimal("900.00"),
            spent_on=date(2026, 11, 10),
        )
        client = APIClient()
        client.force_authenticate(self.user)
        params = "?date_from=2026-11-01&date_to=2026-11-30"

        pdf = client.get(f"/api/reports/export/{params}&export_format=pdf")
        self.assertEqual(pdf.status_code, 200)
        self.assertEqual(pdf["Content-Type"], "application/pdf")
        self.assertTrue(pdf.content.startswith(b"%PDF"))
        report = Report.objects.get(user=self.user)
        self.assertEqual(report.data["expense_total"], "30.00")

        excel = client.get(f"/api/reports/export/{params}&export_format=xlsx")
        self.assertEqual(excel.status_code, 200)
        workbook = load_workbook(BytesIO(excel.content), read_only=True)
        self.assertEqual(workbook.sheetnames, ["Summary", "Income", "Expenses", "Budgets", "Savings goals"])
        self.assertIn(workbook["Expenses"]["D2"].data_type, {"s", "inlineStr"})
        self.assertTrue(workbook["Expenses"]["D2"].value.startswith("'="))
        self.assertEqual(client.get("/api/reports/export/?export_format=pdf").status_code, 400)
        self.assertEqual(
            client.get("/api/reports/export/?date_from=2026-99-99&date_to=2026-11-30").status_code,
            400,
        )
