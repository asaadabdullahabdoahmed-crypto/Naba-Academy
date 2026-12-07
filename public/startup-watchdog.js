window.setTimeout(() => {
  const root = document.getElementById('root');
  if (!root || root.dataset.appMounted === 'true') return;

  const fallback = document.createElement('main');
  fallback.setAttribute('role', 'alert');
  fallback.style.cssText =
    'min-height:100vh;display:grid;place-content:center;gap:12px;padding:24px;text-align:center;background:#f7f9fc;color:#102033;font-family:Cairo,sans-serif';

  const message = document.createElement('p');
  message.textContent =
    'تعذر تحميل أكاديمية نبا. تحقق من الاتصال ثم أعد المحاولة. NABA Academy could not load. Check your connection and try again.';
  const reload = document.createElement('button');
  reload.type = 'button';
  reload.textContent = 'إعادة المحاولة · Reload';
  reload.style.cssText =
    'justify-self:center;padding:10px 18px;border:0;border-radius:8px;background:#0b2d50;color:white;font:inherit;cursor:pointer';
  reload.addEventListener('click', () => window.location.reload());

  fallback.append(message, reload);
  root.replaceChildren(fallback);
}, 15000);
