-- Enforce single active reservation per (seatId, timeSlotId) at the D1/SQLite
-- database level so simultaneous seat bookings cannot double-book a seat.
CREATE UNIQUE INDEX IF NOT EXISTS "SeatReservation_active_seat_slot_unique"
ON "SeatReservation"("seatId", "timeSlotId")
WHERE "status" = 'ACTIVE';
