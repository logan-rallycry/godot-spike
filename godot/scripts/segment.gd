extends Area2D

## Snake body segment

var snake_color: Color = Color.GREEN


func _ready() -> void:
	add_to_group("segment")
	update_color()


func update_color() -> void:
	var sprite = get_node_or_null("Sprite")
	if sprite == null:
		sprite = Sprite2D.new()
		sprite.name = "Sprite"
		add_child(sprite)
	
	# Create a simple colored circle texture
	var image = Image.create(32, 32, false, Image.FORMAT_RGBA8)
	image.fill(Color.TRANSPARENT)
	_draw_circle_on_image(image, Vector2(16, 16), 14, snake_color)
	_draw_circle_on_image(image, Vector2(16, 16), 10, snake_color.lightened(0.15))
	
	var texture = ImageTexture.create_from_image(image)
	sprite.texture = texture


func _draw_circle_on_image(image: Image, center: Vector2, radius: float, color: Color) -> void:
	for x in range(int(center.x - radius), int(center.x + radius) + 1):
		for y in range(int(center.y - radius), int(center.y + radius) + 1):
			if x >= 0 and x < image.get_width() and y >= 0 and y < image.get_height():
				if Vector2(x, y).distance_to(center) <= radius:
					image.set_pixel(x, y, color)
