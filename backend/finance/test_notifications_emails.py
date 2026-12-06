from datetime import date, timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .models import Notification, Profile

User = get_user_model()


class NotificationEmailChecks(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="anu", email="anu@example.com", password="StrongPass123")
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def _goal(self, **extra):
        data = {"title": "Laptop", "target_amount": "2000", "current_amount": "0"}
        data.update(extra)
        r = self.client.post("/api/savings-goals/", data, format="json")
        self.assertEqual(r.status_code, 201, r.content)
        return r.json()["id"]

    def test_milestone_emails_are_sent(self):
        gid = self._goal()
        self.client.patch(f"/api/savings-goals/{gid}/", {"current_amount": "1000.00"}, format="json")
        # 0 -> 1000 of 2000 crosses 25% and 50%
        self.assertEqual(len(mail.outbox), 2)
        self.assertTrue(all("Savings Goal Milestone" in m.subject for m in mail.outbox))
        self.assertEqual(mail.outbox[0].to, ["anu@example.com"])
        self.assertIn("25%", mail.outbox[0].body)
        self.assertIn("50%", mail.outbox[1].body)

    def test_no_duplicate_email_for_same_milestone(self):
        gid = self._goal()
        self.client.patch(f"/api/savings-goals/{gid}/", {"current_amount": "1000.00"}, format="json")
        self.client.patch(f"/api/savings-goals/{gid}/", {"current_amount": "1000.00"}, format="json")
        self.assertEqual(len(mail.outbox), 2)

    def test_email_switch_off_stops_emails_but_keeps_in_app_notifications(self):
        Profile.objects.create(user=self.user, email_alerts=False)
        gid = self._goal()
        self.client.patch(f"/api/savings-goals/{gid}/", {"current_amount": "1000.00"}, format="json")
        self.assertEqual(len(mail.outbox), 0)
        self.assertEqual(Notification.objects.filter(user=self.user, message__startswith="Savings goal milestone").count(), 2)

    def test_savings_reminder_email_sent_once(self):
        self._goal(target_date=str(timezone.localdate() + timedelta(days=3)), current_amount="100")
        mail.outbox.clear()
        self.client.get("/api/notifications/")
        reminders = [m for m in mail.outbox if "Savings Goal Reminder" in m.subject]
        self.assertEqual(len(reminders), 1, [m.subject for m in mail.outbox])
        self.client.get("/api/notifications/")
        self.assertEqual(len([m for m in mail.outbox if "Savings Goal Reminder" in m.subject]), 1)

    def test_monthly_report_reminder_email(self):
        with mock.patch("django.utils.timezone.localdate", return_value=date(2026, 12, 3)):
            self.client.get("/api/notifications/")
        subjects = [m.subject for m in mail.outbox]
        self.assertIn("BudgetBuddy - Monthly Report Reminder", subjects)

    def test_budget_alert_notifications_are_not_double_emailed(self):
        # A budget alert notification created directly must not trigger this signal.
        Notification.objects.create(user=self.user, message="Budget alert — Food (2026-11): You have reached your budget limit.")
        self.assertEqual(len(mail.outbox), 0)

    def test_user_without_email_is_skipped_quietly(self):
        nomail = User.objects.create_user(username="nomail", email="", password="StrongPass123")
        Notification.objects.create(user=nomail, message="Savings goal milestone — x (25%): test")
        self.assertEqual(len(mail.outbox), 0)

    def test_email_failure_does_not_break_the_app(self):
        with mock.patch("finance.signals.send_mail", side_effect=OSError("SMTP blocked")):
            gid = self._goal()
            r = self.client.patch(f"/api/savings-goals/{gid}/", {"current_amount": "1000.00"}, format="json")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(Notification.objects.filter(user=self.user).count(), 2)