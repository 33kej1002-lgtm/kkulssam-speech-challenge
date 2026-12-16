const ICONS = {
  mic: '<rect x="9" y="2.5" width="6" height="13" rx="3"/><path d="M5.5 11v1a6.5 6.5 0 0 0 13 0v-1M12 18.5v3m-3 0h6"/>',
  home: '<path d="m3 11 9-8 9 8m-16-1v11h5v-6h4v6h5V10"/>',
  spark: '<path d="M12 2c.5 6.4 3.6 9.5 10 10-6.4.5-9.5 3.6-10 10-.5-6.4-3.6-9.5-10-10 6.4-.5 9.5-3.6 10-10Z"/>',
  grid: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M9 9v12m6-12v12"/>',
  book: '<path d="M12 6C9 3 6 3 3 4v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 2v14"/>',
  award: '<circle cx="12" cy="9" r="5.8"/><path d="m8 14-2 7 6-3 6 3-2-7m-6-5 1.4 1.4L14 8"/>',
  settings: '<path d="M3 6h18M3 12h18M3 18h18"/><circle cx="8" cy="6" r="2" fill="#fffdf8"/><circle cx="16" cy="12" r="2" fill="#fffdf8"/><circle cx="10" cy="18" r="2" fill="#fffdf8"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  check: '<circle cx="12" cy="12" r="8.5"/><path d="m8 12 2.5 2.5L16 9"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
};

export const $ = (id) => document.getElementById(id);

export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== null && value !== undefined && value !== false) node.setAttribute(name, value === true ? '' : String(value));
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined));
  return node;
}

export function mountIcons(root = document) {
  for (const element of root.querySelectorAll('[data-icon]:empty')) {
    const icon = ICONS[element.dataset.icon];
    if (icon) element.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>`;
  }
}

export const icon = (name) => el('span', { 'data-icon': name, 'aria-hidden': 'true' });
export const button = (text, style = 'secondary', attributes = {}) => el('button', { type: 'button', class: `button ${style}`, ...attributes }, text);
export const external = (text, url) => el('a', { class: 'button secondary', href: url, target: '_blank', rel: 'noopener noreferrer' }, text);

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
