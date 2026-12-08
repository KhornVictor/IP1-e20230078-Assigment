# Week 9 — PostgreSQL & Prisma Answers

1. **Why does `Booking` have an `eventId` column but `Event` has no `bookingIds` column? Where is the “many” side of a 1-N relation stored?**

   Relational tables store one atomic value per cell, so `Event` does not hold a growing list of booking IDs. Instead, the “many” side (`Booking`) stores a foreign key (`eventId`) pointing back to `Event.id`, which lets PostgreSQL enforce referential integrity (including `ON DELETE CASCADE`) and index `eventId`. In `prisma/schema.prisma`, `Event.bookings` is only a Prisma relation field—not a real column in the `Event` table.

2. **`booked` repeats information we could compute with `COUNT` and `SUM` over bookings. Why keep it, and what must the code do so it never becomes wrong?**

   Keeping `booked` on `Event` makes reads fast and lets a single conditional `UPDATE` check remaining capacity without scanning all `Booking` rows. Because it is cached data, every write that adds or removes seats must update `booked` and the `Booking` row inside the same `$transaction` (for example, `increment` on create and `decrement` on delete). Clients must also be blocked from setting `booked` directly, so it can only change through those transactional paths.

3. **What is the difference between `prisma migrate dev` and `prisma generate`? Which one changes the database?**

   `prisma migrate dev` compares `prisma/schema.prisma` with migration history, writes a new `migration.sql` file, and applies it to PostgreSQL. `prisma generate` reads the schema and rebuilds the typed Prisma Client code in `src/generated/prisma` for TypeScript. Only `prisma migrate dev` changes the database; `prisma generate` only updates local code.

4. **A page lists 20 events with their bookings. One version runs 1 query, another runs 21. Name the problem and show how `include` fixes it.**

   That is the N+1 query problem: 1 query loads the 20 events, then a loop runs 1 extra query per event for its bookings ($1 + 20 = 21$). Passing `include: { bookings: true }` tells Prisma to fetch the related bookings upfront instead of per row:

   ```ts
   const events = await this.prisma.event.findMany({
     include: { bookings: true },
   });
   ```

5. **Two students book the last seat at the same moment. Explain step by step why the read-check-update version can sell two seats and why the conditional `updateMany` cannot.**

   With read-check-update, request A and request B both read `booked = capacity - 1`, both see 1 seat left in JavaScript, and both add 1—leaving `booked = capacity + 1` and two saved bookings. With conditional `updateMany` (`booked: { lte: event.capacity - dto.seats }`) inside `$transaction`, PostgreSQL evaluates the `WHERE` clause and updates the row under a row lock. A matches and increments `booked` (`count === 1`); B waits for that lock, re-checks against the new `booked` value, fails the condition (`count === 0`), and throws `ConflictException`.
