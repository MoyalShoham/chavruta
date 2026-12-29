#!/bin/sh
# Dumps the database into /backups once a day, and on every start. None is
# kept for 14 days, which is how long the privacy policy gives to what was deleted: a dump goes once it is
# older than 12 days and 22 hours, so that the round a day later is not the one to find it too old.
# While dumps fail, the last good ones stay.
# With CHAVRUTA_BACKUP_COPY, each is copied to /copy too, and deleted there at the same age. A disk that
# is not mounted leaves its empty folder, which is on the first disk: that is no second copy, so it says so.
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
    if [ -n "${CHAVRUTA_BACKUP_COPY:-}" ]; then
      copy=/copy/${file##*/}
      if [ "$(stat -c %d /copy)" != "$(stat -c %d /backups)" ] &&
        cp "$file" "$copy.part" && mv "$copy.part" "$copy"; then
        echo "copied to the second disk"
      else
        echo "NO SECOND COPY: is the other disk mounted?" >&2
      fi
    fi
    find /backups /copy -name 'chavruta-*.sql.gz' -mmin +18600 -delete
  else
    echo "BACKUP FAILED" >&2
  fi
  rm -f /tmp/dump.sql
  sleep 86400
done
