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

These outcomes are summarized from the original private repository's dated engineering investigation. The database integration tests were not reproduced as part of this portfolio edition; no claim of current production test status is made.

## What this demonstrates

Understanding business invariants, reproducing defects with controlled inputs, distinguishing validation errors from server failures, and using automated regression tests to protect reliability. This is especially relevant when reviewing AI-assisted code: a generated implementation is not accepted until its behavior has been checked against requirements and failure scenarios.
