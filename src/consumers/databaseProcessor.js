import { persistLocationEvent } from '../services/locationStore.js';

function parseEvent(message) {
  if (!message.value) return null;
  try {
    return JSON.parse(message.value.toString());
  } catch {
    return null;
  }
}

export async function startDatabaseConsumer({ kafka, topic }) {
  const consumer = kafka.consumer({ groupId: 'location-database-processor' });
  await consumer.connect();
  await consumer.subscribe({ topic, fromBeginning: false });

  await consumer.run({
    eachMessage: async ({ message }) => {
      const event = parseEvent(message);
      if (!event) return;
      await persistLocationEvent(event);
    },
  });

  return consumer;
}
