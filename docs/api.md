# API contract

Base path: `/api`. JSON is used for requests and responses. Except for health and login, endpoints require `Authorization: Bearer <JWT>`. Times are ISO 8601 UTC values. Unknown fields are ignored by Zod object schemas; invalid values return HTTP 422.

## Common errors

```json
{"error":{"code":"VALIDATION_ERROR","message":"Request validation failed","details":[{"path":["email"],"message":"Invalid email address"}]}}
```

Errors use `{ error: { code, message, details? } }`. Common statuses: 401 unauthenticated/invalid session, 403 role denied, 404 missing resource, 409 duplicate/capacity/state conflict, 422 invalid input, 429 login rate limited, and 500 unexpected failure (generic message; internal error details are not returned).

## Routes

| Method and path | Access | Request | Success |
| --- | --- | --- | --- |
| `GET /health` | Public | — | `{status:"ok"}` |
| `POST /auth/login` | Public | `{email,password}` | `{token,expiresIn,user}`; token is HS256 JWT |
| `GET /me` | Any authenticated role | — | Current account and optional linked synthetic profile |
| `GET /youth?page=1&pageSize=20&search=` | Admin, staff | Query; page size 1–100 | `{data: Youth[], pagination: {page,pageSize,total,totalPages}}` |
| `GET /events?status=upcoming\|past\|all` | Any authenticated role | Optional status, defaults to `upcoming` | Events separated by start time with registration counts |
| `GET /me/registrations` | Linked youth | — | Own registrations only; ticket hashes and token values are never returned |
| `POST /events` | Admin, staff | `{title,description,startsAt,capacity}` | 201 event |
| `POST /events/:eventId/registrations` | Linked youth | — | 201 `{data:{id,eventId,ticketToken,qrDataUrl}}` |
| `POST /events/:eventId/attendance` | Admin, staff | `{ticketToken}` | 200 `{data:{checkedIn:true}}`; repeat scan is 409 |
| `POST /events/:eventId/registrations/:registrationId/ticket/reissue` | Owning linked youth | — | New one-time ticket and QR; previous ticket is immediately invalidated; attended registrations cannot be reissued |
| `GET /assistance/programs` | Any authenticated role | — | Open programs |
| `POST /assistance/programs/:programId/applications` | Linked youth | `{statement}` | 201 application in `PENDING` or `WAITLISTED` state |
| `GET /assistance/applications` | Admin/staff: all; youth: own | — | Applications with program and limited youth fields |
| `PATCH /assistance/applications/:applicationId/review` | Admin, staff | `{decision:"APPROVED"|"REJECTED",reviewerNote?}` | Updated application; rejection releases a slot and promotes the oldest waitlisted application |
| `GET /dashboard` | Admin, staff | — | Synthetic registry, event, participation, assistance, and recent event aggregates |

## Invariants

- A unique `(eventId, youthId)` key prevents duplicate registrations. Event row locks serialize capacity checks. The registration count cannot exceed event capacity.
- Ticket values are 256-bit random bearer tokens returned once to the registering youth. The database stores only their SHA-256 digest. The conditional update `checkedInAt IS NULL` allows one attendance scan; repeated scans return 409.
- Registration history returns no ticket material. Reissue verifies that the registration belongs to the signed-in youth, atomically replaces its stored token digest only while unchecked, and refuses tickets already used at attendance.
- A unique `(programId, youthId)` key prevents duplicate assistance submissions. An assistance-program row lock serializes seat allocation and waitlist decisions. Rejecting a pending application releases its reserved slot and promotes the earliest waitlisted submission in the same transaction.
- `ADMIN` and `STAFF` can manage/review. Only linked `YOUTH` accounts can create registrations and applications. Registry and dashboard data are server-protected.
