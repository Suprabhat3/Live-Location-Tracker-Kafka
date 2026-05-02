import dotenv from 'dotenv';

dotenv.config();

const numberFromEnv = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

export const config = {
  port: numberFromEnv('PORT', 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  appBaseUrl: process.env.APP_BASE_URL || 'http://localhost:4000',
  sessionSecret: process.env.SESSION_SECRET || 'dev-secret-change-me',
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    callbackUrl:
      process.env.GOOGLE_CALLBACK_URL ||
      `${process.env.APP_BASE_URL || 'http://localhost:4000'}/auth/google/callback`,
  },
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgres://location_user:location_password@localhost:5433/location_tracker',
  kafka: {
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(',').map((broker) => broker.trim()),
    clientId: process.env.KAFKA_CLIENT_ID || 'live-location-tracker',
    topic: process.env.KAFKA_LOCATION_TOPIC || 'location-updates',
  },
  location: {
    sendIntervalMs: numberFromEnv('LOCATION_SEND_INTERVAL_MS', 3000),
    staleUserSeconds: numberFromEnv('STALE_USER_SECONDS', 30),
    historySampleRate: numberFromEnv('LOCATION_HISTORY_SAMPLE_RATE', 1),
  },
};
