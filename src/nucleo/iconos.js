// Íconos lineales (24×24) de cada fenómeno.
const s = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const ICONOS = {
  inicio: s('<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>'),
  electrostatica: s('<circle cx="5" cy="12" r="2.4" fill="currentColor"/><circle cx="19" cy="12" r="2.4"/><path d="M7.4 12h9.2M7 10c3-4 7-4 10 0M7 14c3 4 7 4 10 0M6.5 8.5C9 3 15 3 17.5 8.5"/>'),
  gauss: s('<circle cx="12" cy="12" r="3" fill="currentColor"/><circle cx="12" cy="12" r="8" stroke-dasharray="2.5 2.5"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2 2M17.4 17.4l2 2M4.6 19.4l2-2M17.4 6.6l2-2"/>'),
  precipitador: s('<rect x="6" y="2.5" width="12" height="19" rx="6" ry="2"/><path d="M12 3v18"/><circle cx="9" cy="16" r=".8" fill="currentColor"/><circle cx="15" cy="12" r=".8" fill="currentColor"/><circle cx="9.5" cy="9" r=".8" fill="currentColor"/><path d="M13.5 17l2.5 1M10.5 7l-2-1"/>'),
  magnetostatica: s('<ellipse cx="12" cy="12" rx="4" ry="7"/><path d="M12 5c6-4 10 2 10 7s-4 11-10 7M12 5C6 1 2 7 2 12s4 11 10 7"/>'),
  lorentz: s('<path d="M3 20c1-3 3-4 5-3s1 4-1 4-2-4 1-6 6 0 5 3-3 2-2-1 3-5 6-3 2 4 0 4-2-3 1-6 4-2 4-2"/><path d="M19 4h3v3"/>'),
  circuitos: s('<rect x="3" y="4" width="18" height="16" rx="1.5"/><rect x="8" y="9" width="8" height="6"/><path d="M12 4v5M12 15v5" stroke-dasharray="1.6 1.6"/><path d="M1.5 8h3M1.5 11h3M1.5 14h3"/>'),
  induccion: s('<rect x="9" y="1.8" width="6" height="9" rx="1"/><path d="M9 6.3h6"/><ellipse cx="12" cy="15" rx="7" ry="2"/><ellipse cx="12" cy="18" rx="7" ry="2"/><path d="M5 15v3M19 15v3"/>'),
  poynting: s('<rect x="4" y="9" width="16" height="6" rx="3"/><path d="M12 2v5M12 22v-5M9 3.5l3 3 3-3M9 20.5l3-3 3 3"/>'),
  ondas: s('<path d="M2 12c2-6 4-6 6 0s4 6 6 0 4-6 6 0"/><path d="M2 12c2 0 3 2 4 3s3 1 4 0" opacity=".5"/><path d="M2 12h20" opacity=".35"/>'),
  tms: s('<path d="M7 21v-3.5C4.6 16 3.5 13.6 3.5 11 3.5 6.3 7.3 3 12 3s8.5 3.3 8.5 8c0 1.4-.3 2.4-.8 3.3l1.3 2.2h-2v2.5h-3V21"/><circle cx="9" cy="2.8" r="1.8"/><circle cx="15" cy="2.8" r="1.8"/><path d="M10 10.5c1 1 3 1 4 0" opacity=".6"/>'),
  ejercicio: s('<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8 12h8M8 16h5"/>'),
};
