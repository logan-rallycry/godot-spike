export interface Vector2 {
  x: number;
  y: number;
}

export interface Player {
  id: string;
  name: string;
  isGuest: boolean;
  position: Vector2;
  direction: Vector2;
  segments: number;
  score: number;
  hue: number;
  isBoosting: boolean;
  lastUpdate: number;
}

export interface Food {
  id: string;
  position: Vector2;
  value: number;
  hue: number;
}

export interface GameState {
  players: Map<string, Player>;
  food: Map<string, Food>;
  worldSize: Vector2;
}

// Client -> Server messages
export interface PlayerInputMessage {
  type: 'player:input';
  x: number;
  y: number;
  dx: number;
  dy: number;
  boosting: boolean;
  segments: number;
}

export interface PlayerSpawnMessage {
  type: 'player:spawn';
  x: number;
  y: number;
  hue: number;
}

export interface FoodEatenMessage {
  type: 'food:eaten';
  foodId: string;
}

export interface PlayerDiedMessage {
  type: 'player:died';
}

export interface PlayerJoinMessage {
  type: 'player:join';
  token: string;
}

export type ClientMessage =
  | PlayerInputMessage
  | PlayerSpawnMessage
  | FoodEatenMessage
  | PlayerDiedMessage
  | PlayerJoinMessage;

// Server -> Client messages
export interface WelcomeMessage {
  type: 'welcome';
  playerId: string;
  worldSize: Vector2;
}

export interface PlayerJoinedMessage {
  type: 'player:joined';
  id: string;
  x: number;
  y: number;
  hue: number;
  name: string;
}

export interface PlayerLeftMessage {
  type: 'player:left';
  id: string;
}

export interface GameStateMessage {
  type: 'game:state';
  players: Record<string, {
    x: number;
    y: number;
    dx: number;
    dy: number;
    hue: number;
    segments: number;
    score: number;
  }>;
  food: Array<{
    id: string;
    x: number;
    y: number;
    value: number;
    hue: number;
  }>;
}

export interface PlayerDiedBroadcast {
  type: 'player:died';
  id: string;
  foodDrops: Array<{
    id: string;
    x: number;
    y: number;
    value: number;
  }>;
}

export interface FoodSpawnMessage {
  type: 'game:food:spawn';
  id: string;
  x: number;
  y: number;
  value: number;
  hue: number;
}

export interface ErrorMessage {
  type: 'error';
  message: string;
}

export type ServerMessage =
  | WelcomeMessage
  | PlayerJoinedMessage
  | PlayerLeftMessage
  | GameStateMessage
  | PlayerDiedBroadcast
  | FoodSpawnMessage
  | ErrorMessage;
