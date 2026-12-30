// Subtle floating "Review in Fishy" pill on Chess.com game pages (with dismiss button)
(function () {
  if (document.getElementById('fishy-review-fab-wrap')) return;
  const info = window.__fishyParseGameUrl?.();
  if (!info) return;

  const wrap = document.createElement('div');
  wrap.id = 'fishy-review-fab-wrap';
  Object.assign(wrap.style, {
    position: 'fixed',
    right: '18px',
    bottom: '18px',
    zIndex: '2147483640',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '4px',
  });

  const btn = document.createElement('button');
  btn.id = 'fishy-review-fab';
  btn.type = 'button';
  btn.textContent = 'Review in Fishy';
  btn.title = 'Open this game instantly in Fishy (no API wait)';
  Object.assign(btn.style, {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 14px',
    borderRadius: '10px',
    border: 'none',
    borderBottom: '3px solid #4f7a2c',
    background: 'linear-gradient(180deg, #9ad064 0%, #81b64c 55%, #6da33b 100%)',
    color: '#ffffff',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    fontSize: '13px',
    fontWeight: '800',
    letterSpacing: '0.01em',
    cursor: 'pointer',
    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.45)',
    transition: 'filter 120ms ease, transform 80ms ease',
  });

  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.textContent = '×';
  dismiss.title = 'Hide Fishy button for this tab';
  dismiss.setAttribute('aria-label', 'Hide Review in Fishy button');
  Object.assign(dismiss.style, {
    width: '24px',
    height: '24px',
    borderRadius: '999px',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    background: 'rgba(22, 26, 34, 0.88)',
    color: '#d4d1c9',
    fontSize: '14px',
    fontWeight: '700',
    lineHeight: '1',
    cursor: 'pointer',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
  });

  dismiss.addEventListener('click', () => wrap.remove());

  btn.addEventListener('mouseenter', () => {
    btn.style.filter = 'brightness(1.06)';
  });
  btn.addEventListener('mouseleave', () => {
    btn.style.filter = 'none';
  });

  btn.addEventListener('click', async () => {
    const orig = btn.textContent;
    btn.textContent = 'Reading game…';
    btn.disabled = true;
    try {
      const targetBase = await new Promise((resolve) => {
        if (typeof chrome !== 'undefined' && chrome.storage?.local) {
          chrome.storage.local.get(['fishyTarget'], (res) => {
            resolve(res?.fishyTarget || 'https://fishychess.vercel.app');
          });
        } else {
          resolve('https://fishychess.vercel.app');
        }
      });

      const extracted = await window.__fishyExtractGame();
      if (!extracted?.ok) {
        btn.textContent = extracted?.error || 'Could not read game';
        setTimeout(() => {
          btn.textContent = orig;
          btn.disabled = false;
        }, 2200);
        return;
      }

      const hash = window.__fishyEncodePayload(extracted);
      window.open(`${targetBase}/#${hash}`, '_blank', 'noopener');
      btn.textContent = 'Opened in Fishy!';
      setTimeout(() => {
        btn.textContent = orig;
        btn.disabled = false;
      }, 1500);
    } catch {
      btn.textContent = 'Try Share → PGN';
      setTimeout(() => {
        btn.textContent = orig;
        btn.disabled = false;
      }, 2200);
    }
  });

  wrap.appendChild(btn);
  wrap.appendChild(dismiss);
  document.body.appendChild(wrap);
})();
