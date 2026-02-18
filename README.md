# Retell AI Receptionist -> Sked -> Verticle Integration

Production-ready integration service for **Innovative Chiropractic Health Center** (`https://icdenver.us`) to support an AI receptionist workflow:

1. Caller talks with **Retell AI**
2. Retell calls this integration service
3. Service checks/books in **Sked**
4. Service syncs patient + appointment + call notes to **Verticle**

---

## Clinic profile baked into this implementation

- **Clinic:** Innovative Chiropractic Health Center
- **Phone:** (720) 439-7890
- **Address:** 5800 E Evans Ave, Denver, CO 80222
- **Booking mode:** by appointment
- **Services represented:** chiropractic care, spinal decompression, car accident chiropractic, pregnancy/pediatric, SoftWave therapy, weight loss, IM injections
- **Website notes included for receptionist context:**
  - New Patient Special (value $340 for $60)
  - Non-participating provider of Medicare (as shown on website)

---

## What this service provides

- Secure Retell webhook handlers:
  - `POST /webhooks/retell/functions`
  - `POST /webhooks/retell/events`
- Signature verification for Retell webhook payloads
- Idempotency protection for duplicate webhook retries
- Action orchestration:
  - `check_availability`
  - `book_appointment`
  - `reschedule_appointment`
  - `cancel_appointment`
  - `capture_message`
- Outbound API retries/timeouts for Sked + Verticle
- Partial-success handling:
  - If Sked booking succeeds but Verticle sync fails, caller still gets confirmation while staff follow-up is flagged

---

## Project structure

```txt
src/
  app.js
  index.js
  config.js
  clinicProfile.js
  schemas.js
  clients/
    skedClient.js
    verticleClient.js
  routes/
    healthRoutes.js
    retellRoutes.js
  services/
    mappers.js
    receptionistIntegrationService.js
  utils/
    errors.js
    httpClient.js
    idempotencyStore.js
    logger.js
    signature.js
docs/
  retell-agent-prompt.md
  retell-function-schema.json
tests/
  signature.test.js
  retellRoutes.test.js
  receptionistService.test.js
```

---

## Quick start

### 1) Install

```bash
npm install
```

### 2) Configure env

```bash
cp .env.example .env
```

Fill in:
- `RETELL_WEBHOOK_SECRET`
- `SKED_*` values
- `VERTICLE_*` values

### 3) Run

```bash
npm run start
```

Health check:

```bash
curl http://localhost:3000/health
```

---

## Retell setup

### A) Point Retell webhooks to this service

- Function webhook URL:
  - `https://<your-host>/webhooks/retell/functions`
- Event webhook URL:
  - `https://<your-host>/webhooks/retell/events`

### B) Import function definitions

Use the JSON in:

- `docs/retell-function-schema.json`

### C) Agent prompt

Use:

- `docs/retell-agent-prompt.md`

---

## Payload contracts

### `POST /webhooks/retell/functions`

Expected payload:

```json
{
  "name": "book_appointment",
  "args": {
    "patient": {
      "firstName": "Jamie",
      "lastName": "Nguyen",
      "phone": "720-555-0199"
    },
    "appointment": {
      "startTime": "2026-03-01T16:30:00.000Z",
      "durationMinutes": 30
    }
  },
  "call": {
    "call_id": "retell-call-id"
  }
}
```

Response includes a Retell-speakable `response`:

```json
{
  "ok": true,
  "response": "You're booked for ...",
  "action": "book_appointment",
  "data": {}
}
```

### `POST /webhooks/retell/events`

Supports call-level event payloads. If a booking request is found in known fields, it is processed through the same booking orchestration. Otherwise, call summaries can be logged into Verticle.

---

## Mapping notes for Sked and Verticle

Because deployments vary by API tenant/version, endpoint paths are environment-driven:

- Sked:
  - availability path
  - appointments path
  - reschedule path template
  - cancel path template
- Verticle:
  - patient upsert path
  - appointments path
  - cancel path template
  - call log path

All paths are configurable in `.env`.

---

## Security

- HMAC signature verification for Retell payloads (`x-retell-signature`)
- Configurable enforcement via `RETELL_VERIFY_SIGNATURES`
- Input validation with Zod
- Structured error responses with safe defaults

---

## Tests

```bash
npm test
```

Coverage includes:
- Signature verification utility
- Retell function route behavior + idempotency
- Booking orchestration success and partial-sync scenarios

---

## Deployment notes

- Deploy behind HTTPS (required for production webhooks)
- Set `RETELL_VERIFY_SIGNATURES=true` in production
- Capture logs in your central log platform for auditability
- Add monitoring on:
  - webhook 5xx rate
  - Sked API failures
  - Verticle sync warnings
