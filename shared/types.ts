export type Terrain = 'plains' | 'forest' | 'desert' | 'mountain';
export interface Territory {
  id: number; name: string; terrain: Terrain; area: number;
  center: [number, number]; rings: number[][]; land: number[]; sea: number[];
}
export interface WorldMap {
  width: number; height: number; territories: Territory[];
  borders: { between: number[]; line: number[] }[];
}
export type TaxRate = 'low' | 'normal' | 'high';
export type Upgrade = 'farm' | 'factory' | 'fort';

export interface TerritoryState {
  owner: number | null; troops: number; population: number;
  farm: number; factory: number; fort: number;
}
export interface Nation {
  id: number; name: string; color: number; bot: boolean; alive: boolean;
  gold: number; food: number; supplies: number; tax: TaxRate;
  /** Derived each tick. */
  income: { gold: number; food: number; supplies: number };
  population: number; industry: number; troops: number; land: number;
}
export interface Army {
  id: number; owner: number; from: number; to: number; troops: number;
  start: number; arrive: number; sea: boolean;
}
export interface GameState {
  phase: 'spawn' | 'running' | 'over';
  tick: number; winner: number | null;
  territories: TerritoryState[]; nations: Nation[]; armies: Army[];
  log: { tick: number; text: string }[];
}
export type Command =
  | { type: 'send'; from: number; to: number; troops: number }
  | { type: 'recruit'; territory: number; troops: number }
  | { type: 'upgrade'; territory: number; upgrade: Upgrade }
  | { type: 'tax'; rate: TaxRate };

export type Speed = 0 | 1 | 2 | 4;
export type ClientMessage =
  | { t: 'create'; name: string; bots: number }
  | { t: 'resume'; token: string }
  | { t: 'spawn'; territory: number }
  | { t: 'command'; command: Command }
  | { t: 'speed'; speed: Speed };
export type ServerMessage =
  | { t: 'joined'; token: string; you: number }
  | { t: 'state'; state: GameState; speed: Speed }
  | { t: 'error'; message: string; fatal?: boolean };
