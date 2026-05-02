import crypto from 'node:crypto';

const LATITUDE_MIN = -90;
const LATITUDE_MAX = 90;
const LONGITUDE_MIN = -180;
const LONGITUDE_MAX = 180;

function finiteNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function buildLocationEvent({ payload, user, socketId }) {
  const latitude = finiteNumber(payload.latitude);
  const longitude = finiteNumber(payload.longitude);

  if (latitude === null || latitude < LATITUDE_MIN || latitude > LATITUDE_MAX) {
    const error = new Error('Invalid latitude.');
    error.status = 400;
    throw error;
  }

  if (longitude === null || longitude < LONGITUDE_MIN || longitude > LONGITUDE_MAX) {
    const error = new Error('Invalid longitude.');
    error.status = 400;
    throw error;
  }

  const accuracy = finiteNumber(payload.accuracy);
  const heading = finiteNumber(payload.heading);
  const speed = finiteNumber(payload.speed);
  const clientEventId = typeof payload.eventId === 'string' ? payload.eventId.slice(0, 80) : null;

  return {
    eventId: clientEventId || crypto.randomUUID(),
    userId: user.id,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      picture: user.picture,
    },
    socketId,
    latitude,
    longitude,
    accuracy,
    heading,
    speed,
    createdAt: new Date().toISOString(),
  };
}
