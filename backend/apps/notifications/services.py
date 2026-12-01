import logging
import smtplib

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone

from .models import FCMDevice, Notification

logger = logging.getLogger(__name__)


def create_notification(
    *,
    user,
    title,
    message,
    notification_type="general",
    dedupe_key="",
    email=True,
):
    if dedupe_key:
        notification, created = Notification.objects.get_or_create(
            user=user,
            dedupe_key=dedupe_key,
            defaults={
                "title": title,
                "message": message,
                "notification_type": notification_type,
            },
        )
    else:
        notification = Notification.objects.create(
            user=user,
            title=title,
            message=message,
            notification_type=notification_type,
        )
        created = True

    if created:
        transaction.on_commit(
            lambda: _dispatch_notification(
                notification_id=notification.pk,
                user_id=user.pk,
                recipient=user.email if email else "",
                title=title,
                message=message,
            )
        )

    return notification, created


def _dispatch_notification(*, notification_id, user_id, recipient, title, message):
    if recipient:
        sent = _send_notification_email(
            user_id=user_id,
            recipient=recipient,
            title=title,
            message=message,
        )
        if sent and settings.EMAIL_BACKEND != "django.core.mail.backends.console.EmailBackend":
            Notification.objects.filter(
                pk=notification_id,
                email_sent_at__isnull=True,
            ).update(email_sent_at=timezone.now())
    _send_notification_push(user_id=user_id, title=title, message=message)


def _send_notification_email(*, user_id, recipient, title, message):
    try:
        sent_count = send_mail(
            subject=f"BudgetBuddy: {title}",
            message=message,
            from_email=None,
            recipient_list=[recipient],
            fail_silently=False,
        )
    except (OSError, smtplib.SMTPException, ValueError):
        logger.exception("Could not send BudgetBuddy email notification to user %s", user_id)
        return False

    if sent_count != 1:
        logger.error("Email backend did not accept the notification for user %s", user_id)
        return False
    if settings.EMAIL_BACKEND == "django.core.mail.backends.console.EmailBackend":
        logger.warning(
            "Notification email for user %s was printed to the backend console only; SMTP is not configured.",
            user_id,
        )
    return True


def _get_firebase_app():
    credential_file = settings.FCM_SERVICE_ACCOUNT_FILE
    if not credential_file:
        return None

    from firebase_admin import credentials, exceptions, get_app, initialize_app

    try:
        return get_app()
    except ValueError:
        pass

    try:
        return initialize_app(credentials.Certificate(credential_file))
    except (OSError, ValueError, exceptions.FirebaseError):
        logger.exception("Could not initialize Firebase Cloud Messaging.")
        return None


def _send_notification_push(*, user_id, title, message):
    app = _get_firebase_app()
    if app is None:
        return

    from firebase_admin import exceptions, messaging

    for device in FCMDevice.objects.filter(user_id=user_id).iterator():
        try:
            messaging.send(
                messaging.Message(
                    notification=messaging.Notification(title=title, body=message),
                    token=device.token,
                ),
                app=app,
            )
        except messaging.UnregisteredError:
            device.delete()
            logger.info("Removed expired FCM token for user %s", user_id)
        except exceptions.FirebaseError:
            logger.exception("Could not send BudgetBuddy push notification to user %s", user_id)
