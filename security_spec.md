# Security Specification — Masar Visitor Registration

## 1. Data Invariants
1. **No Public PII Exposure**: `trips/{tripId}` stores strictly public trip metadata (`title`, `destination`, `hotelName`, `date`, `busCapacity`, `roomCapacity`, `takenSeats`, `isOpen`, `ownerUid`, timestamps). All visitor PII (`primaryName`, `primaryNationalId`, `contactPhone`, `travelers`) lives exclusively inside `trips/{tripId}/registrations/{registrationId}`.
2. **Closed-Trip Rejection**: Visitors cannot read closed trips (`isOpen == false`) and cannot create registrations for a non-existent or closed trip.
3. **Write-Only Public Submissions**: Unauthenticated visitors may ONLY `create` a registration with `status == 'pending'` and `createdAt == request.time`. They can NEVER `get`, `list`, `update`, or `delete` any registration document.
4. **Owner Isolation**: Only a verified Google-authenticated user matching `trip.ownerUid` (or the verified bootstrap admin `alhashmqasm632@gmail.com`) can manage trips and read/update/delete registrations belonging to that trip.
5. **No Shadow Fields & Strict Bounds**: Every create enforces `hasAll` + `hasOnly`, type validation, `.size()` limits on every string and list, and valid integer ranges. Every update enforces `isValid*` plus `affectedKeys().hasOnly(...)` and immutable `ownerUid`, `tripId`, and `createdAt`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Identity Spoofing on Trip Create**: Authenticated user attempts to create `/trips/t1` with `ownerUid: "someoneElse"`. -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Trip Create**: Create `/trips/t1` with an extra field `isFeatured: true`. -> `PERMISSION_DENIED`.
3. **Public Trip Overwrite**: Unauthenticated visitor attempts `update` on `/trips/t1` to change `takenSeats` or `isOpen`. -> `PERMISSION_DENIED`.
4. **Unverified Email Spoof**: Signed-in user with `email: "alhashmqasm632@gmail.com"` and `email_verified: false` tries to list registrations. -> `PERMISSION_DENIED`.
5. **Public PII Read / Scrape**: Unauthenticated visitor tries `get` or `list` on `/trips/t1/registrations`. -> `PERMISSION_DENIED`.
6. **Cross-Owner Registration Read**: Authenticated user B tries to `list` registrations for Trip owned by user A. -> `PERMISSION_DENIED`.
7. **Status Shortcutting on Registration Create**: Visitor creates a registration with `status: "accepted"` instead of `"pending"`. -> `PERMISSION_DENIED`.
8. **Closed Trip Registration**: Visitor creates a registration under `/trips/closedTrip/registrations/r1` where `isOpen == false`. -> `PERMISSION_DENIED`.
9. **Orphan Registration**: Visitor creates a registration under `/trips/nonExistent/registrations/r1`. -> `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Visitor submits `createdAt: "2020-01-01"` instead of `serverTimestamp()`. -> `PERMISSION_DENIED`.
11. **Resource Poisoning (Oversized ID / String / Array)**: Document ID > 128 chars or containing invalid chars, `notes` > 300 chars, or `travelers` array size 21. -> `PERMISSION_DENIED`.
12. **Value Poisoning on Update**: Organizer tries to update `status` to `"hacked"` or mutate immutable `createdAt`/`tripId`. -> `PERMISSION_DENIED`.
