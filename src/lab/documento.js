// Documento del laboratorio libre: el experimento es DATOS, no una escena de Three.js.
//
// Un documento es una lista de objetos { id, tipo, visible, props } con todas las magnitudes en SI.
// Todo cambio pasa por una de tres operaciones reversibles (agregar, quitar, modificar); cada una
// guarda su inversa en la pila de deshacer. De ahí salen deshacer/rehacer, guardar, compartir por
// URL y la barra de comandos sin repetir código. La vista 3D y el panel solo «escuchan» cambios.
//
// No depende del navegador: se prueba con Node (pruebas/comandos.test.mjs).

import { TIPOS } from './tipos/indice.js';

const copia = (v) => JSON.parse(JSON.stringify(v));

export class Documento {
  constructor() {
    this.objetos = [];
    this.version = 0;            // aumenta con cada cambio (el cálculo descarta resultados viejos)
    this.pilaDeshacer = [];
    this.pilaRehacer = [];
    this.grupo = null;           // operaciones que se deshacen juntas (por ejemplo, un arrastre)
    this.oyentes = new Set();
  }

  // ───── Consulta ─────
  obtener(id) { return this.objetos.find((o) => o.id === id) ?? null; }
  indice(id) { return this.objetos.findIndex((o) => o.id === id); }
  get puedeDeshacer() { return this.pilaDeshacer.length > 0; }
  get puedeRehacer() { return this.pilaRehacer.length > 0; }

  /** Nombre libre para un tipo: q1, q2… (carga), s1… (segmento), A1… (anillo). */
  nuevoId(tipo) {
    const pre = TIPOS[tipo].prefijo;
    let n = 1;
    while (this.obtener(`${pre}${n}`)) n++;
    return `${pre}${n}`;
  }

  /** Crea un objeto nuevo del tipo dado (props por defecto + las indicadas). No lo agrega. */
  crear(tipo, props = {}, id = null) {
    const def = TIPOS[tipo];
    if (!def) throw new Error(`Tipo de objeto desconocido: ${tipo}`);
    return { id: id ?? this.nuevoId(tipo), tipo, visible: true, props: { ...def.defecto(), ...copia(props) } };
  }

  // ───── Eventos ─────
  alCambiar(fn) { this.oyentes.add(fn); return () => this.oyentes.delete(fn); }
  avisar(cambio) { this.version++; for (const f of this.oyentes) f(cambio, this); }

  // ───── Operaciones primitivas (cada una devuelve su inversa) ─────
  aplicar(op) {
    if (op.tipo === 'agregar') {
      if (this.obtener(op.objeto.id)) throw new Error(`Ya existe un objeto llamado ${op.objeto.id}`);
      const i = op.indice ?? this.objetos.length;
      this.objetos.splice(i, 0, copia(op.objeto));
      return { tipo: 'quitar', id: op.objeto.id };
    }
    if (op.tipo === 'quitar') {
      const i = this.indice(op.id);
      if (i < 0) throw new Error(`No existe el objeto ${op.id}`);
      const [obj] = this.objetos.splice(i, 1);
      return { tipo: 'agregar', objeto: obj, indice: i };
    }
    if (op.tipo === 'modificar') {
      const obj = this.obtener(op.id);
      if (!obj) throw new Error(`No existe el objeto ${op.id}`);
      const anterior = {};
      for (const [k, v] of Object.entries(op.cambios)) {
        if (k === 'visible') { anterior.visible = obj.visible; obj.visible = v; continue; }
        anterior[k] = copia(obj.props[k]);
        obj.props[k] = copia(v);
      }
      return { tipo: 'modificar', id: op.id, cambios: anterior };
    }
    throw new Error(`Operación desconocida: ${op.tipo}`);
  }

  /** Ejecuta operaciones como UN paso de deshacer (o dentro del grupo abierto). */
  ejecutar(ops, descripcion = '') {
    const lista = Array.isArray(ops) ? ops : [ops];
    const inversas = [];
    try {
      for (const op of lista) inversas.unshift(this.aplicar(op));
    } catch (e) {
      for (const inv of inversas) this.aplicar(inv);   // deja el documento como estaba
      throw e;
    }
    if (this.grupo) this.grupo.inversas.unshift(...inversas);
    else { this.pilaDeshacer.push({ descripcion, inversas }); this.pilaRehacer = []; }
    this.avisar({ ops: lista, descripcion });
  }

  agregar(obj) { this.ejecutar({ tipo: 'agregar', objeto: obj }, `Agregar ${obj.id}`); return obj.id; }
  quitar(id) { this.ejecutar({ tipo: 'quitar', id }, `Borrar ${id}`); }
  modificar(id, cambios) { this.ejecutar({ tipo: 'modificar', id, cambios }, `Modificar ${id}`); }

  /** Reemplaza todo el contenido (abrir un ejemplo o un archivo) en un solo paso de deshacer. */
  reemplazar(objetos, descripcion = 'Abrir') {
    const ops = [...this.objetos].reverse().map((o) => ({ tipo: 'quitar', id: o.id }));
    for (const o of objetos) ops.push({ tipo: 'agregar', objeto: o });
    this.ejecutar(ops, descripcion);
  }

  // ───── Grupos (un arrastre completo se deshace de una vez) ─────
  iniciarGrupo(descripcion) { if (!this.grupo) this.grupo = { descripcion, inversas: [] }; }
  cerrarGrupo() {
    const g = this.grupo;
    this.grupo = null;
    if (g && g.inversas.length) { this.pilaDeshacer.push(g); this.pilaRehacer = []; }
  }

  // ───── Deshacer / rehacer ─────
  deshacer() {
    this.cerrarGrupo();
    const paso = this.pilaDeshacer.pop();
    if (!paso) return false;
    const rehacer = [];
    for (const inv of paso.inversas) rehacer.unshift(this.aplicar(inv));
    this.pilaRehacer.push({ descripcion: paso.descripcion, inversas: rehacer });
    this.avisar({ deshacer: paso.descripcion });
    return true;
  }

  rehacer() {
    const paso = this.pilaRehacer.pop();
    if (!paso) return false;
    const deshacer = [];
    for (const op of paso.inversas) deshacer.unshift(this.aplicar(op));
    this.pilaDeshacer.push({ descripcion: paso.descripcion, inversas: deshacer });
    this.avisar({ rehacer: paso.descripcion });
    return true;
  }

  // ───── Física ─────
  /** Lista de fuentes físicas (SI) de los objetos visibles que generan campo. */
  fuentes() {
    const out = [];
    for (const o of this.objetos) {
      const def = TIPOS[o.tipo];
      if (o.visible && def.fuentes) out.push(...def.fuentes(o).map((f) => ({ ...f, id: o.id })));   // id: de qué objeto viene
    }
    return out;
  }

  /** Circuitos (SI) de los objetos visibles que llevan corriente: hilos, espiras, solenoides, imanes… */
  circuitos() {
    const out = [];
    for (const o of this.objetos) {
      const def = TIPOS[o.tipo];
      if (o.visible && def.circuitos) out.push(...def.circuitos(o).map((c) => ({ ...c, id: o.id })));
    }
    return out;
  }

  // ───── Serialización ─────
  aDatos() { return { formato: 'emlab3d-lab', version: 1, objetos: copia(this.objetos) }; }

  /** Carga datos guardados (valida tipos y completa propiedades que falten). */
  static validar(datos) {
    if (!datos || datos.formato !== 'emlab3d-lab' || !Array.isArray(datos.objetos)) throw new Error('El archivo no es un experimento de EMLab 3D');
    const ids = new Set();
    return datos.objetos.map((o) => {
      const def = TIPOS[o.tipo];
      if (!def) throw new Error(`Tipo de objeto desconocido: ${o.tipo}`);
      if (typeof o.id !== 'string' || ids.has(o.id)) throw new Error(`Nombre de objeto inválido o repetido: ${o.id}`);
      ids.add(o.id);
      return { id: o.id, tipo: o.tipo, visible: o.visible !== false, props: { ...def.defecto(), ...o.props } };
    });
  }
}
