-- Non-destructive migration: update Full Day Access start time from 06:00 to 08:00
UPDATE "StudyTimeSlot"
SET "startTime" = '08:00',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "id" = 'slot-full'
  AND "startTime" = '06:00';
