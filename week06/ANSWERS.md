# Week 6 Answers

1. **DELETE `/events/2` returns 204 and the second call returns 404. Is `DELETE` still idempotent? Explain with what idempotent means.**

   Yes, `DELETE` is still idempotent. Idempotent means that repeating the same request multiple times leaves the server in the same state (with the same side effects) as making it once, regardless of whether the HTTP status code changes. After the first `DELETE /events/2` removes event 2 (`204`), the second call finds no event to delete and leaves the data unchanged, even though `EventsService.remove` throws `NotFoundException` and returns `404`.

2. **The Vue app on port 5173 calls the API on port 3000. Which program blocks the response when CORS is not configured, and why can `curl` read it anyway?**

   The web browser running the Vue app blocks the JavaScript code from reading the response. Because port `5173` and port `3000` are different origins, the browser enforces the Same-Origin Policy and blocks cross-origin responses unless the server sends `Access-Control-Allow-Origin` permitting `http://localhost:5173` (configured via `app.enableCors` in `src/setup.ts`). `curl` can read the response anyway because CORS is enforced only by browsers, whereas `curl` is a command-line HTTP client that prints whatever the server returns.

3. **`EventsController` never writes `new EventsService()`. Who creates the service, when, and how many are created?**

   NestJS's Dependency Injection (DI) container creates `EventsService` automatically because the class is decorated with `@Injectable()` and listed in `EventsModule`'s `providers` array. It is instantiated when the application bootstraps (`NestFactory.create(AppModule)` or `Test.createTestingModule` in tests), before any request arrives, and injected into `EventsController`'s constructor. Only one singleton instance is created for the application, so `BookingsService` (whose module imports `EventsModule`) receives that exact same instance and both share the same in-memory `events` array.

4. **A client sends `{ "title": "Pitch Night", ..., "booked": 50 }`. Which line of code refuses it, and what would happen to `booked` without it?**

   Line 9 of `src/setup.ts` (`forbidNonWhitelisted: true`, paired with `whitelist: true` on line 8 inside `ValidationPipe`) refuses the request with `400 Bad Request` because `booked` is not declared on `CreateEventDto`. Without `forbidNonWhitelisted: true` (if `whitelist: true` stayed), NestJS would silently strip `booked` from the payload and return `201 Created` with `booked: 0` instead of alerting the client that the field is disallowed. Without `ValidationPipe` whitelisting altogether, `booked: 50` would pass through to the service—`EventsService.create` still hardcodes `booked: 0`, whereas `EventsService.update` (`Object.assign`) on `PATCH` would let a client overwrite `booked` to `50`.

5. **Why is the “not enough seats” rule in `BookingsService` and not in `BookingsController` or only in the Vue form?**

   Checking seat availability only in the Vue form is unsafe because clients can bypass the browser UI using `curl`, `requests.http`, or scripts (or submit concurrent requests against stale state), so the server must enforce the rule. Keeping the check in `BookingsService` rather than `BookingsController` separates business rules from HTTP transport—the controller only maps routes, parameters, and DTOs to service calls. Putting the rule in the service also keeps it reusable and lets unit tests (`src/bookings/bookings.service.spec.ts`) test the `ConflictException` directly without starting an HTTP server.
