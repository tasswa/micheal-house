# Micheal House | Camp management

Private Node.js and SQLite edition. No operational data or login credentials are committed.

## Deploy

1. Clone the repository. Use a private Node.js 24 project or build the supplied Dockerfile. Run one instance. Do not upload these files to a public website directory or public repository. Static-only hosting cannot run this server.
2. Attach a writable persistent volume. Set DATA_DIR to its absolute path (Docker defaults to /data, writable by the node user). Keep it outside the served source. Use a new empty directory for first launch.
3. Set PUBLIC_URL to the exact external HTTPS origin without any path, for example https://camp.example.com. Set ADMIN_EMAIL to your own email and keep it stable. Set ADMIN_PASSWORD in the host's secret manager to a unique random password of at least 16 characters. Set PORT if required by the host. Use HTTPS only. Forward Authorization and Origin headers unchanged. Configure sign-in rate limiting at the host. Keep the origin server private behind TLS.
4. No dependencies or build command are needed for native Node. Run npm start from the extracted root. Health check is /health. Log in at / using your ADMIN_EMAIL address and the new ADMIN_PASSWORD. The portable build uses browser Basic authentication instead of ChatGPT sign-in. Use a private window and close all private windows to clear the browser login. For local testing omit PUBLIC_URL and visit http://localhost:3000.
5. Before first start, optionally mount a private Micheal-House.json snapshot outside the project and set IMPORT_JSON to its absolute path. The snapshot is used only on database creation. Without one, the first administrator visit initializes demo data. Staff start disabled. Verify persistence before switching traffic.

## Staff
All six staff profiles start disabled. To provision access, add each unique lowercase email and strong password to the optional STAFF_PASSWORDS_JSON secret as a JSON object keyed by email. Restart the server and enable the matching email and role under Access control. No invitations are sent. Never use the owner's email for a staff account. The portable server ignores client-supplied identity headers.

## Data and backups
Use Backups to download a JSON snapshot. Keep independent, private backups of the persistent volume. Do not commit secrets, snapshots or database files.
