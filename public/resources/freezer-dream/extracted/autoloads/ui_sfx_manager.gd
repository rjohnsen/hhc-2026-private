extends Node

const MENU_CLICK_SFX := preload("res://assets/audio/menu/menubuttons.ogg")
const CONFIRM_SFX := preload("res://assets/audio/menu/fighterconfirm.ogg")
const MENU_CLICK_DEBOUNCE_MS := 120
const MENU_ACTION_DELAY_SEC := 0.04

var _menu_player: AudioStreamPlayer
var _confirm_player: AudioStreamPlayer
var _last_menu_click_ms: int = -1000


func _ready() -> void:
	_menu_player = AudioStreamPlayer.new()
	_menu_player.name = "MenuClickSfxPlayer"
	_menu_player.bus = AudioBusManager.MENU_BUS_NAME
	_menu_player.volume_db = -6.0
	_menu_player.stream = MENU_CLICK_SFX
	add_child(_menu_player)

	_confirm_player = AudioStreamPlayer.new()
	_confirm_player.name = "FighterConfirmSfxPlayer"
	_confirm_player.bus = AudioBusManager.MENU_BUS_NAME
	_confirm_player.volume_db = -3.0
	_confirm_player.stream = CONFIRM_SFX
	add_child(_confirm_player)

	# Warm up once so the first real click is audible.
	_prime_player(_menu_player)
	_prime_player(_confirm_player)


func play_menu_click() -> bool:
	if _menu_player == null or _menu_player.stream == null:
		return false
	var now_ms := Time.get_ticks_msec()
	if now_ms - _last_menu_click_ms < MENU_CLICK_DEBOUNCE_MS:
		return false
	_last_menu_click_ms = now_ms
	_menu_player.play()
	return true


func play_confirm() -> bool:
	if _confirm_player == null or _confirm_player.stream == null:
		return false
	_confirm_player.play()
	return true


func play_menu_click_and_wait() -> void:
	var played := play_menu_click()
	if not played:
		return
	await get_tree().create_timer(MENU_ACTION_DELAY_SEC).timeout


func _prime_player(player: AudioStreamPlayer) -> void:
	if player == null or player.stream == null:
		return
	var original_db := player.volume_db
	player.volume_db = -80.0
	player.play()
	await get_tree().process_frame
	player.stop()
	player.volume_db = original_db