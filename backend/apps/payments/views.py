import base64
import hashlib
import hmac
import json
import os
import time
import urllib.error
import urllib.request

from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.notifications.helpers import create_notification, notify_admins
from .models import Payment

PRICE_IN_PAISE = 9900


def create_razorpay_order(receipt):
    key_id = os.getenv('RAZORPAY_KEY_ID')
    key_secret = os.getenv('RAZORPAY_KEY_SECRET')

    login = base64.b64encode((key_id + ':' + key_secret).encode('utf-8')).decode('utf-8')
    data = {'amount': PRICE_IN_PAISE, 'currency': 'INR', 'receipt': receipt}

    request = urllib.request.Request(
        'https://api.razorpay.com/v1/orders',
        data=json.dumps(data).encode('utf-8'),
        headers={
            'Authorization': 'Basic ' + login,
            'Content-Type': 'application/json',
        },
        method='POST',
    )
    reply = urllib.request.urlopen(request, timeout=15)
    return json.loads(reply.read().decode('utf-8'))


class CreateOrderView(APIView):

    def post(self, request):
        if request.user.role != 'student':
            return Response(
                {'error': 'You already have premium or admin access.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        key_id = os.getenv('RAZORPAY_KEY_ID')
        key_secret = os.getenv('RAZORPAY_KEY_SECRET')
        if not key_id or not key_secret:
            return Response(
                {'error': 'Payments are not set up on this server.'},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        receipt = 'bb-' + str(request.user.id) + '-' + str(int(time.time()))

        try:
            order = create_razorpay_order(receipt)
        except urllib.error.HTTPError as error:
            print('Razorpay error:', error, error.read().decode('utf-8'))
            return Response(
                {'error': 'Could not start the payment. Please try again.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )
        except Exception as error:
            print('Razorpay error:', error)
            return Response(
                {'error': 'Could not start the payment. Please try again.'},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        Payment.objects.create(
            user=request.user,
            order_id=order['id'],
            amount=PRICE_IN_PAISE,
        )

        return Response({
            'order_id': order['id'],
            'amount': PRICE_IN_PAISE,
            'currency': 'INR',
            'key_id': key_id,
        }, status=status.HTTP_201_CREATED)


class VerifyPaymentView(APIView):

    def post(self, request):
        order_id = str(request.data.get('razorpay_order_id', ''))
        payment_id = str(request.data.get('razorpay_payment_id', ''))
        signature = str(request.data.get('razorpay_signature', ''))

        payment = Payment.objects.filter(order_id=order_id, user=request.user).first()
        if payment is None:
            return Response({'error': 'Payment not found.'}, status=status.HTTP_404_NOT_FOUND)

        if payment.status == 'paid':
            return Response({'message': 'Payment already confirmed.', 'role': request.user.role})

        key_secret = os.getenv('RAZORPAY_KEY_SECRET', '')
        text = order_id + '|' + payment_id
        expected = hmac.new(key_secret.encode('utf-8'), text.encode('utf-8'), hashlib.sha256).hexdigest()

        if not hmac.compare_digest(expected.encode('utf-8'), signature.encode('utf-8')):
            title = 'Payment verification failed: ' + request.user.username
            message = (
                'A payment from ' + request.user.username + ' could not be verified. '
                'Order id: ' + order_id + '. Check the Payments table in the admin panel.'
            )
            notify_admins('payment', title, message)
            return Response(
                {'error': 'Payment could not be verified.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        payment.status = 'paid'
        payment.payment_id = payment_id
        payment.save()

        user = request.user
        if user.role == 'student':
            user.role = 'premium'
            user.save()

        amount_text = 'Rs. ' + str(payment.amount // 100)

        create_notification(
            user,
            'payment',
            'You are now a premium user',
            'Thank you for your payment of ' + amount_text + '. Premium gives you monthly PDF and '
            'Excel reports, which you can also email to yourself.',
        )

        notify_admins(
            'payment',
            'New premium purchase: ' + user.username,
            user.username + ' (' + user.email + ') paid ' + amount_text
            + ' and is now a premium user. Payment id: ' + payment_id + '.',
            send_email=True,
        )

        return Response({'message': 'Payment confirmed.', 'role': user.role})