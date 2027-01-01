export type SkyId =
  | 'clear-summer-day'
  | 'fluffy-cloud-afternoon'
  | 'golden-sunset'
  | 'pink-dawn'
  | 'blue-hour'
  | 'grey-overcast'
  | 'desert-dust'
  | 'full-moon-night'
  | 'milky-way-night';

export interface SkyOption {
  id: SkyId;
  label: string;
  file: string;
  sunColor: string;
  sunIntensity: number;
  ambientIntensity: number;
  fogColor: string;
}

export const SKY_OPTIONS: SkyOption[] = [
  {
    id: 'golden-sunset',
    label: 'Pôr do Sol Dourado',
    file: './models/skys/golden-sunset.hdr',
    sunColor: '#fed7aa',
    sunIntensity: 1.6,
    ambientIntensity: 0.55,
    fogColor: '#451a03',
  },
  {
    id: 'clear-summer-day',
    label: 'Dia Ensolarado',
    file: './models/skys/clear-summer-day.hdr',
    sunColor: '#fffbeb',
    sunIntensity: 1.9,
    ambientIntensity: 0.65,
    fogColor: '#38bdf8',
  },
  {
    id: 'fluffy-cloud-afternoon',
    label: 'Tarde com Nuvens',
    file: './models/skys/fluffy-cloud-afternoon.hdr',
    sunColor: '#fef9c3',
    sunIntensity: 1.75,
    ambientIntensity: 0.6,
    fogColor: '#60a5fa',
  },
  {
    id: 'pink-dawn',
    label: 'Amanhecer Rosa',
    file: './models/skys/pink-dawn.hdr',
    sunColor: '#fbcfe8',
    sunIntensity: 1.45,
    ambientIntensity: 0.55,
    fogColor: '#4c1d95',
  },
  {
    id: 'blue-hour',
    label: 'Hora Azul (Fim de Tarde)',
    file: './models/skys/blue-hour.hdr',
    sunColor: '#93c5fd',
    sunIntensity: 1.25,
    ambientIntensity: 0.5,
    fogColor: '#0f172a',
  },
  {
    id: 'grey-overcast',
    label: 'Nublado / Chuva',
    file: './models/skys/grey-overcast.hdr',
    sunColor: '#e2e8f0',
    sunIntensity: 1.2,
    ambientIntensity: 0.7,
    fogColor: '#475569',
  },
  {
    id: 'desert-dust',
    label: 'Calor / Poeira MT',
    file: './models/skys/desert-dust.hdr',
    sunColor: '#fde68a',
    sunIntensity: 1.65,
    ambientIntensity: 0.6,
    fogColor: '#78350f',
  },
  {
    id: 'full-moon-night',
    label: 'Noite Lua Cheia',
    file: './models/skys/full-moon-night.hdr',
    sunColor: '#dbeafe',
    sunIntensity: 1.15,
    ambientIntensity: 0.45,
    fogColor: '#090f24',
  },
  {
    id: 'milky-way-night',
    label: 'Noite Estrelada',
    file: './models/skys/milky-way-night.hdr',
    sunColor: '#bfdbfe',
    sunIntensity: 1.1,
    ambientIntensity: 0.45,
    fogColor: '#020617',
  },
];

export function getSkyById(id: SkyId): SkyOption {
  return SKY_OPTIONS.find((s) => s.id === id) ?? SKY_OPTIONS[0];
}
