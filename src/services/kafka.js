import { Kafka, logLevel } from 'kafkajs';
import { config } from '../config/env.js';

export const kafka = new Kafka({
  clientId: config.kafka.clientId,
  brokers: config.kafka.brokers,
  logLevel: logLevel.WARN,
});

export const locationProducer = kafka.producer();

export async function connectKafkaProducer() {
  await locationProducer.connect();
}

export async function ensureLocationTopic() {
  const admin = kafka.admin();
  await admin.connect();
  try {
    const topics = await admin.listTopics();
    if (!topics.includes(config.kafka.topic)) {
      await admin.createTopics({
        topics: [
          {
            topic: config.kafka.topic,
            numPartitions: 3,
            replicationFactor: 1,
          },
        ],
      });
    }
  } finally {
    await admin.disconnect();
  }
}

export async function publishLocationEvent(event) {
  await locationProducer.send({
    topic: config.kafka.topic,
    messages: [
      {
        key: String(event.userId),
        value: JSON.stringify(event),
        headers: {
          eventType: 'location.updated',
        },
      },
    ],
  });
}
