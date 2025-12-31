extends Node2D

## Main game controller - manages game state, spawning, and UI

const SNAKE_SCENE = preload("res://scenes/snake.tscn")
const FOOD_SCENE = preload("res://scenes/food.tscn")

# Game boundaries
const WORLD_SIZE = Vector2(2000, 2000)
const INITIAL_FOOD_COUNT = 50

# References
@onready var food_container: Node2D = $GameWorld/FoodContainer
@onready var snakes_container: Node2D = $GameWorld/SnakesContainer
@onready var camera: Camera2D = $Camera2D
@onready var score_label: Label = $UI/ScoreLabel
@onready var players_label: Label = $UI/PlayersLabel
@onready var connection_status: Label = $UI/ConnectionStatus
@onready var death_screen: ColorRect = $UI/DeathScreen
@onready var respawn_button: Button = $UI/DeathScreen/RespawnButton
@onready var food_spawn_timer: Timer = $FoodSpawnTimer
@onready var network: Node = $Network

# Game state
var local_player: Node2D = null
var player_id: String = ""
var players: Dictionary = {}  # id -> snake node
var foods: Dictionary = {}    # id -> food node
var food_id_counter: int = 0
var is_multiplayer: bool = false


func _ready() -> void:
	randomize()
	respawn_button.pressed.connect(_on_respawn_pressed)
	food_spawn_timer.timeout.connect(_on_food_spawn_timer)
	
	# Connect network signals
	network.connected.connect(_on_network_connected)
	network.disconnected.connect(_on_network_disconnected)
	network.welcome_received.connect(_on_welcome_received)
	network.player_joined.connect(_on_player_joined)
	network.player_left.connect(_on_player_left)
	network.game_state_received.connect(_on_game_state_received)
	network.player_died.connect(_on_player_died)
	
	# Spawn initial food for single-player
	_spawn_initial_food()
	
	# Spawn local player
	spawn_local_player()
	
	# Draw world boundaries
	queue_redraw()


func _process(_delta: float) -> void:
	# Follow local player with camera
	if local_player and is_instance_valid(local_player):
		camera.position = local_player.position
		score_label.text = "Score: %d" % local_player.score
	
	# Update player count
	players_label.text = "Players: %d" % (players.size() + (1 if local_player else 0))


func _draw() -> void:
	# Draw world boundary
	var rect = Rect2(Vector2.ZERO, WORLD_SIZE)
	draw_rect(rect, Color(0.2, 0.3, 0.2), false, 4.0)
	
	# Draw grid
	var grid_size = 100
	for x in range(0, int(WORLD_SIZE.x) + 1, grid_size):
		draw_line(Vector2(x, 0), Vector2(x, WORLD_SIZE.y), Color(0.15, 0.2, 0.15), 1.0)
	for y in range(0, int(WORLD_SIZE.y) + 1, grid_size):
		draw_line(Vector2(0, y), Vector2(WORLD_SIZE.x, y), Color(0.15, 0.2, 0.15), 1.0)


func spawn_local_player() -> void:
	if local_player and is_instance_valid(local_player):
		local_player.queue_free()
	
	local_player = SNAKE_SCENE.instantiate()
	local_player.position = Vector2(
		randf_range(200, WORLD_SIZE.x - 200),
		randf_range(200, WORLD_SIZE.y - 200)
	)
	local_player.is_local_player = true
	local_player.snake_color = Color.from_hsv(randf(), 0.7, 0.9)
	local_player.world_bounds = WORLD_SIZE
	local_player.food_eaten.connect(_on_food_eaten)
	local_player.died.connect(_on_local_player_died)
	snakes_container.add_child(local_player)
	
	death_screen.visible = false
	
	# Notify network if connected
	if is_multiplayer:
		network.send_player_spawn(local_player.position, local_player.snake_color)


func _spawn_initial_food() -> void:
	for i in range(INITIAL_FOOD_COUNT):
		spawn_food()


func spawn_food(pos: Vector2 = Vector2.ZERO, id: String = "", value: int = 1) -> Node2D:
	var food = FOOD_SCENE.instantiate()
	
	if pos == Vector2.ZERO:
		pos = Vector2(
			randf_range(50, WORLD_SIZE.x - 50),
			randf_range(50, WORLD_SIZE.y - 50)
		)
	
	if id == "":
		id = "food_%d" % food_id_counter
		food_id_counter += 1
	
	food.position = pos
	food.food_id = id
	food.value = value
	food.food_color = Color.from_hsv(randf(), 0.8, 1.0)
	food_container.add_child(food)
	foods[id] = food
	
	return food


func remove_food(food_id: String) -> void:
	if foods.has(food_id):
		var food = foods[food_id]
		if is_instance_valid(food):
			food.queue_free()
		foods.erase(food_id)


func _on_food_spawn_timer() -> void:
	# Only spawn food if we're the authority (single-player or server)
	if not is_multiplayer:
		if foods.size() < INITIAL_FOOD_COUNT:
			spawn_food()


func _on_food_eaten(food_id: String) -> void:
	remove_food(food_id)
	
	if is_multiplayer:
		network.send_food_eaten(food_id)
	else:
		# Spawn replacement food in single-player
		spawn_food()


func _on_local_player_died() -> void:
	# Convert snake to food
	if local_player and is_instance_valid(local_player):
		var segments = local_player.get_segment_positions()
		for i in range(0, segments.size(), 2):  # Every other segment becomes food
			spawn_food(segments[i], "", 3)
	
	death_screen.visible = true
	
	if is_multiplayer:
		network.send_player_died()


func _on_respawn_pressed() -> void:
	spawn_local_player()


# Network callbacks
func _on_network_connected() -> void:
	is_multiplayer = true
	connection_status.text = "Online"
	connection_status.modulate = Color.GREEN


func _on_welcome_received(my_player_id: String) -> void:
	player_id = my_player_id
	print("Main: My player ID is ", player_id)


func _on_network_disconnected() -> void:
	is_multiplayer = false
	connection_status.text = "Offline"
	connection_status.modulate = Color.RED
	
	# Remove all remote players
	for id in players.keys():
		if players[id] and is_instance_valid(players[id]):
			players[id].queue_free()
	players.clear()


func _on_player_joined(id: String, pos: Vector2, color: Color) -> void:
	# Skip if this is our own player
	if id == player_id:
		return
	
	if players.has(id):
		return
	
	var snake = SNAKE_SCENE.instantiate()
	snake.position = pos
	snake.is_local_player = false
	snake.snake_color = color
	snake.world_bounds = WORLD_SIZE
	snakes_container.add_child(snake)
	players[id] = snake
	print("Remote player joined: ", id)


func _on_player_left(id: String) -> void:
	if players.has(id):
		if players[id] and is_instance_valid(players[id]):
			players[id].queue_free()
		players.erase(id)


func _on_game_state_received(state: Dictionary) -> void:
	# Update remote players
	if state.has("players"):
		for id in state.players:
			if id == player_id:
				continue
			
			var pdata = state.players[id]
			if not players.has(id):
				_on_player_joined(id, Vector2(pdata.x, pdata.y), Color.from_hsv(pdata.hue, 0.7, 0.9))
			elif players[id] and is_instance_valid(players[id]):
				players[id].set_target_position(Vector2(pdata.x, pdata.y))
				players[id].set_direction(Vector2(pdata.dx, pdata.dy))
				# Sync segment count from server
				if pdata.has("segments"):
					players[id].set_segment_count(pdata.segments)
	
	# Sync food
	if state.has("food"):
		var server_food_ids = []
		for fdata in state.food:
			server_food_ids.append(fdata.id)
			if not foods.has(fdata.id):
				spawn_food(Vector2(fdata.x, fdata.y), fdata.id, fdata.value)
		
		# Remove food that server doesn't have
		for id in foods.keys():
			if id not in server_food_ids:
				remove_food(id)


func _on_player_died(id: String, food_drops: Array) -> void:
	if players.has(id):
		if players[id] and is_instance_valid(players[id]):
			players[id].queue_free()
		players.erase(id)
	
	# Spawn dropped food
	for fdrop in food_drops:
		spawn_food(Vector2(fdrop.x, fdrop.y), fdrop.id, fdrop.value)
