import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config/env.js';
import { prisma } from './config/prisma.js';
import { sessionParser } from './config/session.js';
import { startDatabaseConsumer } from './consumers/databaseProcessor.js';
import { startSocketBroadcastConsumer } from './consumers/socketBroadcaster.js';
import { apiRouter } from './routes/api.js';
import { authRouter } from './routes/auth.js';
import { ensureLocationTopic, kafka, connectKafkaProducer } from './services/kafka.js';
import { attachLocationSocket } from './sockets/locationSocket.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(sessionParser);

app.use('/api', apiRouter);
app.use('/auth', authRouter);
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((error, req, res, next) => {
  const status = error.status || 500;
  console.error(error);
  res.status(status).json({ error: error.message || 'Internal server error' });
});

async function start() {
  await prisma.$connect();
  await ensureLocationTopic();
  await connectKafkaProducer();

  const io = attachLocationSocket(server);
  await startSocketBroadcastConsumer({ kafka, topic: config.kafka.topic, io });
  await startDatabaseConsumer({ kafka, topic: config.kafka.topic });

  server.listen(config.port, () => {
    console.log(`Live Location Tracker running at ${config.appBaseUrl}`);
  });
}

start().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
