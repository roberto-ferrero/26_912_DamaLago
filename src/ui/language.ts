/** Clocks of Spain and of the Spanish-speaking countries of America. Older names of some of them are still in use. */
const ZONES = new Set([
  'Europe/Madrid', 'Africa/Ceuta', 'Atlantic/Canary', 'Pacific/Galapagos', 'Pacific/Easter',
  ...[
    'Mexico_City', 'Cancun', 'Merida', 'Monterrey', 'Matamoros', 'Chihuahua', 'Ciudad_Juarez', 'Ojinaga', 'Mazatlan', 'Bahia_Banderas', 'Hermosillo', 'Tijuana', 'Ensenada', 'Santa_Isabel',
    'Guatemala', 'El_Salvador', 'Tegucigalpa', 'Managua', 'Costa_Rica', 'Panama', 'Havana', 'Santo_Domingo', 'Puerto_Rico',
    'Bogota', 'Caracas', 'Guayaquil', 'Lima', 'La_Paz', 'Asuncion', 'Montevideo', 'Santiago', 'Punta_Arenas', 'Coyhaique',
    'Buenos_Aires', 'Cordoba', 'Catamarca', 'Jujuy', 'Mendoza', 'Rosario'
  ].map(city => `America/${city}`)
])

/**
 * Spanish for whoever has the browser in Spanish or the computer on the time of Spain or Spanish America, and
 * English for the rest. Nothing is asked of any server. The address decides over it, with `lang=es` or `lang=en`.
 */
export function visitorLanguage(): 'en' | 'es' {
  const asked = new URLSearchParams(location.search).get('lang')?.toLowerCase()
  if (asked) return asked.startsWith('es') ? 'es' : 'en'
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions()
  return /^es\b/i.test(navigator.language) || ZONES.has(timeZone) || timeZone?.startsWith('America/Argentina/') ? 'es' : 'en'
}
