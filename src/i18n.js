const es = {
  title: 'Fichao',
  home: 'Jornada',
  calendar: 'Calendario',
  settings: 'Ajustes',
  login: 'Acceder',
  welcome: 'Tu jornada laboral',
  loginSubtitle: 'Control horario rápido, ligero y privado',
  nif: 'NIF',
  pin: 'PIN',
  choose: 'Elige tu empresa',
  in: 'Entrada',
  out: 'Salida',
  clockIn: 'Fichar entrada',
  clockOut: 'Fichar salida',
  working: 'Jornada abierta',
  resting: 'Fuera de jornada',
  last: 'Último fichaje',
  since: 'Desde las',
  todayTotal: 'Hoy registrado',
  todayPunches: 'Movimientos de hoy',
  empty: 'Sin fichajes este día',
  unknown: 'Sin datos disponibles',
  pending: 'Pendiente de envío',
  send: 'Enviar',
  remove: 'Descartar',
  cancel: 'Cancelar',
  discardAsk: '¿Descartar este intento pendiente?',
  sync: 'Actualizar',
  updated: 'Actualizado',
  next: 'Próximo evento',
  window: 'Ventana',
  skip: 'Omitir',
  missed: 'Fichaje no realizado',
  edit: 'Solicitar corrección',
  proposed: 'Cambio enviado',
  date: 'Fecha (AAAA-MM-DD)',
  time: 'Hora (HH:mm)',
  save: 'Guardar cambios',
  prev: 'Mes anterior',
  following: 'Mes siguiente',
  hours: 'Tiempo registrado',
  incomplete: 'Tramo incompleto',
  rules: 'Automatización',
  enabled: 'Programación activa',
  scheduleOff: 'Programación en pausa',
  zone: 'Zona horaria',
  pause: 'Reanudar el día (AAAA-MM-DD)',
  at: 'Hora',
  weekday: 'Semanal',
  exception: 'Excepción',
  notify: 'Avisar',
  auto: 'Autofichar',
  off: 'Sin acción',
  add: 'Añadir horario',
  delete: 'Quitar',
  replace: 'Las excepciones sustituyen a las reglas semanales de esa fecha.',
  signout: 'Cerrar sesión',
  change: 'Cambiar empresa',
  notificationsPermission:
    'Sin notificaciones no se pueden activar las alertas ni los autofichajes.',
  exactPermission:
    'Sin alarmas exactas los fichajes pueden llegar tarde, así que no se activan.',
  batteryPermission:
    'Quita la restricción de batería de Fichao para activar las alertas y los autofichajes.',
  auth: 'Comprueba tus credenciales de acceso.',
  pinChange:
    'Tu PIN es de un solo uso. Cámbialo en la web de TiqApp y vuelve a acceder con el nuevo.',
  pinChangePaused:
    'Hasta entonces no habrá alertas ni autofichajes. Tus horarios se conservan.',
  network: 'Sin conexión. Revisa los intentos pendientes antes de enviarlos.',
  service: 'El servicio no pudo completar la operación.',
  rejected: 'El servicio ha rechazado el envío.',
  invalid: 'Revisa las fechas, horas y zona horaria.',
  conflict:
    'El intento coincide o entra en conflicto con otro fichaje. Revisa el registro.',
  format: 'El servicio ha devuelto un fichaje que no se puede interpretar.',
  saved: 'Cambios guardados',
  done: 'Hecho',
  settingsHelp: 'Avisos o autofichaje aleatorio (±2,5 min) en segundo plano.',
  noRules: 'Aún no hay horarios programados.',
  activeRules: 'Horarios configurados',
  configSection: 'Preferencias',
  accountSection: 'Cuenta',
  today: 'Hoy',
  dayWorked: 'día',
  daysWorked: 'días',
  select: 'Seleccionar',
  zoneHelp: 'Ejemplo: Europe/Madrid',
  confirmed: 'Confirmado',
  review: 'Revisar',
  logoutAsk: '¿Cerrar esta sesión y detener su programación?',
  queued: 'Intentos pendientes',
  company: 'Empresa',
  workday: 'Horario semanal',
  pattern: 'Repetición',
  month: 'Mes',
  loading: 'Cargando',
  notifyList: 'Alertas configuradas',
  autoList: 'Autofichajes configurados',
  offList: 'Horarios sin acción',
  wholeDay: 'Día completo',
  wholeDayHint:
    'Se omitirán las alertas y los autofichajes semanales de esta fecha.',
  dayConflict:
    'Revisa las excepciones de esa fecha antes de cambiar la programación del día completo.',
  showAll: 'Ver todos',
  showLess: 'Ver menos',
  notifyTab: 'Alertas',
  autoTab: 'Autofichajes',
  offTab: 'Sin acción',
  weekdaysShortcut: 'Lunes a viernes',
  scheduleHint: 'Indica la entrada, la salida o ambas (HH:mm).',
  notifyOn: 'Alertas activadas',
  notifyOff: 'Alertas desactivadas',
  autoOn: 'Autofichajes activados',
  autoOff: 'Autofichajes desactivados',
  autoHint: 'Hora aleatoria con un margen de ±2,5 min.',
  notifyHint: 'El botón del aviso registra una hora aleatoria de hasta 2,5 min antes o después de la hora configurada.',
  lockedHint:
    'Actívalo para configurar horarios. Pediremos notificaciones, alarmas exactas y batería sin restricciones.',
  retry: 'Reintentar guardado',
  alreadyAdded: 'Estos horarios ya están añadidos.',
  modeConflict:
    'Hay una marca a esa hora en otro bloque. Quítala antes de cambiar su comportamiento.',
  actionLabel: 'Tipo de marca',
  modeLabel: 'Comportamiento',
  updatesSection: 'Actualizaciones',
  currentVersion: 'Versión instalada',
  checkUpdates: 'Buscar actualizaciones',
  upToDate: 'Tienes la última versión.',
  updateAvailable: 'Nueva versión disponible',
  installUpdate: 'Descargar e instalar',
  downloading: 'Descargando...',
  installPermission:
    'Permite instalar aplicaciones desconocidas y vuelve a pulsar.',
  checksum: 'La verificación de integridad (SHA-256) ha fallado.',
  appearance: 'Apariencia',
  themeSystem: 'Auto',
  themeLight: 'Claro',
  themeDark: 'Oscuro',
  themeOled: 'OLED',
};
const catalogs = { es };
const deviceLocale =
  new Intl.DateTimeFormat().resolvedOptions().locale || 'es-ES';
const language = deviceLocale.split('-')[0];
const catalog = catalogs[language] || es;
export const locale = catalogs[language] ? deviceLocale : 'es-ES';
export const t = (key) => catalog[key] ?? es[key] ?? key;

export function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}

export function dateLabel(iso, options = { day: 'numeric', month: 'long' }) {
  return new Intl.DateTimeFormat(locale, {
    ...options,
    timeZone: 'UTC',
  }).format(new Date(iso.slice(0, 10) + 'T12:00:00Z'));
}

export function localStamp(time) {
  return (
    dateLabel(time, { day: '2-digit', month: '2-digit', year: 'numeric' }) +
    ' · ' +
    time.slice(11, 16)
  );
}

export function formatDuration(totalMinutes) {
  const safe = Math.max(0, Math.floor(totalMinutes || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h} h ${String(m).padStart(2, '0')} min`;
}

export const weekdays = Array.from({ length: 7 }, (_, i) =>
  dateLabel('2024-01-' + String(i + 1).padStart(2, '0'), {
    weekday: 'short',
  }).replace(/\.$/, ''),
);

export const weekdayInitials = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
