// Página de inicio: la portada (HTML) cubre el visor, así que la escena 3D queda vacía
// y no consume GPU mientras se lee la lista de escenas.

export default {
  id: 'inicio',
  grupo: null,
  corto: 'Inicio', subtitulo: '', titulo: 'Inicio', tema: '', resumen: '',
  crear(ctx) {
    ctx.rejilla({ visible: false });
    ctx.unidad('', 0);
    return {};
  },
};
