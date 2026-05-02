function parseEvent(message) {
  if (!message.value) return null;
  try {
    return JSON.parse(message.value.toString());
  } catch {
    return null;
  }
}

export async function startSocketBroadcastConsumer({ kafka, topic, io }) {
  const consumer = kafka.consumer({ groupId: 'location-socket-broadcaster' });
  await consumer.connect();
  await consumer.subscribe({ topic, fromBeginning: false });

  await consumer.run({
    eachMessage: async ({ message }) => {
      const event = parseEvent(message);
      if (!event) return;

      io.emit('location:broadcast', {
        eventId: event.eventId,
        user: event.user,
        userId: event.userId,
        latitude: event.latitude,
        longitude: event.longitude,
        accuracy: event.accuracy,
        heading: event.heading,
        speed: event.speed,
        updatedAt: event.createdAt,
      });
    },
  });

  return consumer;
}
