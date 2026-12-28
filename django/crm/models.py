"""Django models for the tables that the Next.js app creates.

Every model is unmanaged (managed = False). Django never creates, changes or
drops these tables. It only reads and writes rows, so the Next.js app stays the
owner of the schema.

Date and time columns are text. The Next.js app writes them as text
(for example "2026-12-24 06:10:00"), so simple text fields avoid format errors.
Flag columns such as ai_enabled and featured hold 0 or 1.
"""
from django.db import models


class Agency(models.Model):
    id = models.AutoField(primary_key=True)
    slug = models.CharField(max_length=255, unique=True)
    name = models.CharField(max_length=255)
    type = models.CharField(max_length=50, default="agency")
    owner_name = models.CharField(max_length=255, default="")
    email = models.CharField(max_length=255, unique=True)
    password_hash = models.TextField(default="")
    phone = models.CharField(max_length=64, default="")
    whatsapp = models.CharField(max_length=64, default="")
    city = models.CharField(max_length=120, default="")
    country = models.CharField(max_length=120, default="")
    address = models.TextField(default="")
    tagline = models.CharField(max_length=255, default="")
    about = models.TextField(default="")
    specialities = models.TextField(default="")
    license_no = models.CharField(max_length=120, default="")
    website = models.CharField(max_length=255, default="")
    years_experience = models.IntegerField(default=0)
    cover_url = models.TextField(default="")
    ai_name = models.CharField(max_length=120, default="PropElite Assistant")
    ai_greeting = models.TextField(default="")
    ai_tone = models.CharField(max_length=50, default="friendly")
    ai_enabled = models.IntegerField(default=1)
    created_at = models.TextField(default="")
    plan = models.CharField(max_length=50, default="starter")
    plan_started_at = models.TextField(default="")
    plan_renews_at = models.TextField(default="")
    suspended = models.IntegerField(default=0)
    email_verified = models.IntegerField(default=0)
    email_verified_at = models.TextField(default="")

    class Meta:
        managed = False
        db_table = "agencies"
        verbose_name_plural = "agencies"

    def __str__(self) -> str:
        return self.name


class Agent(models.Model):
    id = models.AutoField(primary_key=True)
    agency = models.ForeignKey(Agency, on_delete=models.DO_NOTHING, db_column="agency_id", related_name="agents")
    name = models.CharField(max_length=255)
    email = models.CharField(max_length=255, default="")
    phone = models.CharField(max_length=64, default="")
    role = models.CharField(max_length=120, default="Agent")
    active = models.IntegerField(default=1)
    created_at = models.TextField(default="")
    password_hash = models.TextField(default="")

    class Meta:
        managed = False
        db_table = "agents"

    def __str__(self) -> str:
        return self.name


class Lead(models.Model):
    id = models.AutoField(primary_key=True)
    agency = models.ForeignKey(Agency, on_delete=models.DO_NOTHING, db_column="agency_id", related_name="leads")
    session_id = models.TextField(default="")
    name = models.CharField(max_length=255, default="")
    email = models.CharField(max_length=255, default="")
    phone = models.CharField(max_length=64, default="")
    source = models.CharField(max_length=120, default="Website enquiry")
    interest = models.TextField(default="")
    message = models.TextField(default="")
    status = models.CharField(max_length=50, default="New")
    context = models.TextField(default="{}")
    created_at = models.TextField(default="")
    consent = models.IntegerField(default=0)
    budget = models.IntegerField(default=0)
    budget_currency = models.CharField(max_length=10, default="")
    preferences = models.TextField(default="{}")
    agent = models.ForeignKey(
        Agent, null=True, blank=True, on_delete=models.DO_NOTHING, db_column="agent_id", related_name="leads"
    )
    summary = models.TextField(default="")

    class Meta:
        managed = False
        db_table = "leads"

    def __str__(self) -> str:
        return self.name or self.email or f"Lead {self.pk}"


class Property(models.Model):
    id = models.AutoField(primary_key=True)
    agency = models.ForeignKey(Agency, on_delete=models.DO_NOTHING, db_column="agency_id", related_name="properties")
    title = models.CharField(max_length=255)
    description = models.TextField(default="")
    type = models.CharField(max_length=50, default="Apartment")
    purpose = models.CharField(max_length=50, default="Sale")
    price = models.IntegerField(default=0)
    currency = models.CharField(max_length=10, default="USD")
    city = models.CharField(max_length=120, default="")
    location = models.CharField(max_length=255, default="")
    bedrooms = models.IntegerField(default=0)
    bathrooms = models.IntegerField(default=0)
    area = models.IntegerField(default=0)
    area_unit = models.CharField(max_length=20, default="sq ft")
    features = models.TextField(default="")
    image_url = models.TextField(default="")
    status = models.CharField(max_length=50, default="Available")
    featured = models.IntegerField(default=0)
    created_at = models.TextField(default="")
    images = models.TextField(default="[]")
    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)
    nearby = models.TextField(default="")
    view_count = models.IntegerField(default=0)
    market_value = models.IntegerField(null=True, blank=True)
    valuation_verified = models.IntegerField(default=0)
    valuation_source = models.CharField(max_length=255, default="")
    tour_url = models.TextField(default="")
    tour_images = models.TextField(default="[]")

    class Meta:
        managed = False
        db_table = "properties"
        verbose_name_plural = "properties"

    def __str__(self) -> str:
        return self.title


class Visit(models.Model):
    id = models.AutoField(primary_key=True)
    agency = models.ForeignKey(Agency, on_delete=models.DO_NOTHING, db_column="agency_id", related_name="visits")
    lead = models.ForeignKey(Lead, on_delete=models.DO_NOTHING, db_column="lead_id", related_name="visits")
    property = models.ForeignKey(
        Property, on_delete=models.DO_NOTHING, db_column="property_id", related_name="visits"
    )
    scheduled_at = models.TextField(default="")
    status = models.CharField(max_length=50, default="Pending")
    notes = models.TextField(default="")
    created_at = models.TextField(default="")

    class Meta:
        managed = False
        db_table = "visits"

    def __str__(self) -> str:
        return f"Visit {self.pk} · {self.scheduled_at}"


class Message(models.Model):
    id = models.AutoField(primary_key=True)
    lead = models.ForeignKey(Lead, on_delete=models.DO_NOTHING, db_column="lead_id", related_name="messages")
    agency = models.ForeignKey(Agency, on_delete=models.DO_NOTHING, db_column="agency_id", related_name="messages")
    role = models.CharField(max_length=20)
    content = models.TextField()
    created_at = models.TextField(default="")
    meta = models.TextField(default="{}")

    class Meta:
        managed = False
        db_table = "messages"


class AuthToken(models.Model):
    id = models.AutoField(primary_key=True)
    account_type = models.CharField(max_length=50)
    account_id = models.IntegerField()
    purpose = models.CharField(max_length=50)
    token_hash = models.CharField(max_length=255, unique=True)
    expires_at = models.IntegerField()
    used_at = models.TextField(null=True, blank=True)
    created_at = models.TextField(default="")

    class Meta:
        managed = False
        db_table = "auth_tokens"


class AutomationLog(models.Model):
    id = models.AutoField(primary_key=True)
    agency = models.ForeignKey(Agency, on_delete=models.DO_NOTHING, db_column="agency_id", related_name="automation_logs")
    lead = models.ForeignKey(
        Lead, null=True, blank=True, on_delete=models.DO_NOTHING, db_column="lead_id", related_name="automation_logs"
    )
    visit = models.ForeignKey(
        Visit, null=True, blank=True, on_delete=models.DO_NOTHING, db_column="visit_id", related_name="automation_logs"
    )
    type = models.CharField(max_length=80)
    detail = models.TextField(default="")
    created_at = models.TextField(default="")

    class Meta:
        managed = False
        db_table = "automation_log"


class AutomationMessage(models.Model):
    id = models.AutoField(primary_key=True)
    agency = models.ForeignKey(
        Agency, on_delete=models.DO_NOTHING, db_column="agency_id", related_name="automation_messages"
    )
    lead = models.ForeignKey(
        Lead, null=True, blank=True, on_delete=models.DO_NOTHING, db_column="lead_id", related_name="automation_messages"
    )
    visit = models.ForeignKey(
        Visit, null=True, blank=True, on_delete=models.DO_NOTHING, db_column="visit_id", related_name="automation_messages"
    )
    agent = models.ForeignKey(
        Agent, null=True, blank=True, on_delete=models.DO_NOTHING, db_column="agent_id", related_name="automation_messages"
    )
    type = models.CharField(max_length=80)
    channel = models.CharField(max_length=40, default="Email")
    recipient = models.TextField(default="")
    subject = models.TextField(default="")
    body = models.TextField(default="")
    status = models.CharField(max_length=40, default="Queued")
    scheduled_for = models.TextField(null=True, blank=True)
    created_at = models.TextField(default="")
    sent_at = models.TextField(null=True, blank=True)

    class Meta:
        managed = False
        db_table = "automation_messages"


class CallLog(models.Model):
    id = models.AutoField(primary_key=True)
    agency = models.ForeignKey(Agency, on_delete=models.DO_NOTHING, db_column="agency_id", related_name="call_logs")
    lead = models.ForeignKey(
        Lead, null=True, blank=True, on_delete=models.DO_NOTHING, db_column="lead_id", related_name="call_logs"
    )
    caller_name = models.CharField(max_length=255, default="")
    phone = models.CharField(max_length=64, default="")
    status = models.CharField(max_length=40, default="Missed")
    note = models.TextField(default="")
    source = models.CharField(max_length=40, default="Manual")
    called_at = models.TextField(default="")
    created_at = models.TextField(default="")

    class Meta:
        managed = False
        db_table = "call_logs"


class Followup(models.Model):
    id = models.AutoField(primary_key=True)
    agency = models.ForeignKey(Agency, on_delete=models.DO_NOTHING, db_column="agency_id", related_name="followups")
    lead = models.ForeignKey(Lead, on_delete=models.DO_NOTHING, db_column="lead_id", related_name="followups")
    title = models.CharField(max_length=255)
    channel = models.CharField(max_length=40, default="Email")
    due_at = models.TextField(default="")
    status = models.CharField(max_length=40, default="Pending")
    created_at = models.TextField(default="")

    class Meta:
        managed = False
        db_table = "followups"


class PlatformAdmin(models.Model):
    id = models.AutoField(primary_key=True)
    name = models.CharField(max_length=255)
    email = models.CharField(max_length=255, unique=True)
    password_hash = models.TextField()
    created_at = models.TextField(default="")

    class Meta:
        managed = False
        db_table = "platform_admins"


class PlatformSetting(models.Model):
    key = models.TextField(primary_key=True)
    value = models.TextField(default="")

    class Meta:
        managed = False
        db_table = "platform_settings"

    def __str__(self) -> str:
        return self.key


class PropertyDocument(models.Model):
    id = models.AutoField(primary_key=True)
    agency = models.ForeignKey(Agency, on_delete=models.DO_NOTHING, db_column="agency_id", related_name="documents")
    property = models.ForeignKey(
        Property, null=True, blank=True, on_delete=models.DO_NOTHING, db_column="property_id", related_name="documents"
    )
    title = models.CharField(max_length=255)
    category = models.CharField(max_length=80, default="Other")
    notes = models.TextField(default="")
    file_url = models.TextField(default="")
    file_name = models.CharField(max_length=255, default="")
    status = models.CharField(max_length=40, default="Pending review")
    verification_note = models.TextField(default="")
    verified_by = models.CharField(max_length=255, default="")
    verified_at = models.TextField(default="")
    created_at = models.TextField(default="")

    class Meta:
        managed = False
        db_table = "property_documents"


class PropertyPriceHistory(models.Model):
    id = models.AutoField(primary_key=True)
    agency = models.ForeignKey(Agency, on_delete=models.DO_NOTHING, db_column="agency_id", related_name="price_history")
    property = models.ForeignKey(
        Property, on_delete=models.DO_NOTHING, db_column="property_id", related_name="price_history"
    )
    price = models.IntegerField(default=0)
    recorded_at = models.TextField(default="")

    class Meta:
        managed = False
        db_table = "property_price_history"
        verbose_name_plural = "property price history"


class Service(models.Model):
    id = models.AutoField(primary_key=True)
    agency = models.ForeignKey(Agency, on_delete=models.DO_NOTHING, db_column="agency_id", related_name="services")
    title = models.CharField(max_length=255)
    description = models.TextField(default="")
    category = models.CharField(max_length=80, default="Service")
    pricing_type = models.CharField(max_length=80, default="Starting from")
    price_from = models.FloatField(default=0)
    price_to = models.FloatField(null=True, blank=True)
    currency = models.CharField(max_length=10, default="USD")
    features = models.TextField(default="")
    file_url = models.TextField(default="")
    file_name = models.CharField(max_length=255, default="")
    created_at = models.TextField(default="")

    class Meta:
        managed = False
        db_table = "services"

    def __str__(self) -> str:
        return self.title


class VisitNotification(models.Model):
    id = models.AutoField(primary_key=True)
    agency = models.ForeignKey(
        Agency, on_delete=models.DO_NOTHING, db_column="agency_id", related_name="visit_notifications"
    )
    visit = models.ForeignKey(
        Visit, on_delete=models.DO_NOTHING, db_column="visit_id", related_name="notifications"
    )
    channel = models.CharField(max_length=40, default="Email")
    recipient = models.TextField(default="")
    subject = models.TextField(default="")
    body = models.TextField(default="")
    status = models.CharField(max_length=40, default="Queued")
    created_at = models.TextField(default="")

    class Meta:
        managed = False
        db_table = "visit_notifications"
