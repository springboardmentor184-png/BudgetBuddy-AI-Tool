from django.urls import path
from .views import PdfReportView, ExcelReportView

urlpatterns = [
    path("reports/pdf/", PdfReportView.as_view()),
    path("reports/excel/", ExcelReportView.as_view()),
]