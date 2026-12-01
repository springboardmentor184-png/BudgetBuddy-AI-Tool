import base64
import json
import os
import threading
import urllib.error
import urllib.request

from django.conf import settings
from django.core.mail import EmailMessage

from apps.authentication.models import User
from apps.profiles.models import Profile
from .models import Notification


def send_with_brevo(to_email, subject, body, files):
    data = {
        'sender': {'name': 'BudgetBuddy', 'email': os.getenv('EMAIL_SENDER')},
        'to': [{'email': to_email}],
        'subject': subject,
        'textContent': body,
    }

    if files:
        attachments = []
        for file_name, file_bytes in files:
            attachments.append({
                'name': file_name,
                'content': base64.b64encode(file_bytes).decode('utf-8'),
            })
        data['attachment'] = attachments

    request = urllib.request.Request(
        'https://api.brevo.com/v3/smtp/email',
        data=json.dumps(data).encode('utf-8'),
        headers={
            'api-key': os.getenv('BREVO_API_KEY'),
            'Content-Type': 'application/json',
            'Accept': 'application/json',
        },
        method='POST',
    )
    urllib.request.urlopen(request, timeout=20)


def deliver_email(to_email, subject, body, files):
    # this runs in the background, so it must not touch the database
    try:
        if os.getenv('BREVO_API_KEY') and os.getenv('EMAIL_SENDER'):
            send_with_brevo(to_email, subject, body, files)
        else:
            message = EmailMessage(
                subject=subject,
                body=body,
                from_email=settings.DEFAULT_FROM_EMAIL,
                to=[to_email],
            )
            if files:
                for file_name, file_bytes in files:
                    message.attach(file_name, file_bytes)
            message.send()
    except urllib.error.HTTPError as error:
        print('Email could not be sent:', error, error.read().decode('utf-8'))
    except Exception as error:
        print('Email could not be sent:', error)


def send_email_in_background(to_email, subject, body, files=None):
    worker = threading.Thread(target=deliver_email, args=(to_email, subject, body, files))
    worker.start()


def send_email_for_notification(user, title, message):
    # no email address means nothing to send
    if not user.email:
        return

    # the student can switch emails off in their profile
    profile = Profile.objects.filter(user=user).first()
    if profile is not None and not profile.email_notifications:
        return

    subject = 'BudgetBuddy: ' + title
    body = 'Hello ' + user.username + ',\n\n' + message + '\n\n- BudgetBuddy'
    send_email_in_background(user.email, subject, body)


def create_notification(user, notification_type, title, message, once=False, send_email=True):
    # the title column only holds 100 characters
    title = title[:100]

    # if once is True, do nothing when the same alert already exists
    if once:
        already_sent = Notification.objects.filter(
            user=user,
            notification_type=notification_type,
            title=title,
        ).exists()
        if already_sent:
            return

    Notification.objects.create(
        user=user,
        notification_type=notification_type,
        title=title,
        message=message,
    )

    if send_email:
        send_email_for_notification(user, title, message)


def notify_admins(notification_type, title, message, send_email=False):
    admins = User.objects.filter(role='admin', is_active=True)

    for admin in admins:
        create_notification(admin, notification_type, title, message, send_email=send_email)