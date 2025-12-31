extends Node

## Network manager - handles WebSocket connection to game server

signal connected
signal disconnected
signal welcome_received(my_player_id: String)
signal player_joined(id: String, pos: Vector2, color: Color)
signal player_left(id: String)
signal game_state_received(state: Dictionary)
signal player_died(id: String, food_drops: Array)

# WebSocket
var socket: WebSocketPeer = WebSocketPeer.new()
var server_url: String = ""
var is_connected: bool = false
var connection_pending: bool = false
var has_joined: bool = false
var reconnect_timer: float = 0.0
var reconnect_delay: float = 3.0

# Auth
var auth_token: String = ""
var player_id: String = ""

# State sending
var send_timer: float = 0.0
var send_rate: float = 1.0 / 20.0  # 20 updates per second

# JavaScript bridge for web builds
var js_bridge_available: bool = false


func _ready() -> void:
	# Check if running in browser
	if OS.has_feature("web"):
		js_bridge_available = true
		_setup_js_bridge()
	else:
		# Auto-connect in editor/desktop mode for development
		print("Running in editor mode - auto-connecting to local server")
		call_deferred("_auto_connect_dev")


func _process(delta: float) -> void:
	# Reconnection logic when disconnected
	if not is_connected and not connection_pending:
		if server_url != "" and reconnect_timer > 0:
			reconnect_timer -= delta
			if reconnect_timer <= 0:
				connect_to_server(server_url)
		return
	
	# Poll WebSocket
	socket.poll()
	var state = socket.get_ready_state()
	
	match state:
		WebSocketPeer.STATE_CONNECTING:
			pass  # Wait for connection
		
		WebSocketPeer.STATE_OPEN:
			if not is_connected:
				# Just connected!
				is_connected = true
				connection_pending = false
				print("WebSocket connected!")
				connected.emit()
				# Send join message with auth token
				_send_join_message()
			
			# Process incoming messages
			while socket.get_available_packet_count() > 0:
				var packet = socket.get_packet()
				_handle_message(packet.get_string_from_utf8())
			
			# Send state updates
			send_timer += delta
			if send_timer >= send_rate:
				send_timer = 0.0
				_send_player_state()
		
		WebSocketPeer.STATE_CLOSING:
			pass
		
		WebSocketPeer.STATE_CLOSED:
			if is_connected or connection_pending:
				var code = socket.get_close_code()
				print("WebSocket closed with code: ", code)
				is_connected = false
				connection_pending = false
				has_joined = false
				disconnected.emit()
				reconnect_timer = reconnect_delay


func _setup_js_bridge() -> void:
	# This will be called from JavaScript when auth token is available
	if js_bridge_available:
		var js_code = """
		window.GodotGameBridge = {
			setAuthToken: function(token) {
				if (window.godotSetAuthToken) {
					window.godotSetAuthToken(token);
				}
			},
			setServerUrl: function(url) {
				if (window.godotSetServerUrl) {
					window.godotSetServerUrl(url);
				}
			}
		};
		"""
		JavaScriptBridge.eval(js_code)
		
		# Create callback for JavaScript to call
		var callback = JavaScriptBridge.create_callback(_on_js_auth_token)
		JavaScriptBridge.get_interface("window").godotSetAuthToken = callback
		
		var url_callback = JavaScriptBridge.create_callback(_on_js_server_url)
		JavaScriptBridge.get_interface("window").godotSetServerUrl = url_callback


func _on_js_auth_token(args: Array) -> void:
	if args.size() > 0:
		auth_token = str(args[0])
		print("Received auth token from JavaScript")
		# Auto-connect if we have server URL
		if server_url != "":
			connect_to_server(server_url)


func _on_js_server_url(args: Array) -> void:
	if args.size() > 0:
		server_url = str(args[0])
		print("Received server URL: ", server_url)
		# Auto-connect if we have auth token
		if auth_token != "":
			connect_to_server(server_url)


func connect_to_server(url: String) -> void:
	server_url = url
	print("Connecting to server: ", url)
	
	# Reset state
	is_connected = false
	has_joined = false
	
	# Set headers before connecting (Godot 4.5+ API)
	if auth_token != "":
		socket.handshake_headers = PackedStringArray(["Authorization: Bearer " + auth_token])
	
	# For secure connections, pass TLS options; for ws:// pass null
	var tls_options: TLSOptions = null
	if url.begins_with("wss://"):
		tls_options = TLSOptions.client()
	
	var err = socket.connect_to_url(url, tls_options)
	if err != OK:
		print("Failed to connect: ", err)
		reconnect_timer = reconnect_delay
		connection_pending = false
		return
	
	connection_pending = true
	print("Connection pending...")


func disconnect_from_server() -> void:
	if is_connected:
		socket.close()
		is_connected = false
		disconnected.emit()


func _handle_message(message: String) -> void:
	var json = JSON.new()
	var error = json.parse(message)
	if error != OK:
		print("Failed to parse message: ", message)
		return
	
	var data = json.data
	if not data is Dictionary:
		return
	
	var msg_type = data.get("type", "")
	
	match msg_type:
		"welcome":
			player_id = data.get("playerId", "")
			print("Connected as player: ", player_id)
			welcome_received.emit(player_id)
		
		"player:joined":
			var pos = Vector2(data.get("x", 0), data.get("y", 0))
			var color = Color.from_hsv(data.get("hue", 0.5), 0.7, 0.9)
			player_joined.emit(data.get("id", ""), pos, color)
		
		"player:left":
			player_left.emit(data.get("id", ""))
		
		"game:state":
			game_state_received.emit(data)
		
		"player:died":
			var drops = data.get("foodDrops", [])
			player_died.emit(data.get("id", ""), drops)
		
		"error":
			print("Server error: ", data.get("message", "Unknown error"))


func _send_message(data: Dictionary) -> void:
	if not is_connected:
		return
	
	var message = JSON.stringify(data)
	socket.send_text(message)


func _send_join_message() -> void:
	if has_joined:
		return
	
	print("Sending join message with token: ", auth_token.substr(0, 20) + "...")
	_send_message({
		"type": "player:join",
		"token": auth_token
	})
	has_joined = true


func _send_player_state() -> void:
	var main = get_parent()
	if main and main.local_player and is_instance_valid(main.local_player):
		var player = main.local_player
		_send_message({
			"type": "player:input",
			"x": player.position.x,
			"y": player.position.y,
			"dx": player.direction.x,
			"dy": player.direction.y,
			"boosting": player.is_boosting,
			"segments": player.segments.size()
		})


func send_player_spawn(pos: Vector2, color: Color) -> void:
	_send_message({
		"type": "player:spawn",
		"x": pos.x,
		"y": pos.y,
		"hue": color.h
	})


func send_food_eaten(food_id: String) -> void:
	_send_message({
		"type": "food:eaten",
		"foodId": food_id
	})


func send_player_died() -> void:
	_send_message({
		"type": "player:died"
	})


# For testing without web - can be called from editor
func debug_connect(url: String, token: String = "") -> void:
	auth_token = token
	connect_to_server(url)


# Auto-connect for development (editor mode)
func _auto_connect_dev() -> void:
	# Use a guest token for dev mode
	auth_token = "dev_guest_" + str(randi())
	connect_to_server("ws://localhost:3001/ws")
