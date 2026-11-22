extends Node

enum SaveFormat { UNKNOWN, HHZ_BINARY, LEGACY_JSON, TRUNCATED }

const SAVE_FILTER := "*.hhz ; Save Files"
const DEFAULT_SAVE_FILE_NAME := "save.hhz"
const WEB_INPUT_ELEMENT_ID := "hhz-save-file-input"
const SAVE_SCHEMA_VERSION := 1
const BACKUP_DIR := "user://save_backups"
const MAX_BACKUPS := 5
const _BACKUP_PREFIX := "autosave-"
const _BACKUP_EXTENSION := ".hhz"
const _MAX_FILE_NAME_LENGTH := 48

## Binary save format (base64 text on disk):
##   Header: HHZ\x01 (magic) + 1-byte schema version + 4-byte LE payload length
##   Payload: zlib-compressed JSON
##   Trailer: 64-byte hex HMAC-SHA256 signature over payload bytes
var _SAVE_MAGIC := PackedByteArray([0x48, 0x48, 0x5A, 0x01])  # HHZ\x01
const _HEADER_SIZE := 9   # 4 magic + 1 version + 4 length
const _SIG_SIZE := 64     # hex-encoded HMAC-SHA256

var last_load_error := ""
var _crc_table := PackedInt64Array()

var _web_load_success_handler: Callable = Callable()
var _web_load_error_handler: Callable = Callable()
var _web_load_success_callback = null
var _web_load_error_callback = null
var _web_load_cancel_callback = null


func prompt_save_text(parent_node: Node, text: String, default_file_name: String = DEFAULT_SAVE_FILE_NAME, on_result: Callable = Callable()) -> void:
	if OS.get_name() == "Web":
		_download_text_web(text, default_file_name, on_result)
		return

	var dialog := FileDialog.new()
	dialog.file_mode = FileDialog.FILE_MODE_SAVE_FILE
	dialog.filters = [SAVE_FILTER]
	dialog.title = "Save Progress"
	dialog.access = FileDialog.ACCESS_FILESYSTEM
	dialog.size = Vector2i(600, 400)
	dialog.file_selected.connect(func(path: String):
		var file := FileAccess.open(path, FileAccess.WRITE)
		if file == null:
			push_warning("SaveFileManager: could not save file '%s'" % path)
			_emit_save_result(on_result, false)
		else:
			file.store_string(text)
			file.close()
			_emit_save_result(on_result, true)
		dialog.queue_free()
	)
	dialog.canceled.connect(func():
		_emit_save_result(on_result, false)
		dialog.queue_free()
	)
	parent_node.add_child(dialog)
	dialog.popup_centered()


func prompt_load_text(parent_node: Node, on_loaded: Callable, on_error: Callable = Callable()) -> void:
	if OS.get_name() == "Web":
		_prompt_load_text_web(on_loaded, on_error)
		return

	var dialog := FileDialog.new()
	dialog.file_mode = FileDialog.FILE_MODE_OPEN_FILE
	dialog.filters = [SAVE_FILTER]
	dialog.title = "Load Save File"
	dialog.access = FileDialog.ACCESS_FILESYSTEM
	dialog.size = Vector2i(600, 400)
	dialog.file_selected.connect(func(path: String):
		var file := FileAccess.open(path, FileAccess.READ)
		if file == null:
			_emit_load_error(on_error, "Could not open save file.")
		else:
			var text := file.get_as_text().strip_edges()
			file.close()
			if on_loaded.is_valid():
				on_loaded.call(text)
		dialog.queue_free()
	)
	dialog.canceled.connect(func(): dialog.queue_free())
	parent_node.add_child(dialog)
	dialog.popup_centered()


# ── Save summaries ─────────────────────────────────────────────────────────
## Short, display-ready facts about a decoded save, for load confirmations.
func describe_save(data: Dictionary) -> Dictionary:
	var mode := String(data.get("saved_game_mode", "menu"))
	var unlocked: Array = data.get("unlocked_character_keys", [])
	var history: Array = data.get("run_match_history", [])
	var player_state: Dictionary = data.get("player_character_state", {})
	return {
		"mode": mode,
		"in_run": mode != "menu" and not player_state.is_empty(),
		"fighter": String(data.get("player_character_id", "")),
		"total_wins": int(data.get("total_wins", 0)),
		"unlocked_count": unlocked.size(),
		"matches_this_run": history.size(),
		"final_fight": bool(data.get("is_final_fight", false)),
	}


func format_save_summary(data: Dictionary) -> String:
	var summary := describe_save(data)
	var parts: Array[String] = []
	if summary.in_run and summary.fighter != "":
		parts.append("%s run in progress" % String(summary.fighter).capitalize())
	parts.append("%d wins" % summary.total_wins)
	parts.append("%d fighters unlocked" % summary.unlocked_count)
	if summary.final_fight:
		parts.append("final fight")
	return " - ".join(parts)


# ── File names ─────────────────────────────────────────────────────────────
func suggest_save_file_name(fighter_id: String = "") -> String:
	var stamp := Time.get_datetime_string_from_system(false, true).replace(":", "").replace(" ", "-")
	var base := "hhz-%s" % stamp if fighter_id.strip_edges() == "" else "hhz-%s-%s" % [fighter_id, stamp]
	return sanitize_file_name(base) + _BACKUP_EXTENSION


func sanitize_file_name(raw_name: String) -> String:
	var cleaned := ""
	for character in raw_name.strip_edges().to_lower():
		if character in "abcdefghijklmnopqrstuvwxyz0123456789-_":
			cleaned += character
		elif character == " " or character == ".":
			cleaned += "-"
	while cleaned.contains("--"):
		cleaned = cleaned.replace("--", "-")
	cleaned = cleaned.trim_prefix("-").trim_suffix("-")
	if cleaned == "":
		cleaned = DEFAULT_SAVE_FILE_NAME.get_basename()
	return cleaned.left(_MAX_FILE_NAME_LENGTH)


# ── Local backups (desktop builds) ─────────────────────────────────────────
## Keeps a small ring of recent saves so a bad overwrite can be recovered.
func write_backup(text: String) -> String:
	if OS.get_name() == "Web" or text.strip_edges() == "":
		return ""
	if DirAccess.make_dir_recursive_absolute(BACKUP_DIR) != OK:
		push_warning("SaveFileManager: could not create backup folder")
		return ""
	var checksum := "%08x" % _crc32(text.to_utf8_buffer())
	var path := BACKUP_DIR.path_join("%s%d-%s%s" % [_BACKUP_PREFIX, Time.get_unix_time_from_system(), checksum, _BACKUP_EXTENSION])
	var file := FileAccess.open(path, FileAccess.WRITE)
	if file == null:
		push_warning("SaveFileManager: could not write backup '%s'" % path)
		return ""
	file.store_string(text)
	file.close()
	_prune_backups()
	return path


func list_backups() -> Array[String]:
	var backups: Array[String] = []
	var dir := DirAccess.open(BACKUP_DIR)
	if dir == null:
		return backups
	for file_name in dir.get_files():
		if file_name.begins_with(_BACKUP_PREFIX) and file_name.ends_with(_BACKUP_EXTENSION):
			backups.append(BACKUP_DIR.path_join(file_name))
	backups.sort()
	backups.reverse()  # Newest first: names start with the Unix time.
	return backups


func verify_backup(path: String) -> bool:
	var parts := path.get_file().get_basename().trim_prefix(_BACKUP_PREFIX).split("-")
	if parts.size() != 2 or not FileAccess.file_exists(path):
		return false
	var text := FileAccess.get_file_as_string(path)
	return "%08x" % _crc32(text.to_utf8_buffer()) == parts[1]


func _prune_backups() -> void:
	var backups := list_backups()
	for index in range(MAX_BACKUPS, backups.size()):
		DirAccess.remove_absolute(backups[index])


func _crc32(data: PackedByteArray) -> int:
	if _crc_table.is_empty():
		_crc_table.resize(256)
		for n in 256:
			var c := n
			for _bit in 8:
				c = (0xEDB88320 ^ (c >> 1)) if (c & 1) == 1 else (c >> 1)
			_crc_table[n] = c
	var crc := 0xFFFFFFFF
	for byte in data:
		crc = _crc_table[(crc ^ byte) & 0xFF] ^ (crc >> 8)
	return crc ^ 0xFFFFFFFF


# ── Format detection ───────────────────────────────────────────────────────
func detect_save_format(encoded: String) -> SaveFormat:
	var text := encoded.strip_edges()
	if text.begins_with("{"):
		return SaveFormat.LEGACY_JSON
	var blob := Marshalls.base64_to_raw(text)
	if blob.size() < 4:
		return SaveFormat.UNKNOWN
	for i in 4:
		if blob[i] != _SAVE_MAGIC[i]:
			return SaveFormat.UNKNOWN
	if blob.size() < _HEADER_SIZE + _SIG_SIZE:
		return SaveFormat.TRUNCATED
	return SaveFormat.HHZ_BINARY


func _format_error_message(format: SaveFormat) -> String:
	match format:
		SaveFormat.LEGACY_JSON:
			return "This save is from an older version of the game and cannot be loaded."
		SaveFormat.TRUNCATED:
			return "This save file is incomplete. Try exporting it again."
		_:
			return "This is not an HHZ save file."


# ── Encoding ───────────────────────────────────────────────────────────────
func encode_save(data: Dictionary) -> String:
	var json_str := JSON.stringify(data)
	var json_bytes := json_str.to_utf8_buffer()
	var payload := json_bytes.compress(FileAccess.COMPRESSION_DEFLATE)
	var sig_hex := _hmac_sha256_hex(payload, _SIGNING_KEY)
	var header := PackedByteArray()
	header.append_array(_SAVE_MAGIC)
	header.append(SAVE_SCHEMA_VERSION)
	var len_bytes := PackedByteArray()
	len_bytes.resize(4)
	len_bytes.encode_u32(0, payload.size())
	header.append_array(len_bytes)
	var blob := PackedByteArray()
	blob.append_array(header)
	blob.append_array(payload)
	blob.append_array(sig_hex.to_utf8_buffer())
	return Marshalls.raw_to_base64(blob)


## Returns the save Dictionary, or null when the text is not a valid save
## (last_load_error then says why).
func decode_save(encoded: String) -> Variant:
	last_load_error = ""
	var format := detect_save_format(encoded)
	if format != SaveFormat.HHZ_BINARY:
		return _reject(_format_error_message(format), "unsupported save format")
	var blob := Marshalls.base64_to_raw(encoded.strip_edges())
	var _schema_ver := blob[4]
	var payload_len := blob.decode_u32(5)
	if payload_len <= 0 or _HEADER_SIZE + payload_len + _SIG_SIZE != blob.size():
		return _reject("This save file is damaged.", "payload length mismatch")
	var payload := blob.slice(_HEADER_SIZE, _HEADER_SIZE + payload_len)
	var sig_bytes := blob.slice(_HEADER_SIZE + payload_len)
	var sig_received := sig_bytes.get_string_from_utf8()
	var sig_expected := _hmac_sha256_hex(payload, _SIGNING_KEY)
	if sig_received != sig_expected:
		return _reject("This save file is damaged.", "invalid signature")
	var json_bytes := payload.decompress_dynamic(-1, FileAccess.COMPRESSION_DEFLATE)
	if json_bytes.is_empty():
		return _reject("This save file is damaged.", "zlib decompression failed")
	var text := json_bytes.get_string_from_utf8()
	var json := JSON.new()
	var parse_err := json.parse(text)
	if parse_err != OK:
		return _reject("This save file is damaged.", "invalid save JSON (line %d): %s" % [json.get_error_line(), json.get_error_message()])
	var result: Variant = json.data
	if result == null or not (result is Dictionary):
		return _reject("This save file is damaged.", "invalid save JSON")
	return result


func _reject(player_message: String, detail: String) -> Variant:
	last_load_error = player_message
	push_warning("SaveFileManager: %s" % detail)
	return null


const _SIGNING_KEY := "SaNtA-sNoWbAlL-jAcK-fRoSt-2026!"

func _hmac_sha256_hex(data: PackedByteArray, key_str: String) -> String:
	var key_bytes := key_str.to_utf8_buffer()
	var block_size := 64
	if key_bytes.size() > block_size:
		var ctx := HashingContext.new()
		ctx.start(HashingContext.HASH_SHA256)
		ctx.update(key_bytes)
		key_bytes = ctx.finish()
	if key_bytes.size() < block_size:
		var padded := PackedByteArray()
		padded.resize(block_size)
		padded.fill(0)
		for i in key_bytes.size():
			padded[i] = key_bytes[i]
		key_bytes = padded
	var o_key_pad := PackedByteArray()
	o_key_pad.resize(block_size)
	var i_key_pad := PackedByteArray()
	i_key_pad.resize(block_size)
	for i in block_size:
		o_key_pad[i] = key_bytes[i] ^ 0x5c
		i_key_pad[i] = key_bytes[i] ^ 0x36
	var inner := HashingContext.new()
	inner.start(HashingContext.HASH_SHA256)
	inner.update(i_key_pad)
	inner.update(data)
	var inner_hash := inner.finish()
	var outer := HashingContext.new()
	outer.start(HashingContext.HASH_SHA256)
	outer.update(o_key_pad)
	outer.update(inner_hash)
	var hmac := outer.finish()
	return hmac.hex_encode()


# ── Web file bridge ────────────────────────────────────────────────────────
func _download_text_web(text: String, default_file_name: String, on_result: Callable = Callable()) -> void:
	var js_text := JSON.stringify(text)
	var js_file_name := JSON.stringify(default_file_name)
	var result: Variant = JavaScriptBridge.eval(
		"""
		(function () {
			try {
				const text = %s;
				const fileName = %s;
				const blob = new Blob([text], { type: 'application/octet-stream' });
				const url = window.URL.createObjectURL(blob);
				const link = document.createElement('a');
				link.href = url;
				link.download = fileName;
				link.style.display = 'none';
				document.body.appendChild(link);
				link.click();
				link.remove();
				window.URL.revokeObjectURL(url);
				return true;
			} catch (_err) {
				return false;
			}
		})();
		""" % [js_text, js_file_name]
	)
	_emit_save_result(on_result, bool(result))


func _prompt_load_text_web(on_loaded: Callable, on_error: Callable) -> void:
	_cleanup_web_load_bridge()
	_web_load_success_handler = on_loaded
	_web_load_error_handler = on_error
	_web_load_success_callback = JavaScriptBridge.create_callback(_on_web_load_success)
	_web_load_error_callback = JavaScriptBridge.create_callback(_on_web_load_error)
	_web_load_cancel_callback = JavaScriptBridge.create_callback(_on_web_load_cancel)

	var window = JavaScriptBridge.get_interface("window")
	window.__hhzSaveLoadSuccess = _web_load_success_callback
	window.__hhzSaveLoadError = _web_load_error_callback
	window.__hhzSaveLoadCancel = _web_load_cancel_callback

	JavaScriptBridge.eval(
		"""
		(function () {
			const finishDialog = window.__hhzFullscreen
				? window.__hhzFullscreen.beginFileDialog() : function () {};
			const prior = document.getElementById('%s');
			if (prior) {
				prior.remove();
			}

			const input = document.createElement('input');
			input.id = '%s';
			input.type = 'file';
			input.accept = '.hhz,.txt';
			input.style.display = 'none';

			input.addEventListener('change', function (event) {
				finishDialog();
				const file = event.target.files && event.target.files[0];
				if (!file) {
					if (window.__hhzSaveLoadError) {
						window.__hhzSaveLoadError('No save file selected.');
					}
					input.remove();
					return;
				}

				const reader = new FileReader();
				reader.onload = function () {
					if (window.__hhzSaveLoadSuccess) {
						window.__hhzSaveLoadSuccess(String(reader.result || ''));
					}
					input.remove();
				};
				reader.onerror = function () {
					if (window.__hhzSaveLoadError) {
						window.__hhzSaveLoadError('Could not read the selected save file.');
					}
					input.remove();
				};
				reader.readAsText(file);
			}, { once: true });

			input.addEventListener('cancel', function () {
				finishDialog();
				if (window.__hhzSaveLoadCancel) window.__hhzSaveLoadCancel();
				input.remove();
			}, { once: true });
			// Keep the picker inside the fullscreen subtree.
			const host = document.fullscreenElement || document.webkitFullscreenElement || document.body;
			host.appendChild(input);
			try {
				input.click();
			} catch (_) {
				finishDialog();
				if (window.__hhzSaveLoadError) window.__hhzSaveLoadError('Could not open the save file picker.');
				input.remove();
			}
		})();
		""" % [WEB_INPUT_ELEMENT_ID, WEB_INPUT_ELEMENT_ID]
	)


func _on_web_load_success(args) -> void:
	var text := ""
	if args is Array and not args.is_empty():
		text = String(args[0])
	var on_loaded := _web_load_success_handler
	_cleanup_web_load_bridge()
	if on_loaded.is_valid():
		on_loaded.call(text.strip_edges())


func _on_web_load_error(args) -> void:
	var message := "Could not read the selected save file."
	if args is Array and not args.is_empty():
		message = String(args[0])
	_emit_load_error(_web_load_error_handler, message)
	_cleanup_web_load_bridge()


func _on_web_load_cancel(_args) -> void:
	_cleanup_web_load_bridge()


func _cleanup_web_load_bridge() -> void:
	if OS.get_name() != "Web":
		return
	JavaScriptBridge.eval(
		"""
		(function () {
			const input = document.getElementById('%s');
			if (input) {
				input.remove();
			}
			window.__hhzSaveLoadSuccess = null;
			window.__hhzSaveLoadError = null;
			window.__hhzSaveLoadCancel = null;
		})();
		""" % WEB_INPUT_ELEMENT_ID
	)
	_web_load_success_handler = Callable()
	_web_load_error_handler = Callable()
	_web_load_success_callback = null
	_web_load_error_callback = null
	_web_load_cancel_callback = null


func _emit_load_error(on_error: Callable, message: String) -> void:
	if on_error.is_valid():
		on_error.call(message)
		return
	push_warning("SaveFileManager: %s" % message)


func _emit_save_result(on_result: Callable, success: bool) -> void:
	if on_result.is_valid():
		on_result.call(success)
