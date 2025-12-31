import {
  Player,
  Food,
  Vector2,
  GameStateMessage,
  PlayerDiedBroadcast,
  FoodSpawnMessage,
} from './types';

export class GameManager {
  private players: Map<string, Player> = new Map();
  private food: Map<string, Food> = new Map();
  private foodIdCounter = 0;
  
  readonly worldSize: Vector2 = { x: 2000, y: 2000 };
  private readonly initialFoodCount = 50;
  private readonly maxFood = 100;
  private readonly foodSpawnInterval = 2000; // ms
  
  private lastFoodSpawn = Date.now();

  constructor() {
    // Spawn initial food
    for (let i = 0; i < this.initialFoodCount; i++) {
      this.spawnFood();
    }
  }

  addPlayer(
    id: string,
    name: string,
    isGuest: boolean,
    position?: Vector2,
    hue?: number
  ): Player {
    const player: Player = {
      id,
      name,
      isGuest,
      position: position || this.getRandomSpawnPosition(),
      direction: { x: 1, y: 0 },
      segments: 3,
      score: 0,
      hue: hue ?? Math.random(),
      isBoosting: false,
      lastUpdate: Date.now(),
    };
    
    this.players.set(id, player);
    return player;
  }

  removePlayer(id: string): Player | undefined {
    const player = this.players.get(id);
    this.players.delete(id);
    return player;
  }

  getPlayer(id: string): Player | undefined {
    return this.players.get(id);
  }

  updatePlayerInput(
    id: string,
    x: number,
    y: number,
    dx: number,
    dy: number,
    boosting: boolean,
    segments: number
  ): void {
    const player = this.players.get(id);
    if (player) {
      player.position = { x, y };
      player.direction = { x: dx, y: dy };
      player.isBoosting = boosting;
      player.segments = segments;
      player.lastUpdate = Date.now();
    }
  }

  spawnPlayerAt(id: string, x: number, y: number, hue: number): void {
    const player = this.players.get(id);
    if (player) {
      player.position = { x, y };
      player.hue = hue;
      player.segments = 3;
      player.score = 0;
    }
  }

  eatFood(foodId: string, playerId: string): boolean {
    const food = this.food.get(foodId);
    const player = this.players.get(playerId);
    
    if (food && player) {
      player.score += food.value;
      this.food.delete(foodId);
      return true;
    }
    return false;
  }

  playerDied(playerId: string): PlayerDiedBroadcast | null {
    const player = this.players.get(playerId);
    if (!player) return null;

    // Convert player segments to food drops
    const foodDrops: Array<{ id: string; x: number; y: number; value: number }> = [];
    const dropCount = Math.min(player.segments, 10);
    
    for (let i = 0; i < dropCount; i++) {
      const angle = (i / dropCount) * Math.PI * 2;
      const distance = 30 + Math.random() * 50;
      const foodId = this.generateFoodId();
      
      const drop = {
        id: foodId,
        x: player.position.x + Math.cos(angle) * distance,
        y: player.position.y + Math.sin(angle) * distance,
        value: Math.ceil(player.segments / dropCount),
      };
      
      foodDrops.push(drop);
      
      // Add to game state
      this.food.set(foodId, {
        id: foodId,
        position: { x: drop.x, y: drop.y },
        value: drop.value,
        hue: player.hue,
      });
    }

    // Reset player for respawn
    player.segments = 3;
    player.score = 0;
    player.position = this.getRandomSpawnPosition();

    return {
      type: 'player:died',
      id: playerId,
      foodDrops,
    };
  }

  tick(): FoodSpawnMessage | null {
    const now = Date.now();
    
    // Spawn food periodically
    if (now - this.lastFoodSpawn >= this.foodSpawnInterval) {
      this.lastFoodSpawn = now;
      if (this.food.size < this.maxFood) {
        return this.spawnFood();
      }
    }
    
    // Clean up stale players (no update in 30 seconds)
    for (const [id, player] of this.players) {
      if (now - player.lastUpdate > 30000) {
        this.players.delete(id);
      }
    }
    
    return null;
  }

  getState(): GameStateMessage {
    const players: GameStateMessage['players'] = {};
    
    for (const [id, player] of this.players) {
      players[id] = {
        x: player.position.x,
        y: player.position.y,
        dx: player.direction.x,
        dy: player.direction.y,
        hue: player.hue,
        segments: player.segments,
        score: player.score,
      };
    }

    const food: GameStateMessage['food'] = [];
    for (const [_, f] of this.food) {
      food.push({
        id: f.id,
        x: f.position.x,
        y: f.position.y,
        value: f.value,
        hue: f.hue,
      });
    }

    return {
      type: 'game:state',
      players,
      food,
    };
  }

  getPlayerCount(): number {
    return this.players.size;
  }

  private spawnFood(): FoodSpawnMessage {
    const id = this.generateFoodId();
    const food: Food = {
      id,
      position: {
        x: 50 + Math.random() * (this.worldSize.x - 100),
        y: 50 + Math.random() * (this.worldSize.y - 100),
      },
      value: 1,
      hue: Math.random(),
    };
    
    this.food.set(id, food);
    
    return {
      type: 'game:food:spawn',
      id: food.id,
      x: food.position.x,
      y: food.position.y,
      value: food.value,
      hue: food.hue,
    };
  }

  private getRandomSpawnPosition(): Vector2 {
    return {
      x: 200 + Math.random() * (this.worldSize.x - 400),
      y: 200 + Math.random() * (this.worldSize.y - 400),
    };
  }

  private generateFoodId(): string {
    return `food_${++this.foodIdCounter}_${Date.now()}`;
  }
}
