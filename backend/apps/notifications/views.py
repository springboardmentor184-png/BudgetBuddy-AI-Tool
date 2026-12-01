from rest_framework import mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import FCMDevice, Notification
from .serializers import FCMDeviceSerializer, NotificationSerializer


class FCMDeviceView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = FCMDeviceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        _, created = FCMDevice.objects.update_or_create(
            token=serializer.validated_data["token"],
            defaults={"user": request.user},
        )
        return Response(
            {"registered": True},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )

    def delete(self, request):
        serializer = FCMDeviceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        FCMDevice.objects.filter(
            user=request.user,
            token=serializer.validated_data["token"],
        ).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class NotificationViewSet(mixins.DestroyModelMixin, viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user)

    @action(detail=True, methods=["post"], url_path="mark_read")
    def mark_read(self, request, pk=None):
        return self._mark_read(request, pk)

    @action(detail=True, methods=["patch"], url_path="read")
    def read(self, request, pk=None):
        return self._mark_read(request, pk)

    def _mark_read(self, request, pk):
        notification = self.get_object()
        if not notification.is_read:
            notification.is_read = True
            notification.save(update_fields=["is_read"])
        return Response(NotificationSerializer(notification).data)

    @action(detail=False, methods=["post"], url_path="mark_all_read")
    def mark_all_read(self, request):
        return self._mark_all_read()

    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        return self._mark_all_read()

    def _mark_all_read(self):
        self.get_queryset().filter(is_read=False).update(is_read=True)
        return Response(status=status.HTTP_204_NO_CONTENT)
