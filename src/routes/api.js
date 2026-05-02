import express from 'express';
import { config } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { currentUser } from './me.js';

export const apiRouter = express.Router();

apiRouter.get('/me', currentUser);

apiRouter.get('/config', (req, res) => {
  res.json({
    sendIntervalMs: config.location.sendIntervalMs,
    staleUserSeconds: config.location.staleUserSeconds,
    authRequiredToShare: true,
    kafkaTopic: config.kafka.topic,
  });
});

apiRouter.get('/locations/latest', async (req, res, next) => {
  try {
    const cutoff = new Date(Date.now() - config.location.staleUserSeconds * 1000);
    const locations = await prisma.latestLocation.findMany({
      where: { updatedAt: { gte: cutoff } },
      include: { user: true },
      orderBy: { updatedAt: 'desc' },
    });

    res.json({
      locations: locations.map((location) => ({
        userId: location.userId,
        name: location.user.name,
        email: location.user.email,
        picture: location.user.picture,
        latitude: location.latitude,
        longitude: location.longitude,
        accuracy: location.accuracy,
        heading: location.heading,
        speed: location.speed,
        updatedAt: location.updatedAt,
      })),
    });
  } catch (error) {
    next(error);
  }
});
