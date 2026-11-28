# Security notes (for README / pitch deck)

Implemented: PBKDF2-SHA256 PIN hashing, signed expiring JWTs, role-based route guards,
per-IP and global login throttling, audit log, security headers, CSV formula-injection guard.

Known limits (be upfront with judges):
- Demo mode is ON by default so judges can sign in: demo PINs and a visible OTP.
  Set SAHAYAK_DEMO_MODE=false for real use. The app then refuses to start without
  SAHAYAK_SECRET_KEY, SAHAYAK_ASHA_PIN and SAHAYAK_ADMIN_PIN.
- Patient OTP is not sent by SMS yet (needs an SMS provider such as MSG91 or Twilio).
- Data lives in memory / a JSON file. Production needs a database (PostgreSQL) and per-user accounts.
- Tokens are kept in localStorage; production should use httpOnly cookies and a Content-Security-Policy.
- Run a single server worker: rate limits and sessions are held in memory.
