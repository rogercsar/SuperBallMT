export interface RadioStation {
  id: string;
  name: string;
  style: string;
  url: string;
}

export const RADIO_STATIONS: RadioStation[] = [
  {
    id: 'tropical',
    name: 'Hunter Tropical',
    style: 'Eletrônica / House',
    url: 'https://live.hunter.fm/tropical_high',
  },
  {
    id: 'pop',
    name: 'Hunter Pop',
    style: 'Pop / Hits',
    url: 'https://live.hunter.fm/pop_high',
  },
  {
    id: 'sertanejo',
    name: 'Hunter Sertanejo',
    style: 'Sertanejo / Modão',
    url: 'https://live.hunter.fm/sertanejo_high',
  },
  {
    id: 'pagode',
    name: 'Hunter Pagode',
    style: 'Pagode / Samba',
    url: 'https://live.hunter.fm/pagode_high',
  },
  {
    id: 'rock',
    name: 'Hunter Rock',
    style: 'Rock',
    url: 'https://live.hunter.fm/rock_high',
  },
  {
    id: 'lofi',
    name: 'Hunter Lo-Fi',
    style: 'Chill / Lo-Fi',
    url: 'https://live.hunter.fm/lofi_high',
  },
  {
    id: '80s',
    name: 'Hunter 80s',
    style: 'Clássicos / Anos 80',
    url: 'https://live.hunter.fm/80s_high',
  },
];
