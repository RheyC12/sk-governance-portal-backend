# Engineering case study | Reliable registrations under concurrency

## Business context

The SK Portal supports community event registration and educational assistance. Multiple applicants can submit requests at nearly the same time, so capacity and uniqueness must be preserved at the database level, not just in the user interface.

## Technical approach

The original project's engineering investigation used an isolated PostgreSQL test database, synthetic accounts, and concurrent HTTP requests against the real application routers. The investigation assessed duplicate submissions, event capacity, assistance slots, waitlist ordering, transaction rollback, and invalid form handling.

The design relies on database constraints, atomic updates, transactional business logic, and meaningful HTTP error responses. Client-side submission disabling alone cannot guarantee correctness when requests originate from different devices.

## Historical documented outcomes

- Competing event registrations respected available capacity.
- Duplicate assistance submissions did not consume an extra slot.
- Application references remained unique across concurrent requests.
- Capacity and waitlist positions remained consistent.
- Validation failures returned HTTP 422 instead of an unexpected server error.

These outcomes are summarized from the original private repository's dated engineering investigation. This portfolio implementation adds a separate synthetic PostgreSQL integration test for capacity, uniqueness, waitlist promotion, QR replay prevention, and rollback. That suite runs in GitHub Actions with a disposable database; a local PostgreSQL integration run was unavailable during this implementation session. Neither result should be interpreted as current production test status.

## What this demonstrates

Understanding business invariants, reproducing defects with controlled inputs, distinguishing validation errors from server failures, and using automated regression tests to protect reliability. This is especially relevant when reviewing AI-assisted code: a generated implementation is not accepted until its behavior has been checked against requirements and failure scenarios.
