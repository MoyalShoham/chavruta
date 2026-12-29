#!/bin/sh
# Dumps the database into /backups once a day, and on every start. None is
# kept for 14 days, which is how long the privacy policy gives to what was deleted: a dump goes once it is
# older than 12 days and 22 hours, so that the round a day later is not the one to find it too old.
# While dumps fail, the last good ones stay.
set -u
umask 077
PGPASSWORD=$(cat /secrets/db_password)
export PGPASSWORD
while true; do
  file=/backups/chavruta-$(date +%F).sql.gz
  # Not a pipe, which would hide a failed pg_dump behind gzip's success.
  if pg_dump --clean --if-exists -h db -U chavruta chavruta > /tmp/dump.sql &&
    gzip -c /tmp/dump.sql > "$file.part" && mv "$file.part" "$file"; then
    echo "backed up to $file"
    find /backups -name 'chavruta-*.sql.gz' -mmin +18600 -delete
  else
    echo "BACKUP FAILED" >&2
  fi
  rm -f /tmp/dump.sql
  sleep 86400
done
