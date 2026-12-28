"""Admin screens to read and edit the shared rows."""
from django.contrib import admin

from . import models


@admin.register(models.Agency)
class AgencyAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "city", "type", "plan", "suspended", "created_at")
    search_fields = ("name", "slug", "email", "city")
    list_filter = ("type", "plan", "suspended")


@admin.register(models.Agent)
class AgentAdmin(admin.ModelAdmin):
    list_display = ("name", "agency", "role", "email", "active")
    search_fields = ("name", "email", "phone")
    list_filter = ("active",)


@admin.register(models.Property)
class PropertyAdmin(admin.ModelAdmin):
    list_display = ("title", "agency", "city", "purpose", "type", "price", "currency", "status", "featured")
    search_fields = ("title", "city", "location")
    list_filter = ("purpose", "type", "status", "featured", "city")


@admin.register(models.Lead)
class LeadAdmin(admin.ModelAdmin):
    list_display = ("name", "agency", "phone", "email", "source", "status", "created_at")
    search_fields = ("name", "email", "phone")
    list_filter = ("status", "source")


@admin.register(models.Visit)
class VisitAdmin(admin.ModelAdmin):
    list_display = ("id", "agency", "lead", "property", "scheduled_at", "status")
    list_filter = ("status",)


@admin.register(models.Message)
class MessageAdmin(admin.ModelAdmin):
    list_display = ("id", "lead", "agency", "role", "created_at")
    list_filter = ("role",)


@admin.register(models.Followup)
class FollowupAdmin(admin.ModelAdmin):
    list_display = ("title", "agency", "lead", "channel", "due_at", "status")
    list_filter = ("status", "channel")


@admin.register(models.CallLog)
class CallLogAdmin(admin.ModelAdmin):
    list_display = ("caller_name", "agency", "phone", "status", "source", "called_at")
    list_filter = ("status", "source")


@admin.register(models.AutomationMessage)
class AutomationMessageAdmin(admin.ModelAdmin):
    list_display = ("id", "agency", "type", "channel", "recipient", "status", "created_at")
    list_filter = ("status", "channel", "type")


@admin.register(models.AutomationLog)
class AutomationLogAdmin(admin.ModelAdmin):
    list_display = ("id", "agency", "type", "detail", "created_at")


@admin.register(models.VisitNotification)
class VisitNotificationAdmin(admin.ModelAdmin):
    list_display = ("id", "agency", "visit", "channel", "recipient", "status")


@admin.register(models.Service)
class ServiceAdmin(admin.ModelAdmin):
    list_display = ("title", "agency", "category", "pricing_type", "price_from", "currency")
    list_filter = ("category", "pricing_type")


@admin.register(models.PropertyDocument)
class PropertyDocumentAdmin(admin.ModelAdmin):
    list_display = ("title", "agency", "property", "category", "status")
    list_filter = ("status", "category")


@admin.register(models.PropertyPriceHistory)
class PropertyPriceHistoryAdmin(admin.ModelAdmin):
    list_display = ("property", "agency", "price", "recorded_at")


@admin.register(models.AuthToken)
class AuthTokenAdmin(admin.ModelAdmin):
    list_display = ("id", "account_type", "account_id", "purpose", "expires_at")


@admin.register(models.PlatformAdmin)
class PlatformAdminAdmin(admin.ModelAdmin):
    list_display = ("name", "email", "created_at")


@admin.register(models.PlatformSetting)
class PlatformSettingAdmin(admin.ModelAdmin):
    list_display = ("key", "value")
