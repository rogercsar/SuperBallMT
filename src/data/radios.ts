export interface RadioStation {
  id: string;
  name: string;
  style: string;
  url: string;
}

export const RADIO_STATIONS: RadioStation[] = [
  {
    id: 'beatblender',
    name: 'Beat Blender',
    style: 'Eletrônica / House',
    url: 'https://ice1.somafm.com/beatblender-128-mp3',
  },
  {
    id: 'fluid',
    name: 'Fluid Beats',
    style: 'Hip-Hop / Instrumental',
    url: 'https://ice1.somafm.com/fluid-128-mp3',
  },
  {
    id: 'indiepop',
    name: 'Indie Pop Rocks',
    style: 'Rock / Pop',
    url: 'https://ice1.somafm.com/indiepop-128-mp3',
  },
  {
    id: 'groovesalad',
    name: 'Groove Salad',
    style: 'Chill / Lo-Fi',
    url: 'https://ice1.somafm.com/groovesalad-128-mp3',
  },
  {
    id: 'u80s',
    name: 'Underground 80s',
    style: 'Clássicos / Anos 80',
    url: 'https://ice1.somafm.com/u80s-128-mp3',
  },
  {
    id: 'bootliquor',
    name: 'Boot Liquor',
    style: 'Country / Raiz',
    url: 'https://ice1.somafm.com/bootliquor-128-mp3',
  },
];
