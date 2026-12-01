const standalone = () =>
  matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export function setupAppExperience() {
  const installButton = document.getElementById('install-trigger');
  const installDialog = document.getElementById('install-dialog');
  const closeButton = document.getElementById('install-close');
  let installPrompt;

  if (standalone()) installButton.hidden = true;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
    installButton.classList.add('is-installable');
    installButton.setAttribute('aria-label', 'Install Taproot on this device');
  });

  installButton.addEventListener('click', async () => {
    if (!installPrompt) {
      installDialog.showModal();
      return;
    }
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    installPrompt = undefined;
    if (outcome === 'accepted') installButton.hidden = true;
  });

  closeButton.addEventListener('click', () => installDialog.close());
  installDialog.addEventListener('click', (event) => {
    if (event.target === installDialog) installDialog.close();
  });
  window.addEventListener('appinstalled', () => {
    installButton.hidden = true;
  });

  const connection = document.getElementById('connection-status');
  const updateConnection = () => {
    const online = navigator.onLine;
    connection.textContent = online ? 'Online' : 'Offline';
    connection.dataset.connection = online ? 'online' : 'offline';
    connection.setAttribute(
      'aria-label',
      online
        ? 'Online; Taproot uses its local synthetic snapshot'
        : 'Offline; cached app files can be used on this device',
    );
  };
  updateConnection();
  window.addEventListener('online', updateConnection);
  window.addEventListener('offline', updateConnection);

  if (
    'serviceWorker' in navigator &&
    (location.protocol === 'https:' || location.hostname === 'localhost')
  ) {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      connection.textContent = navigator.onLine ? 'Online' : 'Offline';
      connection.dataset.offlineReady = 'false';
    });
  }
}
