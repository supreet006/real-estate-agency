"""Settings for the shared-database Django project.

Django opens the same SQLite file as the Next.js app (data/dari.db).
Django does not own the tables: the models in crm/models.py are unmanaged,
so Django reads and writes the rows the Next.js app created.
"""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
# Optional override, for tests or for a server path.
SHARED_DB = Path(os.environ.get("SHARED_DB_PATH") or BASE_DIR.parent / "data" / "dari.db")

SECRET_KEY = "django-insecure-shared-local-only"
DEBUG = True
ALLOWED_HOSTS = ["*"]

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "crm",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
]

ROOT_URLCONF = "dari_shared.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]

WSGI_APPLICATION = "dari_shared.wsgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": str(SHARED_DB),
        "OPTIONS": {
            # Wait for a lock instead of failing while the Next.js app writes.
            "timeout": 20,
            # The Next.js app opens the file read/write, so keep the same mode.
            "init_command": "PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 10000;",
        },
    }
}

# The tables keep dates as text written by the Next.js app, so Django must not
# convert time zones. Date columns are plain text fields in crm/models.py.
USE_TZ = False

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Kolkata"
STATIC_URL = "static/"
DEFAULT_AUTO_FIELD = "django.db.models.AutoField"
