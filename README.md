# Live Location Tracker

## Project Overview

Live Location Tracker is a real-time map application where authenticated users can share their browser location and see other users moving live on a Leaflet map. The backend does not write every socket event directly to the database. Instead, location updates are published to Kafka first, then separate Kafka consumers handle live broadcasting and database persistence.

This structure mirrors high-throughput tracking systems where socket traffic, live fan-out, and storage work are separated so each part can scale independently.

## Tech Stack

- Node.js
- Express
- Socket.IO
- Kafka with KafkaJS
- PostgreSQL
- Prisma ORM
- Google OAuth / OIDC authentication
- Leaflet map frontend
- Plain HTML, CSS, and JavaScript
- Docker Compose for local PostgreSQL and Kafka

## Features Implemented

- Google OAuth login
- Server-side sessions stored in PostgreSQL through Prisma
- Authenticated Socket.IO connections
- Location sharing only for logged-in users
- Browser geolocation permission flow
- Location updates sent from browser to Socket.IO
- Socket server publishes location events to Kafka
- Kafka topic: `location-updates`
- Kafka consumer group for live Socket.IO broadcasts
- Kafka consumer group for database persistence
- Latest location table for active map state
- Location history table for event history
- Duplicate event protection with unique event IDs
- Stale marker cleanup on the frontend
- Leaflet markers that update as users move
- Presence updates for connected users

## Setup Steps

Enter the project folder:

```powershell
cd second
```

Install dependencies:

```powershell
pnpm install
```

Start PostgreSQL and Kafka:

```powershell
docker compose up -d
```

Create `.env` from `.env.example`:

```powershell
copy .env.example .env
```

Generate Prisma Client:

```powershell
pnpm exec prisma generate
```

Sync the database schema:

```powershell
pnpm exec prisma db push
```

Start the app:

```powershell
pnpm dev
```

Open:

```text
http://localhost:4000
```

## Environment Variables

```env
PORT=4000
NODE_ENV=development
APP_BASE_URL=http://localhost:4000
SESSION_SECRET=replace-with-a-long-random-string

GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_CALLBACK_URL=http://localhost:4000/auth/google/callback

DATABASE_URL=postgres://location_user:location_password@localhost:5433/location_tracker
KAFKA_BROKERS=localhost:9092
KAFKA_CLIENT_ID=live-location-tracker
KAFKA_LOCATION_TOPIC=location-updates

LOCATION_SEND_INTERVAL_MS=3000
STALE_USER_SECONDS=30
LOCATION_HISTORY_SAMPLE_RATE=1
```

Variable notes:

- `APP_BASE_URL`: Base URL for the running Express app.
- `SESSION_SECRET`: Secret used to sign Express session cookies.
- `GOOGLE_CLIENT_ID`: Google OAuth client ID.
- `GOOGLE_CLIENT_SECRET`: Google OAuth client secret.
- `GOOGLE_CALLBACK_URL`: Google OAuth redirect URL.
- `DATABASE_URL`: PostgreSQL connection string used by Prisma.
- `KAFKA_BROKERS`: Comma-separated Kafka broker list.
- `KAFKA_LOCATION_TOPIC`: Kafka topic used for location events.
- `LOCATION_SEND_INTERVAL_MS`: How often the browser sends the latest location while sharing.
- `STALE_USER_SECONDS`: How long a marker can remain without updates before it is removed from the map.
- `LOCATION_HISTORY_SAMPLE_RATE`: Fraction of Kafka events stored in history. Use `1` to store all events.

## OIDC Auth Setup

In Google Cloud Console, configure an OAuth client for the local app.

Authorized JavaScript origin:

```text
http://localhost:4000
```

Authorized redirect URI:

```text
http://localhost:4000/auth/google/callback
```

The app requests these scopes:

```text
openid email profile
```

Auth flow:

1. User clicks `Login with Google`.
2. Server creates a random OAuth `state` value and stores it in the session.
3. Server redirects the user to Google.
4. Google redirects back to `/auth/google/callback`.
5. Server validates the returned state.
6. Server exchanges the code for tokens.
7. Server fetches the Google OIDC user profile.
8. Server upserts the user in PostgreSQL through Prisma.
9. Server stores the logged-in user in the session.
10. Socket.IO reads the session during connection and identifies the user.

Only logged-in users can emit location updates.

## Socket Event Flow

Socket.IO endpoint:

```text
/socket.io
```

Connection flow:

1. Browser connects with Socket.IO.
2. The server reuses Express session middleware during the Socket.IO handshake.
3. The server sends `socket:ready` with the logged-in user and sharing permission.
4. Browser asks for geolocation permission when the user clicks `Start Sharing`.
5. Browser sends `location:update` events at the configured interval.

Client event:

```json
{
  "eventId": "client-generated-id",
  "latitude": 28.6139,
  "longitude": 77.209,
  "accuracy": 20,
  "heading": null,
  "speed": null
}
```

Server behavior:

1. Reject the event if the socket is anonymous.
2. Validate latitude and longitude ranges.
3. Attach authenticated user identity to the event.
4. Publish the event to Kafka.
5. A Kafka consumer broadcasts the processed event back to connected clients.

Broadcast event:

```json
{
  "eventId": "event-id",
  "userId": 1,
  "user": {
    "id": 1,
    "name": "Example User",
    "email": "user@example.com"
  },
  "latitude": 28.6139,
  "longitude": 77.209,
  "updatedAt": "2026-05-02T00:00:00.000Z"
}
```

## Kafka Event Flow

Kafka is part of the actual location pipeline.

Topic:

```text
location-updates
```

Producer:

- The Socket.IO server receives valid `location:update` events.
- It publishes each event to Kafka with the user ID as the message key.
- Using user ID as the key keeps events for the same user ordered within a partition.

Consumer group 1:

```text
location-socket-broadcaster
```

Purpose:

- Consumes location events from Kafka.
- Broadcasts live updates to connected Socket.IO clients.

Consumer group 2:

```text
location-database-processor
```

Purpose:

- Consumes the same location events independently.
- Updates the user's latest location.
- Stores location history events.
- Ignores duplicate history writes using unique event IDs.

Why Kafka is useful here:

- Socket ingestion stays fast.
- Database writes are separated from live socket traffic.
- Multiple consumers can process the same stream for different jobs.
- More processors can be added later without changing the socket server.

## Demo Video Link
[![Demo video](https://img.youtube.com/vi/jo0gvvnwNyE/0.jpg)](https://www.youtube.com/watch?v=jo0gvvnwNyE&feature=youtu.be)
The demo should show:

- Login with Google
- Browser location permission
- Starting location sharing
- Two browser windows or users seeing live marker updates
- Kafka producer and consumers running as part of the flow

## Assumptions And Limitations

- The app is designed for local development on `localhost:4000`.
- Browser geolocation works best on `localhost` or HTTPS origins.
- The frontend sends the latest known position every few seconds instead of every GPS callback.
- Location history is stored for explanation/demo purposes and can be sampled with `LOCATION_HISTORY_SAMPLE_RATE`.
- The database consumer is intentionally separate from the socket producer to avoid direct database writes on every socket event.
- This version does not implement fine-grained location privacy controls beyond requiring login to share location.
