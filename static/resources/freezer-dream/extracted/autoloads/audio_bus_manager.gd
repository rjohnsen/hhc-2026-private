## audio_bus_manager.gd — Manages audio bus volumes for Music, SFX, and Menu
extends Node

const MUSIC_BUS_NAME := "Music"
const SFX_BUS_NAME := "SFX"
const MENU_BUS_NAME := "Menu"
const MIN_VOLUME_DB := -40.0
const MAX_VOLUME_DB := 0.0
const MUTE_AT_MIN_EPSILON := 0.001

var _music_bus_idx: int = -1
var _sfx_bus_idx: int = -1
var _menu_bus_idx: int = -1
var _master_muted: bool = false

func _enter_tree() -> void:
	_setup_buses()

func _ready() -> void:
	_setup_buses()

func _setup_buses() -> void:
	_music_bus_idx = _ensure_bus(MUSIC_BUS_NAME)
	_sfx_bus_idx = _ensure_bus(SFX_BUS_NAME)
	_menu_bus_idx = _ensure_bus(MENU_BUS_NAME)

func _ensure_bus(bus_name: String) -> int:
	var bus_idx := AudioServer.get_bus_index(bus_name)
	if bus_idx < 0:
		bus_idx = AudioServer.get_bus_count()
		# add_bus() passes -1 to the web sample backend, which can reorder its buses.
		# Growing the layout keeps browser bus indices aligned with AudioServer.
		AudioServer.set_bus_count(bus_idx + 1)
		AudioServer.set_bus_name(bus_idx, bus_name)
	AudioServer.set_bus_send(bus_idx, "Master")
	return bus_idx

func _resolve_bus(bus_name: String, cached_idx: int) -> int:
	if cached_idx >= 0 and cached_idx < AudioServer.get_bus_count():
		if AudioServer.get_bus_name(cached_idx) == bus_name:
			return cached_idx
	return _ensure_bus(bus_name)

func set_master_volume(volume_db: float) -> void:
	volume_db = clamp(volume_db, MIN_VOLUME_DB, MAX_VOLUME_DB)
	AudioServer.set_bus_volume_db(0, volume_db)
	AudioServer.set_bus_mute(0, _master_muted or volume_db <= (MIN_VOLUME_DB + MUTE_AT_MIN_EPSILON))

func set_master_muted(muted: bool) -> void:
	_master_muted = muted
	for bus_idx in AudioServer.get_bus_count():
		var volume_db: float = AudioServer.get_bus_volume_db(bus_idx)
		var should_mute: bool = muted or volume_db <= (MIN_VOLUME_DB + MUTE_AT_MIN_EPSILON)
		AudioServer.set_bus_mute(bus_idx, should_mute)

func set_music_volume(volume_db: float) -> void:
	volume_db = clamp(volume_db, MIN_VOLUME_DB, MAX_VOLUME_DB)
	_music_bus_idx = _resolve_bus(MUSIC_BUS_NAME, _music_bus_idx)
	_apply_bus_volume(_music_bus_idx, volume_db)

func set_sfx_volume(volume_db: float) -> void:
	volume_db = clamp(volume_db, MIN_VOLUME_DB, MAX_VOLUME_DB)
	_sfx_bus_idx = _resolve_bus(SFX_BUS_NAME, _sfx_bus_idx)
	_apply_bus_volume(_sfx_bus_idx, volume_db)

func set_menu_volume(volume_db: float) -> void:
	volume_db = clamp(volume_db, MIN_VOLUME_DB, MAX_VOLUME_DB)
	_menu_bus_idx = _resolve_bus(MENU_BUS_NAME, _menu_bus_idx)
	_apply_bus_volume(_menu_bus_idx, volume_db)

func _apply_bus_volume(bus_idx: int, volume_db: float) -> void:
	if bus_idx < 0:
		return
	var should_mute := _master_muted or volume_db <= (MIN_VOLUME_DB + MUTE_AT_MIN_EPSILON)
	AudioServer.set_bus_mute(bus_idx, should_mute)
	AudioServer.set_bus_volume_db(bus_idx, volume_db)

func get_master_volume() -> float:
	return AudioServer.get_bus_volume_db(0)

func get_music_volume() -> float:
	_music_bus_idx = _resolve_bus(MUSIC_BUS_NAME, _music_bus_idx)
	return AudioServer.get_bus_volume_db(_music_bus_idx)

func get_sfx_volume() -> float:
	_sfx_bus_idx = _resolve_bus(SFX_BUS_NAME, _sfx_bus_idx)
	return AudioServer.get_bus_volume_db(_sfx_bus_idx)

func get_menu_volume() -> float:
	_menu_bus_idx = _resolve_bus(MENU_BUS_NAME, _menu_bus_idx)
	return AudioServer.get_bus_volume_db(_menu_bus_idx)

func get_music_bus_index() -> int:
	return _music_bus_idx

func get_sfx_bus_index() -> int:
	return _sfx_bus_idx

func get_menu_bus_index() -> int:
	return _menu_bus_idx
