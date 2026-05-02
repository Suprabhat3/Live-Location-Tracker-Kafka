import { config } from '../config/env.js';
import { prisma } from '../config/prisma.js';

export async function persistLocationEvent(event) {
  const createdAt = new Date(event.createdAt);

  await prisma.latestLocation.upsert({
    where: { userId: event.userId },
    update: {
      latitude: event.latitude,
      longitude: event.longitude,
      accuracy: event.accuracy,
      heading: event.heading,
      speed: event.speed,
      eventId: event.eventId,
      updatedAt: createdAt,
    },
    create: {
      userId: event.userId,
      latitude: event.latitude,
      longitude: event.longitude,
      accuracy: event.accuracy,
      heading: event.heading,
      speed: event.speed,
      eventId: event.eventId,
      updatedAt: createdAt,
    },
  });

  if (Math.random() > config.location.historySampleRate) return;

  await prisma.locationHistory
    .create({
      data: {
        eventId: event.eventId,
        userId: event.userId,
        latitude: event.latitude,
        longitude: event.longitude,
        accuracy: event.accuracy,
        heading: event.heading,
        speed: event.speed,
        createdAt,
      },
    })
    .catch((error) => {
      if (error.code !== 'P2002') throw error;
    });
}
