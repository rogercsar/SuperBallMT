export interface RadioStation {
  id: string;
  name: string;
  style: string;
  url: string;
}

export const RADIO_STATIONS: RadioStation[] = [
  {
    id: 'eletronica',
    name: 'EuroDance 90s',
    style: 'Eletrônica / Dance',
    url: 'https://stream-eurodance90.fr/radio/8000/128.mp3',
  },
  {
    id: 'sertanejo',
    name: 'Sertaneja 106.7',
    style: 'Sertanejo / Modão',
    url: 'https://sc4s.cdn.upx.com:8067/stream',
  },
  {
    id: 'pop',
    name: 'Rádio Alvorada',
    style: 'Pop / MPB',
    url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/RADIO_ALVORADA.mp3',
  },
  {
    id: 'rock',
    name: 'SWR3 Hits',
    style: 'Pop / Rock',
    url: 'https://liveradio.swr.de/sw282p3/swr3/play.mp3',
  },
  {
    id: 'variedades',
    name: 'Mango Radio',
    style: 'Hits / Variedades',
    url: 'https://mangoradio.stream.laut.fm/mangoradio',
  },
  {
    id: 'chill',
    name: 'Tropical Chill',
    style: 'Chill / Lounge',
    url: 'https://servidor32-3.brlogic.com:8230/live',
  },
  {
    id: 'lofi',
    name: 'Smooth Lounge',
    style: 'Lo-Fi / Jazz',
    url: 'https://radio4.vip-radios.fm:18060/stream-128kmp3-SmoothJazzLounge',
  },
];
