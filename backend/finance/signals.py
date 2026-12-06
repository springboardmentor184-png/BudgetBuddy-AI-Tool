import logging

from django.core.mail import send_mail
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import Notification, Profile

logger = logging.getLogger(__name__)

# Notifications that are also sent by email. Budget alerts are not listed here
# because the budget summary view already emails them (once at 100% and once
# when the budget is exceeded).
EMAIL_SUBJECTS = {
    "Savings goal milestone": "BudgetBuddy - Savings Goal Milestone",
    "Savings reminder": "BudgetBuddy - Savings Goal Reminder",
    "Monthly report reminder": "BudgetBuddy - Monthly Report Reminder",
}


@receiver(post_save, sender=Notification)
def email_new_notification(sender, instance, created, **kwargs):
    """Email the user when one of the notifications above is created."""
    if not created:
        return

    subject = next(
        (text for prefix, text in EMAIL_SUBJECTS.items()
         if instance.message.startswith(prefix)),
        None,
    )
    if subject is None:
        return

    user = instance.user

    # Respect the user's preference from the Profile page.
    profile = Profile.objects.filter(user=user).first()
    if profile is not None and not profile.email_alerts:
        return

    recipient = (getattr(user, "email", "") or "").strip()
    if not recipient:
        return

    body = (
        f"Hello {user.get_username()},\n\n"
        f"{instance.message}\n\n"
        "Please sign in to BudgetBuddy to review your savings and reports.\n\n"
        "Regards,\n"
        "BudgetBuddy"
    )
    try:
        send_mail(subject, body, None, [recipient], fail_silently=False)
    except Exception:
        # Email problems must never break the app.
        logger.exception("Failed to send a notification email to user %s.", user.pk)