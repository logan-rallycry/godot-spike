extends Area2D

## Food pickup that snakes can eat to grow

var food_id: String = ""
var value: int = 1
var food_color: Color = Color.YELLOW

# Animation
var bob_offset: float = 0.0
var bob_speed: float = 3.0
var bob_amount: float = 2.0
var base_position: Vector2 = Vector2.ZERO
var pulse_scale: float = 1.0


func _ready() -> void:
	add_to_group("food")
	base_position = position
	bob_offset = randf() * TAU  # Random start phase
	
	# Set up collision - food is detectable but doesn't detect anything
	collision_layer = 8  # Food layer
	collision_mask = 0
	# Use set_deferred to avoid "Can't change this state while flushing queries" in web builds
	set_deferred("monitoring", false)  # Food doesn't need to detect anything
	set_deferred("monitorable", true)  # But it needs to be detectable by snakes
	
	_update_visual()


func _process(delta: float) -> void:
	# Gentle bobbing animation
	bob_offset += bob_speed * delta
	position.y = base_position.y + sin(bob_offset) * bob_amount
	
	# Gentle pulse
	pulse_scale = 1.0 + sin(bob_offset * 1.5) * 0.1
	scale = Vector2.ONE * pulse_scale


func _update_visual() -> void:
	var sprite = get_node_or_null("Sprite")
	if sprite == null:
		sprite = Sprite2D.new()
		sprite.name = "Sprite"
		add_child(sprite)
	
	# Create glowing food orb
	var size = 16 + value * 4
	var image = Image.create(size, size, false, Image.FORMAT_RGBA8)
	image.fill(Color.TRANSPARENT)
	
	var center = Vector2(size / 2.0, size / 2.0)
	var radius = size / 2.0 - 2
	
	# Outer glow
	_draw_circle_on_image(image, center, radius, food_color.darkened(0.3))
	# Inner bright
	_draw_circle_on_image(image, center, radius * 0.7, food_color)
	# Highlight
	_draw_circle_on_image(image, center - Vector2(radius * 0.2, radius * 0.2), radius * 0.3, food_color.lightened(0.5))
	
	var texture = ImageTexture.create_from_image(image)
	sprite.texture = texture
	
	# Update collision shape size
	var collision = get_node_or_null("CollisionShape2D")
	if collision and collision.shape is CircleShape2D:
		collision.shape.radius = radius


func _draw_circle_on_image(image: Image, center: Vector2, radius: float, color: Color) -> void:
	for x in range(int(center.x - radius), int(center.x + radius) + 1):
		for y in range(int(center.y - radius), int(center.y + radius) + 1):
			if x >= 0 and x < image.get_width() and y >= 0 and y < image.get_height():
				var dist = Vector2(x, y).distance_to(center)
				if dist <= radius:
					# Smooth edges with alpha
					var alpha = 1.0 - smoothstep(radius - 1, radius, dist)
					var final_color = color
					final_color.a = alpha
					image.set_pixel(x, y, final_color)


func smoothstep(edge0: float, edge1: float, x: float) -> float:
	var t = clampf((x - edge0) / (edge1 - edge0), 0.0, 1.0)
	return t * t * (3.0 - 2.0 * t)
