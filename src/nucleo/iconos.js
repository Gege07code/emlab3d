// Íconos lineales (24×24) de cada fenómeno.
const s = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const ICONOS = {
  lab: s('<path d="M9 3h6M10 3v6.5L4.6 18.4A1.8 1.8 0 0 0 6.2 21h11.6a1.8 1.8 0 0 0 1.6-2.6L14 9.5V3"/><path d="M7.5 14.5h9"/><circle cx="10" cy="17.5" r=".9" fill="currentColor"/><circle cx="14" cy="16.8" r=".9" fill="currentColor"/>'),
  inicio: s('<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>'),
  electrostatica: s('<circle cx="5" cy="12" r="2.4" fill="currentColor"/><circle cx="19" cy="12" r="2.4"/><path d="M7.4 12h9.2M7 10c3-4 7-4 10 0M7 14c3 4 7 4 10 0M6.5 8.5C9 3 15 3 17.5 8.5"/>'),
  gauss: s('<circle cx="12" cy="12" r="3" fill="currentColor"/><circle cx="12" cy="12" r="8" stroke-dasharray="2.5 2.5"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2 2M17.4 17.4l2 2M4.6 19.4l2-2M17.4 6.6l2-2"/>'),
  precipitador: s('<rect x="6" y="2.5" width="12" height="19" rx="6" ry="2"/><path d="M12 3v18"/><circle cx="9" cy="16" r=".8" fill="currentColor"/><circle cx="15" cy="12" r=".8" fill="currentColor"/><circle cx="9.5" cy="9" r=".8" fill="currentColor"/><path d="M13.5 17l2.5 1M10.5 7l-2-1"/>'),
  magnetostatica: s('<ellipse cx="12" cy="12" rx="4" ry="7"/><path d="M12 5c6-4 10 2 10 7s-4 11-10 7M12 5C6 1 2 7 2 12s4 11 10 7"/>'),
  lorentz: s('<path d="M3 20c1-3 3-4 5-3s1 4-1 4-2-4 1-6 6 0 5 3-3 2-2-1 3-5 6-3 2 4 0 4-2-3 1-6 4-2 4-2"/><path d="M19 4h3v3"/>'),
  circuitos: s('<rect x="3" y="4" width="18" height="16" rx="1.5"/><rect x="8" y="9" width="8" height="6"/><path d="M12 4v5M12 15v5" stroke-dasharray="1.6 1.6"/><path d="M1.5 8h3M1.5 11h3M1.5 14h3"/>'),
  induccion: s('<rect x="9" y="1.8" width="6" height="9" rx="1"/><path d="M9 6.3h6"/><ellipse cx="12" cy="15" rx="7" ry="2"/><ellipse cx="12" cy="18" rx="7" ry="2"/><path d="M5 15v3M19 15v3"/>'),
  poynting: s('<rect x="4" y="9" width="16" height="6" rx="3"/><path d="M12 2v5M12 22v-5M9 3.5l3 3 3-3M9 20.5l3-3 3 3"/>'),
  lineas: s('<path d="M4 21 6 6h2l2 15M14 21l2-15h2l2 15"/><path d="M3 8h8M13 8h8"/><path d="M7 9c3 2 7 2 10 0" opacity=".7"/>'),
  ondas: s('<path d="M2 12c2-6 4-6 6 0s4 6 6 0 4-6 6 0"/><path d="M2 12c2 0 3 2 4 3s3 1 4 0" opacity=".5"/><path d="M2 12h20" opacity=".35"/>'),
  tms: s('<path d="M7 21v-3.5C4.6 16 3.5 13.6 3.5 11 3.5 6.3 7.3 3 12 3s8.5 3.3 8.5 8c0 1.4-.3 2.4-.8 3.3l1.3 2.2h-2v2.5h-3V21"/><circle cx="9" cy="2.8" r="1.8"/><circle cx="15" cy="2.8" r="1.8"/><path d="M10 10.5c1 1 3 1 4 0" opacity=".6"/>'),
  ejercicio: s('<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8 12h8M8 16h5"/>'),
};

// Íconos de herramientas (20×20, trazo fino, estilo de software técnico).
const h = (d) => `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const HERR = {
  play: h('<path d="M6 4.5v11l9-5.5z" fill="currentColor" stroke="none"/>'),
  pausa: h('<path d="M6.5 4.5v11M13.5 4.5v11" stroke-width="2.2"/>'),
  reiniciar: h('<path d="M4 10a6 6 0 1 0 1.8-4.3"/><path d="M4 3.5v3h3"/>'),
  paso: h('<path d="M5 4.5v11l7-5.5z" fill="currentColor" stroke="none"/><path d="M15 4.5v11" stroke-width="2"/>'),
  iso: h('<path d="M10 2.8 16.5 6.5v7L10 17.2 3.5 13.5v-7z"/><path d="M10 10v7.2M10 10l6.5-3.5M10 10 3.5 6.5"/>'),
  frente: h('<rect x="4" y="4" width="12" height="12"/><path d="M4 16 2.5 17.5M16 16l1.5 1.5" opacity=".5"/>'),
  arriba: h('<rect x="4" y="4" width="12" height="12"/><circle cx="10" cy="10" r="1.2" fill="currentColor"/>'),
  lado: h('<path d="M6 4h10v12H6z"/><path d="M6 4 3 6v12l3-2" opacity=".5"/>'),
  centrar: h('<circle cx="10" cy="10" r="2.2"/><path d="M10 2.5v3.5M10 14v3.5M2.5 10H6M14 10h3.5"/>'),
  orto: h('<path d="M3 6h10v10H3zM7 2h10v10"/><path d="M3 6l4-4M13 6l4-4M13 16l4-4"/>'),
  pantalla: h('<path d="M3 7.5V3h4.5M12.5 3H17v4.5M17 12.5V17h-4.5M7.5 17H3v-4.5"/>'),
  captura: h('<path d="M3 6.5h3l1.5-2h5l1.5 2h3v9H3z"/><circle cx="10" cy="11" r="2.8"/>'),
  csv: h('<path d="M5 2.5h7l3 3v12H5z"/><path d="M12 2.5v3h3M7.5 10h5M7.5 13h5M10 8.5v6"/>'),
  sol: h('<circle cx="10" cy="10" r="3.2"/><path d="M10 2v2M10 16v2M2 10h2M16 10h2M4.3 4.3l1.4 1.4M14.3 14.3l1.4 1.4M4.3 15.7l1.4-1.4M14.3 5.7l1.4-1.4"/>'),
  luna: h('<path d="M15.5 12.5A6.5 6.5 0 0 1 7.5 4.5a6.5 6.5 0 1 0 8 8z"/>'),
  ayuda: h('<circle cx="10" cy="10" r="7.5"/><path d="M7.8 7.8a2.3 2.3 0 1 1 3 2.2c-.6.2-.8.6-.8 1.2v.6"/><circle cx="10" cy="14.2" r=".6" fill="currentColor"/>'),
  menu: h('<path d="M3 5.5h14M3 10h14M3 14.5h14"/>'),
  presentacion: h('<rect x="2.5" y="3.5" width="15" height="10"/><path d="M10 13.5v3M6.5 17h7"/>'),
  recorrido: h('<ellipse cx="10" cy="11" rx="7.5" ry="3.2"/><path d="M14.5 6.2 17 7.9l-2.7 1.1"/><circle cx="10" cy="11" r="1.3" fill="currentColor"/>'),
  regla: h('<path d="m3 13.5 10.5-10.5 3.5 3.5L6.5 17z"/><path d="m6 10.5 1.5 1.5M8.5 8l1.5 1.5M11 5.5l1.5 1.5"/>'),
  guia: h('<path d="M4 3.5h9l3 3v10H4z"/><path d="M7 9.5h1.2M7 12.5h1.2M10 9.5h3M10 12.5h3"/><path d="m6.6 6.3.9.9 1.6-1.7"/>'),
  flecha: h('<path d="M7.5 5 12.5 10l-5 5"/>'),
};
