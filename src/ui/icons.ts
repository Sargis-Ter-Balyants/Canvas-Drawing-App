const paths = {
  new: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M13 2v7h7m-8 3v6m-3-3h6"/>',
  open: '<path d="M3 19V5a2 2 0 0 1 2-2h4l3 3h7a2 2 0 0 1 2 2v2"/><path d="M5 10h16a1 1 0 0 1 1 1.3l-2 7a2 2 0 0 1-2 1.7H5a2 2 0 0 1-2-2l2-7.3a1 1 0 0 1 1-.7z"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2z"/><path d="M7 3v6h9V3M7 21v-7h10v7"/>',
  export:
    '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  undo: '<path d="M9 14 4 9l5-5M4 9h10a5 5 0 0 1 0 10h-3"/>',
  redo: '<path d="m15 14 5-5-5-5m5 5H10a5 5 0 0 0 0 10h3"/>',
  pencil:
    '<path d="m13 6 5 5M4 20l5-1L20 8a2.1 2.1 0 0 0 0-3l-1-1a2.1 2.1 0 0 0-3 0L5 15z"/>',
  brush:
    '<path d="m12 12 6-8a2 2 0 1 1 3 3l-8 6m0 1c1 5-4 7-9 6 2-1 2-3 2-5s2-4 4-4a3 3 0 0 1 3 3z"/>',
  eraser:
    '<path d="M10 20h10M5 17l-2-2a2 2 0 0 1 0-3L12 3a2 2 0 0 1 3 0l6 6a2 2 0 0 1 0 3l-8 8H8zM7 8l10 10"/>',
  fill: '<path d="m4 11 8-8 8 8-8 8a2 2 0 0 1-3 0l-5-5a2 2 0 0 1 0-3zm0 1h15M8 3l5 5m8 6s-2 2.5-2 4a2 2 0 1 0 4 0c0-1.5-2-4-2-4z"/>',
  eyedropper:
    '<path d="m13 5 6 6m-1-1 3-3a2.8 2.8 0 0 0-4-4l-3 3M13 7l-8 8-2 6 6-2 8-8"/>',
  line: '<path d="M5 19 19 5"/><circle cx="5" cy="19" r="1.4"/><circle cx="19" cy="5" r="1.4"/>',
  rectangle: '<rect x="4" y="5" width="16" height="14" rx="2"/>',
  ellipse: '<circle cx="12" cy="12" r="8"/>',
  text: '<path d="M4 7V4h16v3M12 4v16m-4 0h8"/>',
  pan: '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-3a1.5 1.5 0 0 1 3 0v7a5 5 0 0 1-5 5h-3a6 6 0 0 1-5-3l-3-4a1.6 1.6 0 0 1 2-2z"/>',
  zoom: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M8 10.5h5m-2.5-2.5v5"/>',
  palette:
    '<path d="M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1.4-3.4 1.5 1.5 0 0 1 1.1-2.6H18a3 3 0 0 0 3-3 9 9 0 0 0-9-9z"/><circle cx="7" cy="11" r=".75"/><circle cx="10" cy="7.5" r=".75"/><circle cx="15" cy="7.5" r=".75"/><circle cx="7.5" cy="16" r=".75"/>',
  settings:
    '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5" fill="var(--surface)"/><circle cx="15" cy="17" r="2.5" fill="var(--surface)"/>',
  keyboard:
    '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 9h.1m4 0h.1m4 0h.1m4 0h.1m-12 4h.1m4 0h.1m4 0h.1m4 0h.1M8 16h8"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20.5 15.4A8.6 8.6 0 0 1 8.6 3.5 9 9 0 1 0 20.5 15.4z"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14m-7-7v14"/>',
  fit: '<path d="M9 4H4v5m11-5h5v5m0 6v5h-5m-6 0H4v-5"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
  expand: '<path d="M8 3H3v5m13-5h5v5m0 8v5h-5M3 16v5h5"/>',
  collapse: '<path d="M3 8h5V3m13 5h-5V3m0 18v-5h5M8 21v-5H3"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  trash: '<path d="M3 6h18m-2 0-1 14H6L5 6m5 4v6m4-6v6M9 6V3h6v3"/>',
  file: '<path d="M13 3H5v18h14V9zm0 0v6h6"/>',
  image:
    '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  external: '<path d="M14 3h7v7m0-7-9 9m6 1v7H4V6h7"/>',
};

export type Icon = keyof typeof paths;
export function icon(name: Icon, size = 19) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}
