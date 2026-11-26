from django.contrib import admin
from django.http import JsonResponse
from django.urls import path, include


# welcome message shown at the main backend address
def home(request):
    return JsonResponse({
        "app": "BudgetBuddy API",
        "status": "running",
        "admin": "/admin/",
        "api": "/api/",
    })


urlpatterns = [
    # welcome page
    path('', home),

    # admin panel
    path('admin/', admin.site.urls),

    # login, register
    path('api/auth/', include('accounts.urls')),

    # expenses and categories
    path('api/', include('expenses.urls')),

    # income
    path('api/', include('incomes.urls')),

    # budget
    path('api/', include('budgets.urls')),

    # goals
    path('api/', include('goals.urls')),

    # notifications
    path('api/', include('notifications.urls')),

    # analytics
    path('api/', include('analytics.urls')),

    # reports
    path('api/', include('reports.urls')),
]