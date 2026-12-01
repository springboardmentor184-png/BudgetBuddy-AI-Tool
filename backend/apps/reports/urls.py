from django.urls import path

from .views import ReportDetailView, ReportDownloadView, ReportEmailView, ReportView

urlpatterns = [
    path('', ReportView.as_view()),
    path('<int:pk>/', ReportDetailView.as_view()),
    path('<int:pk>/download/', ReportDownloadView.as_view()),
    path('<int:pk>/email/', ReportEmailView.as_view()),
]