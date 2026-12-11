// Global error handling and friendly fallback screens (no WebGL, context lost, crashes).

export function isWebGLAvailable() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

export function showFatalScreen({ title, message, canRetry = true } = {}) {
  const screen = document.getElementById('fatal-screen');
  if (!screen) return;
  const titleEl = document.getElementById('fatal-title');
  const msgEl = document.getElementById('fatal-message');
  const retryBtn = document.getElementById('fatal-retry');
  if (titleEl && title) titleEl.textContent = title;
  if (msgEl && message) msgEl.textContent = message;
  if (retryBtn) retryBtn.hidden = !canRetry;
  screen.hidden = false;
  document.body.classList.add('has-fatal');
}

export function hideFatalScreen() {
  const screen = document.getElementById('fatal-screen');
  if (screen) screen.hidden = true;
  document.body.classList.remove('has-fatal');
}

let handlersInstalled = false;
let crashCount = 0;

// Installs window-level handlers. A single stray error should not kill the game,
// but a burst of errors (render loop crashing every frame) shows the fallback screen.
export function installGlobalErrorHandlers() {
  if (handlersInstalled) return;
  handlersInstalled = true;

  const report = (err) => {
    console.error('[tinukMurai] Unhandled error:', err);
    crashCount += 1;
    if (crashCount >= 5) {
      showFatalScreen({
        title: 'Something went wrong',
        message: 'The game hit an unexpected error. Reloading usually fixes it.'
      });
    }
  };

  window.addEventListener('error', (e) => report(e.error || e.message));
  window.addEventListener('unhandledrejection', (e) => report(e.reason));

  const retryBtn = document.getElementById('fatal-retry');
  if (retryBtn) retryBtn.addEventListener('click', () => window.location.reload());
}
