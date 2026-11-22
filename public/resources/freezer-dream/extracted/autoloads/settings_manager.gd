## settings_manager.gd — Manages game settings (volumes, etc.)
extends Node

const DEFAULT_MASTER_VOLUME_DB := 0.0
const DEFAULT_MASTER_MUTED := false
const DEFAULT_MUSIC_VOLUME_DB := -6.060606
const DEFAULT_SFX_VOLUME_DB := 0.0
const DEFAULT_MENU_VOLUME_DB := 0.0
const DEFAULT_FULLSCREEN_ENABLED := false
# One browser fullscreen owner, independent of game mode, saves and scenes.
# Keep this inline so the public state-manager pack remains self-contained.
const WEB_FULLSCREEN_BRIDGE := """
(function () {
	if (window.__hhzFullscreen) return;
	const active = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement);
	let restoreOnInput = false;
	let requesting = false;
	function enter() {
		if (active() || requesting) return;
		const root = document.documentElement;
		const request = root.requestFullscreen || root.webkitRequestFullscreen;
		if (!request) return;
		requesting = true;
		try {
			Promise.resolve(request.call(root)).then(() => {
				requesting = false;
				if (active()) restoreOnInput = false;
			}, () => { requesting = false; });
		} catch (_) {
			requesting = false;
		}
	}
	function restoreFromInput(event) {
		if (!event.isTrusted) return;
		if (event.type === 'keydown' && (event.key === 'Escape' || event.key === 'F11')) {
			restoreOnInput = false;
			return;
		}
		if (restoreOnInput) {
			// A picker can report cancel/change before fullscreenchange arrives.
			// Clear the pending check when the player next interacts with the game.
			restoreOnInput = false;
			enter();
		}
	}
	document.addEventListener('pointerdown', restoreFromInput, true);
	document.addEventListener('touchend', restoreFromInput, true);
	document.addEventListener('keydown', restoreFromInput, true);
	window.__hhzFullscreen = {
		setEnabled(enabled) {
			restoreOnInput = false;
			if (enabled) {
				enter();
			} else if (active()) {
				const exit = document.exitFullscreen || document.webkitExitFullscreen;
				if (exit) {
					try { Promise.resolve(exit.call(document)).catch(() => {}); } catch (_) {}
				}
			}
		},
		beginFileDialog() {
			const wasActive = active();
			return function finishFileDialog() {
				restoreOnInput = wasActive;
				if (wasActive && !active()) {
					// Some browsers leave fullscreen for their native file picker.
					// Try now, then use the next real input if activation is required.
					enter();
				}
			};
		}
	};
})();
"""
const SESSION_POLICY_CHALLENGE := "challenge"
const SESSION_POLICY_CASUAL_PLAY := "casual_play"
const DEFAULT_SESSION_POLICY := SESSION_POLICY_CHALLENGE
const AI_DIFFICULTIES := ["relaxed", "balanced", "tactical"]
const AI_DIFFICULTY_NAMES := ["Relaxed", "Balanced", "Tactical"]
const AI_DIFFICULTY_DESCRIPTIONS := [
	"A forgiving opponent while you learn.",
	"Tactical opponents with room for mistakes.",
	"The intended tactical experience.",
]
const DEFAULT_AI_DIFFICULTY := "tactical"
const AI_SETTINGS_PATH := "user://ai_settings.cfg"
var ai_difficulty: String = DEFAULT_AI_DIFFICULTY

var master_volume_db: float = DEFAULT_MASTER_VOLUME_DB:
	set(value):
		master_volume_db = value
		AudioBusManager.set_master_volume(value)

var master_muted: bool = DEFAULT_MASTER_MUTED:
	set(value):
		master_muted = value
		AudioBusManager.set_master_muted(value)

var music_volume_db: float = DEFAULT_MUSIC_VOLUME_DB:
	set(value):
		music_volume_db = value
		AudioBusManager.set_music_volume(value)

var sfx_volume_db: float = DEFAULT_SFX_VOLUME_DB:
	set(value):
		sfx_volume_db = value
		AudioBusManager.set_sfx_volume(value)

var menu_volume_db: float = DEFAULT_MENU_VOLUME_DB:
	set(value):
		menu_volume_db = value
		AudioBusManager.set_menu_volume(value)

var fullscreen_enabled: bool = DEFAULT_FULLSCREEN_ENABLED
var session_policy: String = DEFAULT_SESSION_POLICY

func _ready() -> void:
	_load_ai_difficulty()
	# Load settings from GameState if they exist
	if GameState.has_meta("master_volume_db"):
		master_volume_db = GameState.get_meta("master_volume_db")
	else:
		master_volume_db = DEFAULT_MASTER_VOLUME_DB

	if GameState.has_meta("master_muted"):
		master_muted = bool(GameState.get_meta("master_muted"))
	else:
		master_muted = DEFAULT_MASTER_MUTED

	if GameState.has_meta("music_volume_db"):
		music_volume_db = GameState.get_meta("music_volume_db")
	else:
		music_volume_db = DEFAULT_MUSIC_VOLUME_DB
	
	if GameState.has_meta("sfx_volume_db"):
		sfx_volume_db = GameState.get_meta("sfx_volume_db")
	else:
		sfx_volume_db = DEFAULT_SFX_VOLUME_DB
	
	if GameState.has_meta("menu_volume_db"):
		menu_volume_db = GameState.get_meta("menu_volume_db")
	else:
		menu_volume_db = DEFAULT_MENU_VOLUME_DB

	if GameState.has_meta("fullscreen_enabled"):
		fullscreen_enabled = bool(GameState.get_meta("fullscreen_enabled"))
	else:
		fullscreen_enabled = DEFAULT_FULLSCREEN_ENABLED

	if GameState.has_meta("session_policy"):
		session_policy = _normalize_session_policy(String(GameState.get_meta("session_policy")))
	else:
		session_policy = DEFAULT_SESSION_POLICY

	if OS.get_name() == "Web":
		JavaScriptBridge.eval(WEB_FULLSCREEN_BRIDGE)
	_apply_fullscreen(false)
	fullscreen_enabled = is_fullscreen_active()

func _apply_fullscreen(from_user_action: bool = true) -> void:
	if OS.get_name() == "Web":
		if not from_user_action:
			# Browsers typically require user interaction for fullscreen requests.
			return
		# Do not also call DisplayServer here: it requests fullscreen on the
		# canvas and races the document request, consuming browser activation.
		JavaScriptBridge.eval("window.__hhzFullscreen.setEnabled(%s)" % ("true" if fullscreen_enabled else "false"))
		return

	if fullscreen_enabled:
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_FULLSCREEN)
	else:
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED)
		if get_window() != null:
			get_window().size = Vector2i(1920, 1080)

func is_fullscreen_active() -> bool:
	if OS.get_name() == "Web":
		# Use an explicit numeric bridge value, without depending on the web
		# template's Variant type for a JavaScript boolean.
		var v = JavaScriptBridge.eval("(document.fullscreenElement || document.webkitFullscreenElement) ? 1 : 0")
		return int(v) == 1

	var mode := DisplayServer.window_get_mode()
	return mode == DisplayServer.WINDOW_MODE_FULLSCREEN or mode == DisplayServer.WINDOW_MODE_EXCLUSIVE_FULLSCREEN

func sync_fullscreen_from_system(save: bool = false) -> void:
	fullscreen_enabled = is_fullscreen_active()
	if save:
		save_settings()

func set_fullscreen(enabled: bool, from_user_action: bool = true) -> void:
	fullscreen_enabled = enabled
	_apply_fullscreen(from_user_action)
	# Persist the actual resulting state (covers blocked/failed requests on web).
	if OS.get_name() != "Web":
		sync_fullscreen_from_system(false)
	save_settings()

func toggle_fullscreen(from_user_action: bool = true) -> void:
	set_fullscreen(not fullscreen_enabled, from_user_action)

func save_settings() -> void:
	_save_ai_difficulty()
	GameState.set_meta("master_volume_db", master_volume_db)
	GameState.set_meta("master_muted", master_muted)
	GameState.set_meta("music_volume_db", music_volume_db)
	GameState.set_meta("sfx_volume_db", sfx_volume_db)
	GameState.set_meta("menu_volume_db", menu_volume_db)
	GameState.set_meta("fullscreen_enabled", fullscreen_enabled)
	GameState.set_meta("session_policy", session_policy)

func reset_to_defaults() -> void:
	ai_difficulty = DEFAULT_AI_DIFFICULTY
	master_volume_db = DEFAULT_MASTER_VOLUME_DB
	master_muted = DEFAULT_MASTER_MUTED
	music_volume_db = DEFAULT_MUSIC_VOLUME_DB
	sfx_volume_db = DEFAULT_SFX_VOLUME_DB
	menu_volume_db = DEFAULT_MENU_VOLUME_DB
	fullscreen_enabled = DEFAULT_FULLSCREEN_ENABLED
	_apply_fullscreen(false)
	save_settings()

func toggle_master_muted() -> void:
	master_muted = not master_muted
	save_settings()


func set_ai_difficulty(value: String) -> void:
	ai_difficulty = normalize_ai_difficulty(value)
	_save_ai_difficulty()


func is_challenge_boss_difficulty_locked() -> bool:
	return session_policy == SESSION_POLICY_CHALLENGE and GameState.is_final_jack_boss_match()


func normalize_ai_difficulty(value: String) -> String:
	var normalized := value.strip_edges().to_lower()
	return normalized if normalized in AI_DIFFICULTIES else DEFAULT_AI_DIFFICULTY


func _load_ai_difficulty(path: String = AI_SETTINGS_PATH) -> void:
	var config := ConfigFile.new()
	ai_difficulty = DEFAULT_AI_DIFFICULTY
	if config.load(path) == OK:
		ai_difficulty = normalize_ai_difficulty(str(config.get_value("ai", "difficulty", DEFAULT_AI_DIFFICULTY)))


func _save_ai_difficulty(path: String = AI_SETTINGS_PATH) -> void:
	var config := ConfigFile.new()
	config.set_value("ai", "difficulty", ai_difficulty)
	var error := config.save(path)
	if error != OK:
		push_warning("Could not save AI difficulty: %s" % error_string(error))

func _normalize_session_policy(value: String) -> String:
	var normalized := value.strip_edges().to_lower()
	if normalized in [SESSION_POLICY_CHALLENGE, SESSION_POLICY_CASUAL_PLAY]:
		return normalized
	return DEFAULT_SESSION_POLICY

func set_session_policy(policy: String) -> void:
	session_policy = _normalize_session_policy(policy)
	save_settings()

func toggle_session_policy() -> void:
	if session_policy == SESSION_POLICY_CHALLENGE:
		set_session_policy(SESSION_POLICY_CASUAL_PLAY)
	else:
		set_session_policy(SESSION_POLICY_CHALLENGE)

func get_session_policy_display_name() -> String:
	if session_policy == SESSION_POLICY_CASUAL_PLAY:
		return "Casual Play"
	return "Challenge"
