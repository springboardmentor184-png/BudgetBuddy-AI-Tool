from django.contrib import admin
from django.urls import path, include

urlpatterns = [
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