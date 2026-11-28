// Theme toggle: follows the OS by default, remembers an explicit choice.
const KEY = 'theme-preference';

function safeGet(key) { try { return localStorage.getItem(key); } catch { return null; } }
function safeSet(key, value) { try { localStorage.setItem(key, value); } catch { /* storage unavailable */ } }

export function currentTheme() {
  const explicit = document.documentElement.dataset.theme;
  if (explicit) return explicit;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function initTheme(button, onChange = () => {}) {
  const saved = safeGet(KEY);
  if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
  const render = () => {
    const dark = currentTheme() === 'dark';
    button.textContent = dark ? '☀' : '☾';
    button.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    button.title = button.getAttribute('aria-label');
  };
  button.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    safeSet(KEY, next);
    render();
    onChange(next);
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { render(); onChange(currentTheme()); });
  render();
}
