// Constantes físicas en el Sistema Internacional (CODATA 2018).
// Todo el motor físico trabaja en SI: metros, segundos, coulombs, amperes, teslas.

export const EPS0 = 8.8541878128e-12;       // permitividad del vacío [F/m]
export const MU0 = 1.25663706212e-6;        // permeabilidad del vacío [H/m]
export const K = 1 / (4 * Math.PI * EPS0);  // constante de Coulomb [N·m²/C²]
export const C = 299792458;                 // velocidad de la luz [m/s]
export const QE = 1.602176634e-19;          // carga elemental [C]
export const ME = 9.1093837015e-31;         // masa del electrón [kg]
export const MP = 1.67262192369e-27;        // masa del protón [kg]
export const G = 9.81;                      // gravedad [m/s²]
export const GAMMA_PROTON = 42.577478518e6; // razón giromagnética del protón / 2π [Hz/T]
export const ETA0 = MU0 * C;                // impedancia del vacío [Ω] ≈ 376,7 Ω
