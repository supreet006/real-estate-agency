# Django side of the platform

This Django project uses the same database file as the Next.js site:
`data/dari.db` (SQLite). Both apps read and write the same tables.

How it works:

- `crm/models.py` maps every table the Next.js app creates. Each model has
  `managed = False`, so Django never creates, changes or drops these tables.
  The Next.js app stays the owner of the schema.
- Date columns are plain text, because the Next.js app writes them as text.
  Flag columns such as `featured` and `ai_enabled` hold 0 or 1.
- The Django admin screens are at http://127.0.0.1:8000/admin/.
- Django needs its own tables (`django_migrations`, `auth_*`, `django_session`).
  `migrate` adds those tables to the same file. It does not touch platform tables.

## First run

```bash
cd django
pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 8000
```

The admin login made on this machine:

- User: `admin`
- Password: `DjangoAdmin2026` (change it after the first login)

## Rules for sharing one SQLite file

1. Run both apps on the same machine. SQLite is a file, not a network server.
2. Keep only one writer busy at a time. Both sides now wait for a lock
   (`busy_timeout`) instead of failing.
3. Do not change a table in one app without updating `crm/models.py`.
4. Stop the Next.js dev server before you copy or back up the file, and copy
   `dari.db-wal` too if it exists.

## Optional settings

- `SHARED_DB_PATH` points Django at another database file, for example a copy
  for testing.

## Useful checks

```bash
cd django
python manage.py check
python manage.py shell -c "from crm.models import Agency, Property; print(Agency.objects.count(), Property.objects.count())"
```
