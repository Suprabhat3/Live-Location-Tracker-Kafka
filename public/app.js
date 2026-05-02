const state = {
  user: null,
  socket: null,
  map: null,
  markers: new Map(),
  sharing: false,
  watchId: null,
  sendIntervalMs: 3000,
  staleUserSeconds: 30,
  pendingPosition: null,
  sendTimer: null,
};

const els = {
  authName: document.querySelector('#authName'),
  authDetail: document.querySelector('#authDetail'),
  avatar: document.querySelector('#avatar'),
  loginLink: document.querySelector('#loginLink'),
  logoutButton: document.querySelector('#logoutButton'),
  shareButton: document.querySelector('#shareButton'),
  stopButton: document.querySelector('#stopButton'),
  socketStatus: document.querySelector('#socketStatus'),
  presenceCount: document.querySelector('#presenceCount'),
  permissionStatus: document.querySelector('#permissionStatus'),
  userList: document.querySelector('#userList'),
  toast: document.querySelector('#toast'),
};

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove('hidden');
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => els.toast.classList.add('hidden'), 3600);
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function initMap() {
  state.map = L.map('map', { zoomControl: true }).setView([20.5937, 78.9629], 5);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(state.map);
}

function renderAuth() {
  if (!state.user) {
    els.authName.textContent = 'Anonymous viewer';
    els.authDetail.textContent = 'Login to share your location.';
    els.avatar.classList.add('hidden');
    els.loginLink.classList.remove('hidden');
    els.logoutButton.classList.add('hidden');
    els.shareButton.disabled = true;
    return;
  }

  els.authName.textContent = state.user.name || state.user.email;
  els.authDetail.textContent = state.user.email;
  if (state.user.picture) {
    els.avatar.src = state.user.picture;
    els.avatar.classList.remove('hidden');
  }
  els.loginLink.classList.add('hidden');
  els.logoutButton.classList.remove('hidden');
  els.shareButton.disabled = false;
}

function userLabel(user) {
  if (!user) return 'Unknown user';
  return user.name || user.email || `User ${user.id}`;
}

function updateMarker(update) {
  const id = update.userId;
  const position = [update.latitude, update.longitude];
  const label = userLabel(update.user);
  let marker = state.markers.get(id);

  if (!marker) {
    marker = L.marker(position).addTo(state.map);
    state.markers.set(id, marker);
  } else {
    marker.setLatLng(position);
  }

  marker.bindPopup(`<strong>${label}</strong><br>${new Date(update.updatedAt).toLocaleTimeString()}`);
  marker.lastSeen = new Date(update.updatedAt).getTime();

  if (state.user && id === state.user.id) {
    state.map.setView(position, Math.max(state.map.getZoom(), 15));
  }
}

function removeStaleMarkers() {
  const cutoff = Date.now() - state.staleUserSeconds * 1000;
  for (const [userId, marker] of state.markers.entries()) {
    if (marker.lastSeen && marker.lastSeen < cutoff) {
      state.map.removeLayer(marker);
      state.markers.delete(userId);
    }
  }
}

function renderUsers(users) {
  els.userList.innerHTML = '';
  for (const user of users) {
    const li = document.createElement('li');
    li.innerHTML = `<span>${userLabel(user)}</span><small>#${user.id}</small>`;
    els.userList.append(li);
  }
}

function connectSocket() {
  const socket = io({ withCredentials: true });
  state.socket = socket;

  socket.on('connect', () => {
    els.socketStatus.textContent = 'Connected';
  });

  socket.on('disconnect', () => {
    els.socketStatus.textContent = 'Disconnected';
  });

  socket.on('socket:ready', (message) => {
    state.user = message.user;
    els.presenceCount.textContent = message.connectedUsers;
    renderAuth();
  });

  socket.on('presence:update', (message) => {
    els.presenceCount.textContent = message.connectedUsers;
    renderUsers(message.users || []);
  });

  socket.on('location:broadcast', (message) => {
    updateMarker(message);
  });

  socket.on('location:error', (message) => {
    showToast(message.error || 'Location update failed.');
  });
}

function sendPendingPosition() {
  if (!state.pendingPosition || !state.socket?.connected || !state.user) return;
  const coords = state.pendingPosition.coords;
  state.socket.emit(
    'location:update',
    {
      eventId: crypto.randomUUID(),
      latitude: coords.latitude,
      longitude: coords.longitude,
      accuracy: coords.accuracy,
      heading: coords.heading,
      speed: coords.speed,
    },
    (response) => {
      if (!response?.ok) showToast(response?.error || 'Location update rejected.');
    },
  );
}

function startSharing() {
  if (!state.user) {
    showToast('Login before sharing location.');
    return;
  }

  if (!navigator.geolocation) {
    showToast('Geolocation is not supported by this browser.');
    return;
  }

  els.permissionStatus.textContent = 'Requesting';
  state.watchId = navigator.geolocation.watchPosition(
    (position) => {
      state.pendingPosition = position;
      els.permissionStatus.textContent = 'Allowed';
      sendPendingPosition();
    },
    (error) => {
      els.permissionStatus.textContent = 'Denied';
      showToast(error.message);
    },
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 },
  );

  state.sendTimer = window.setInterval(sendPendingPosition, state.sendIntervalMs);
  state.sharing = true;
  els.shareButton.disabled = true;
  els.stopButton.disabled = false;
}

function stopSharing() {
  if (state.watchId !== null) navigator.geolocation.clearWatch(state.watchId);
  window.clearInterval(state.sendTimer);
  state.watchId = null;
  state.sendTimer = null;
  state.sharing = false;
  els.shareButton.disabled = !state.user;
  els.stopButton.disabled = true;
}

async function loadLatestLocations() {
  const data = await fetchJson('/api/locations/latest');
  for (const location of data.locations) {
    updateMarker({ ...location, user: location });
  }
}

els.shareButton.addEventListener('click', startSharing);
els.stopButton.addEventListener('click', stopSharing);
els.logoutButton.addEventListener('click', async () => {
  await fetchJson('/auth/logout', { method: 'POST' });
  window.location.reload();
});

async function boot() {
  initMap();
  const [me, appConfig] = await Promise.all([fetchJson('/api/me'), fetchJson('/api/config')]);
  state.user = me.user;
  state.sendIntervalMs = appConfig.sendIntervalMs;
  state.staleUserSeconds = appConfig.staleUserSeconds;
  renderAuth();
  await loadLatestLocations();
  connectSocket();
  window.setInterval(removeStaleMarkers, 5000);
}

boot().catch((error) => showToast(error.message));
