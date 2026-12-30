const LIVE_URL = 'https://fishychess.vercel.app';
const LOCAL_URL = 'http://localhost:5173';

const statusEl = document.getElementById('status');
const reviewBtn = document.getElementById('reviewBtn');
const targetLive = document.getElementById('targetLive');
const targetLocal = document.getElementById('targetLocal');

let targetBase = LIVE_URL;

function setStatus(text, kind = '') {
  statusEl.textContent = text;
  statusEl.className = `status ${kind}`.trim();
}

function renderTarget() {
  const isLive = targetBase === LIVE_URL;
  targetLive.classList.toggle('active', isLive);
  targetLive.setAttribute('aria-pressed', String(isLive));
  targetLocal.classList.toggle('active', !isLive);
  targetLocal.setAttribute('aria-pressed', String(!isLive));
}

chrome.storage?.local?.get(['fishyTarget'], (res) => {
  targetBase = res?.fishyTarget || LIVE_URL;
  renderTarget();
});

targetLive.addEventListener('click', () => {
  targetBase = LIVE_URL;
  chrome.storage?.local?.set({ fishyTarget: targetBase });
  renderTarget();
});

targetLocal.addEventListener('click', () => {
  targetBase = LOCAL_URL;
  chrome.storage?.local?.set({ fishyTarget: targetBase });
  renderTarget();
});

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url || !/^https:\/\/www\.chess\.com\/(?:analysis\/)?game\//i.test(tab.url)) {
    setStatus('Open a Chess.com game page to review it instantly.', 'error');
    reviewBtn.disabled = true;
    return;
  }
  setStatus('Chess.com game detected. Ready for instant Stockfish review!');
}

reviewBtn.addEventListener('click', async () => {
  reviewBtn.disabled = true;
  setStatus('Reading game from Chess.com…');
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error('No active tab found.');

    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['extractor.js'],
    });

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: async () => {
        const extracted = await window.__fishyExtractGame();
        if (!extracted?.ok) return extracted;
        return { ok: true, hash: window.__fishyEncodePayload(extracted) };
      },
    });

    if (!result?.ok) {
      setStatus(result?.error || 'Could not extract game PGN.', 'error');
      reviewBtn.disabled = false;
      return;
    }

    setStatus('Opening in Fishy…', 'ok');
    chrome.tabs.create({ url: `${targetBase}/#${result.hash}` });
    setTimeout(() => window.close(), 350);
  } catch (err) {
    setStatus(err?.message || 'Failed to read game. Try refreshing Chess.com.', 'error');
    reviewBtn.disabled = false;
  }
});

init();
