extends Node2D

## Snake player - handles movement, growth, and collision

signal food_eaten(food_id: String)
signal died

const SEGMENT_SCENE = preload("res://scenes/segment.tscn")

# Movement settings
@export var base_speed: float = 200.0
@export var boost_speed: float = 350.0
@export var turn_speed: float = 5.0
@export var segment_spacing: float = 20.0

# State
var is_local_player: bool = true
var snake_color: Color = Color.GREEN
var world_bounds: Vector2 = Vector2(2000, 2000)
var score: int = 0

# Movement
var direction: Vector2 = Vector2.RIGHT
var target_direction: Vector2 = Vector2.RIGHT
var current_speed: float = 200.0
var is_boosting: bool = false

# Segments
var segments: Array[Node2D] = []
var position_history: Array[Vector2] = []
const HISTORY_SPACING: int = 5  # Frames between segment positions

# For remote players - interpolation
var target_position: Vector2 = Vector2.ZERO
var interpolation_speed: float = 15.0

# Head reference
@onready var head: Area2D = $Head


func _ready() -> void:
	# Set up head collision to detect food (layer 8) and other snake segments (layer 4)
	head.collision_layer = 1  # Head is on layer 1
	head.collision_mask = 8 | 4  # Detect food (8) and remote segments (4)
	# Use set_deferred to avoid "Can't change this state while flushing queries" in web builds
	head.set_deferred("monitoring", true)  # Enable detection of other areas
	head.set_deferred("monitorable", true)  # Allow other areas to detect this
	head.area_entered.connect(_on_head_area_entered)
	
	# Initial segments
	_initialize_segments(3)
	
	# Set color
	_update_colors()


func _process(delta: float) -> void:
	if is_local_player:
		_handle_local_input()
		_move_local(delta)
	else:
		_interpolate_remote(delta)
	
	_update_segments()


func _handle_local_input() -> void:
	# Get mouse position relative to snake
	var mouse_pos = get_global_mouse_position()
	target_direction = (mouse_pos - global_position).normalized()
	
	# Check for boost
	is_boosting = Input.is_action_pressed("boost")
	current_speed = boost_speed if is_boosting else base_speed
	
	# Boosting costs length
	if is_boosting and segments.size() > 1:
		# Slowly shrink when boosting
		if Engine.get_process_frames() % 30 == 0:
			_remove_segment()


func _move_local(delta: float) -> void:
	# Smooth turning
	direction = direction.lerp(target_direction, turn_speed * delta).normalized()
	
	# Move
	var velocity = direction * current_speed
	position += velocity * delta
	
	# Wrap around world bounds
	position.x = wrapf(position.x, 0, world_bounds.x)
	position.y = wrapf(position.y, 0, world_bounds.y)
	
	# Rotate head to face direction
	head.rotation = direction.angle()
	
	# Record position history
	position_history.push_front(position)
	if position_history.size() > (segments.size() + 1) * HISTORY_SPACING + 10:
		position_history.pop_back()


func _interpolate_remote(delta: float) -> void:
	if target_position != Vector2.ZERO:
		position = position.lerp(target_position, interpolation_speed * delta)
	
	# Smooth direction change
	direction = direction.lerp(target_direction, turn_speed * delta).normalized()
	head.rotation = direction.angle()
	
	# Still record history for segment movement
	position_history.push_front(position)
	if position_history.size() > (segments.size() + 1) * HISTORY_SPACING + 10:
		position_history.pop_back()


func _update_segments() -> void:
	for i in range(segments.size()):
		var history_index = (i + 1) * HISTORY_SPACING
		if history_index < position_history.size():
			var seg = segments[i]
			seg.global_position = position_history[history_index]
			
			# Face the next position for rotation
			if history_index > 0:
				var prev_pos = position_history[history_index - 1]
				seg.rotation = (prev_pos - seg.global_position).angle()


func _initialize_segments(count: int) -> void:
	for i in range(count):
		_add_segment()
	
	# Pre-fill position history
	for i in range((count + 1) * HISTORY_SPACING + 10):
		var offset = direction * -segment_spacing * (i / float(HISTORY_SPACING))
		position_history.append(position + offset)


func _add_segment() -> void:
	var segment = SEGMENT_SCENE.instantiate()
	segment.snake_color = snake_color
	
	# Position behind last segment or head
	var spawn_pos = position
	if segments.size() > 0:
		spawn_pos = segments[-1].global_position
	elif position_history.size() > 0:
		spawn_pos = position_history[-1]
	
	segment.global_position = spawn_pos - direction * segment_spacing
	add_child(segment)
	segments.append(segment)
	
	# Update segment collision layers based on ownership
	_setup_segment_collision(segment)


func _remove_segment() -> void:
	if segments.size() > 1:
		var segment = segments.pop_back()
		segment.queue_free()


func set_segment_count(count: int) -> void:
	# Sync segment count with server state (for remote players)
	var current = segments.size()
	if count > current:
		for i in range(count - current):
			_add_segment()
	elif count < current:
		for i in range(current - count):
			_remove_segment()


func _setup_segment_collision(segment: Node2D) -> void:
	# Local player's segments are on layer 2
	# Remote player's segments are on layer 4
	# Use set_deferred to avoid "Can't change this state while flushing queries" in web builds
	if is_local_player:
		segment.set_deferred("collision_layer", 2)
		segment.set_deferred("collision_mask", 0)
	else:
		segment.set_deferred("collision_layer", 4)
		segment.set_deferred("collision_mask", 0)


func _update_colors() -> void:
	# Create head visual
	var head_sprite = head.get_node_or_null("Sprite")
	if head_sprite == null:
		head_sprite = Sprite2D.new()
		head_sprite.name = "Sprite"
		head.add_child(head_sprite)
	
	# Create a simple colored circle texture for head
	var head_image = Image.create(40, 40, false, Image.FORMAT_RGBA8)
	head_image.fill(Color.TRANSPARENT)
	_draw_circle_on_image(head_image, Vector2(20, 20), 18, snake_color)
	_draw_circle_on_image(head_image, Vector2(20, 20), 14, snake_color.lightened(0.2))
	# Eyes
	_draw_circle_on_image(head_image, Vector2(26, 12), 5, Color.WHITE)
	_draw_circle_on_image(head_image, Vector2(26, 28), 5, Color.WHITE)
	_draw_circle_on_image(head_image, Vector2(28, 12), 2, Color.BLACK)
	_draw_circle_on_image(head_image, Vector2(28, 28), 2, Color.BLACK)
	
	var head_texture = ImageTexture.create_from_image(head_image)
	head_sprite.texture = head_texture
	
	# Update existing segments
	for segment in segments:
		segment.snake_color = snake_color
		segment.update_color()


func _draw_circle_on_image(image: Image, center: Vector2, radius: float, color: Color) -> void:
	for x in range(int(center.x - radius), int(center.x + radius) + 1):
		for y in range(int(center.y - radius), int(center.y + radius) + 1):
			if x >= 0 and x < image.get_width() and y >= 0 and y < image.get_height():
				if Vector2(x, y).distance_to(center) <= radius:
					image.set_pixel(x, y, color)


func grow(amount: int = 1) -> void:
	for i in range(amount):
		_add_segment()
	score += amount


func _on_head_area_entered(area: Area2D) -> void:
	if not is_local_player:
		return  # Only local player processes collisions
	
	# Check for food
	if area.is_in_group("food"):
		print("Snake eating food: ", area.food_id)
		var food_id = area.food_id
		var value = area.value if "value" in area else 1
		
		grow(value)
		food_eaten.emit(food_id)
		return
	
	# Check for collision with other snake segments (remote players only for now)
	if area.is_in_group("segment"):
		# Don't collide with own segments
		if area.get_parent() != self:
			print("Snake collided with segment!")
			_die()


func _die() -> void:
	if not is_local_player:
		return
	
	died.emit()


func get_segment_positions() -> Array[Vector2]:
	var positions: Array[Vector2] = [position]
	for seg in segments:
		positions.append(seg.global_position)
	return positions


# Remote player methods
func set_target_position(pos: Vector2) -> void:
	target_position = pos


func set_direction(dir: Vector2) -> void:
	if dir.length() > 0:
		target_direction = dir.normalized()
