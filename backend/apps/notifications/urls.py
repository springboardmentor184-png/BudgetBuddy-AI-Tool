from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import FCMDeviceView, NotificationViewSet

router = DefaultRouter()
router.register("", NotificationViewSet, basename="notification")
urlpatterns = [
    path("devices/", FCMDeviceView.as_view(), name="notification-devices"),
    *router.urls,
]
