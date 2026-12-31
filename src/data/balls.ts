import { FOOTBALL_PATHS } from '../game/AssetLoader';

export interface BallOption {
  id: string;
  name: string;
  url: string;
}

export const BALL_OPTIONS: BallOption[] = [
  { id: 'default', name: 'Clássica Superball', url: FOOTBALL_PATHS.ball },
  { id: 'teamgeist', name: 'Teamgeist 2006', url: './models/balls/adidas_2006_teamgeist.glb' },
  { id: 'jabulani', name: 'Jabulani 2010', url: './models/balls/adidas_2010_jabulani.glb' },
  { id: 'al-rihla', name: 'Al Rihla 2022', url: './models/balls/adidas_al_rihla_fwc_2022.glb' },
  { id: 'club-wc-2025', name: 'Mundial 2025', url: './models/balls/fifa_club_world_cup_ball_final_2025.glb' },
  { id: 'world-cup', name: 'Copa do Mundo', url: './models/balls/fifa_world_cup_ball.glb' },
  { id: 'laliga-puma', name: 'Puma LaLiga', url: './models/balls/laliga_puma_ball.glb' },
  { id: 'nike-t90', name: 'Nike Total 90', url: './models/balls/nike_total_90_aerow_soccer_ball_low-poly.glb' },
  { id: 'vortex', name: 'Vortex Pro', url: './models/balls/vortex_soccer_ball_low-poly.glb' },
];

export function getBallOption(id?: string): BallOption {
  return BALL_OPTIONS.find((b) => b.id === id) ?? BALL_OPTIONS[0];
}
