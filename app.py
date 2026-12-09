"""AirShare backend: serves the frontend, a small JSON API, and real-time chat (Flask-SocketIO)."""
import os
import re
import socket
import time
import uuid
from datetime import datetime, timezone
from io import BytesIO

import qrcode
from flask import Flask, abort, jsonify, render_template, request, send_file, send_from_directory
from flask_socketio import SocketIO, join_room

import db

# ---------------------------------------------------------------- settings
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("AIRSHARE_PORT", 5000))
MAX_UPLOAD_MB = int(os.environ.get("AIRSHARE_MAX_UPLOAD_MB", 500))
UPLOAD_DIR = os.path.join(BASE_DIR, "uploads")
ALLOWED_EXTENSIONS = ["pdf", "docx", "txt", "pptx", "xlsx", "csv", "jpg", "jpeg", "png", "gif", "mp4", "mov", "zip"]
DEVICE_TYPES = {"Laptop", "Desktop", "Smartphone", "Tablet", "Other"}
ID_RE = re.compile(r"^[a-f0-9]{32}$")
START_TIME = time.time()
OFFLINE_GRACE_SECONDS = 5  # page changes reconnect quickly; don't flicker "offline"

app = Flask(__name__, template_folder="frontend/pages", static_folder=None)
app.config["MAX_CONTENT_LENGTH"] = (MAX_UPLOAD_MB + 1) * 1024 * 1024
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0
app.config["TEMPLATES_AUTO_RELOAD"] = True  # edited HTML shows up without restarting
socketio = SocketIO(app, async_mode="threading")

# Frontend folders
CSS_FOLDER = os.path.join(BASE_DIR, "frontend", "css")
JS_FOLDER = os.path.join(BASE_DIR, "frontend", "js")
ASSETS_FOLDER = os.path.join(BASE_DIR, "frontend", "assets")

# Which sockets belong to which device (in memory; the database stores everything else)
sessions = {}       # device_id -> set of socket ids
sid_to_device = {}  # socket id -> device_id


# ---------------------------------------------------------------- helpers
def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def get_local_ip():
    """The laptop's address on the local network (the one other devices can reach)."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("192.0.2.1", 80))  # no data is sent; this just picks the right network card
        ip = s.getsockname()[0]
    except OSError:
        ip = "127.0.0.1"
    finally:
        s.close()
    return ip


def host_addresses():
    """Every address that means 'this laptop' (loopback, Wi-Fi/LAN IP, other adapters)."""
    addresses = {"127.0.0.1", "::1", get_local_ip()}
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None):
            addresses.add(info[4][0])
    except OSError:
        pass
    return addresses


def is_host_request():
    """A request is from the host if it comes from the laptop itself, whichever address it used."""
    remote = (request.remote_addr or "").replace("::ffff:", "")
    return remote.startswith("127.") or remote in host_addresses()


def server_url():
    return f"http://{get_local_ip()}:{PORT}"


def error(message, status=400):
    return jsonify({"error": message}), status


def room(device_id):
    return f"dev:{device_id}"


def clean_text(value, minimum, maximum, single_line=True):
    if not isinstance(value, str):
        return None
    value = re.sub(r"[\x00-\x08\x0b-\x1f\x7f]", "", value)
    value = " ".join(value.split()) if single_line else value.strip()
    return value if minimum <= len(value) <= maximum else None


def device_json(r):
    return {
        "id": r["id"], "user": r["user"], "name": r["name"], "type": r["type"], "avatar": r["avatar"],
        "ip": r["ip"], "host": bool(r["is_host"]), "online": bool(r["online"]), "last_seen": r["last_seen"],
        "first_seen": r["first_seen"],
    }


def current_device():
    """Find the calling device from its id (header for API calls, ?device= for downloads)."""
    device_id = request.headers.get("X-Device-Id") or request.args.get("device") or ""
    if not ID_RE.match(device_id):
        return None
    row = db.one("SELECT * FROM devices WHERE id = ?", (device_id,))
    if row:
        db.run("UPDATE devices SET last_seen = ? WHERE id = ?", (now_iso(), device_id))
    return row


def other_devices(me):
    return db.query("SELECT * FROM devices WHERE id != ? ORDER BY first_seen", (me["id"],))


MESSAGE_SQL = """
SELECT m.id, m.kind, m.sender_id, m.recipient_id, m.text, m.created, s.user AS sender_name,
       t.id AS file_id, t.original_name AS file_name, t.size AS file_size, t.deleted AS file_deleted
FROM messages m
JOIN devices s ON s.id = m.sender_id
LEFT JOIN transfers t ON t.id = m.file_id
"""


def message_json(r):
    file = None
    if r["file_id"]:
        file = {"id": r["file_id"], "name": r["file_name"], "size": r["file_size"], "available": not r["file_deleted"]}
    return {
        "id": r["id"], "kind": r["kind"], "from_id": r["sender_id"], "from_name": r["sender_name"],
        "to_id": r["recipient_id"], "text": r["text"], "file": file, "time": r["created"],
    }


def publish_message(msg):
    """Send a stored message to the people who should see it."""
    if msg["kind"] == "group":
        socketio.emit("message", msg)
    else:
        socketio.emit("message", msg, to=room(msg["from_id"]))
        socketio.emit("message", msg, to=room(msg["to_id"]))


def delivered_to_someone(sender_id, recipient_id):
    if recipient_id:
        return bool(db.one("SELECT 1 FROM devices WHERE id = ? AND online = 1", (recipient_id,)))
    return bool(db.one("SELECT 1 FROM devices WHERE id != ? AND online = 1", (sender_id,)))


@app.after_request
def security_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.errorhandler(413)
def too_large(_):
    return error(f"That file is larger than the {MAX_UPLOAD_MB} MB limit.", 413)


# ---------------------------------------------------------------- frontend pages and assets
@app.route("/")
def home():
    return render_template("index.html")


PAGES = ["index", "onboarding", "profile", "connect", "dashboard", "qr", "messages", "files", "devices", "history", "settings"]


@app.route("/<page>.html")
def pages(page):
    if page not in PAGES:
        return "Page not found", 404
    return render_template(f"{page}.html")


@app.route("/css/<path:filename>")
def css_files(filename):
    return send_from_directory(CSS_FOLDER, filename)


@app.route("/js/<path:filename>")
def js_files(filename):
    return send_from_directory(JS_FOLDER, filename)


@app.route("/assets/<path:filename>")
def asset_files(filename):
    return send_from_directory(ASSETS_FOLDER, filename)


# ---------------------------------------------------------------- network info and QR
@app.route("/api/ping")
def ping():
    return jsonify({"app": "airshare"})


@app.route("/api/network-info")
def network_info():
    ip = get_local_ip()
    return jsonify({
        "ip": ip,
        "port": PORT,
        "url": f"http://{ip}:{PORT}",
        "no_network": ip.startswith("127."),
        "hostname": socket.gethostname(),
        "is_host": is_host_request(),
        "max_upload_mb": MAX_UPLOAD_MB,
        "allowed_extensions": ALLOWED_EXTENSIONS,
    })


@app.route("/api/qr")
def generate_qr():
    if get_local_ip().startswith("127."):
        return error("No local network connection was found, so there is no address to share.", 503)
    image = qrcode.make(server_url())
    buffer = BytesIO()
    image.save(buffer)
    buffer.seek(0)
    return send_file(buffer, mimetype="image/png")


# ---------------------------------------------------------------- devices
@app.route("/api/devices/register", methods=["POST"])
def register_device():
    data = request.get_json(silent=True) or {}
    device_id = data.get("id", "")
    user = clean_text(data.get("user"), 2, 24)
    name = clean_text(data.get("name"), 2, 32)
    kind = data.get("type")
    avatar = data.get("avatar", 0)
    if not isinstance(device_id, str) or not ID_RE.match(device_id):
        return error("Invalid device id.")
    if not user or not name:
        return error("Display name (2-24 characters) and device name (2-32 characters) are required.")
    if kind not in DEVICE_TYPES:
        return error("Unknown device type.")
    if not isinstance(avatar, int) or isinstance(avatar, bool) or not 0 <= avatar <= 5:
        avatar = 0

    ip = (request.remote_addr or "").replace("::ffff:", "")
    is_host = 1 if is_host_request() else 0
    if is_host and ip.startswith("127."):
        ip = get_local_ip()  # show a real address, not loopback
    now = now_iso()
    if db.one("SELECT 1 FROM devices WHERE id = ?", (device_id,)):
        db.run("UPDATE devices SET user=?, name=?, type=?, avatar=?, ip=?, is_host=?, last_seen=? WHERE id=?",
               (user, name, kind, avatar, ip, is_host, now, device_id))
    else:
        db.run("INSERT INTO devices (id, user, name, type, avatar, ip, is_host, online, first_seen, last_seen) "
               "VALUES (?,?,?,?,?,?,?,0,?,?)", (device_id, user, name, kind, avatar, ip, is_host, now, now))
    socketio.emit("devices_changed", {})
    return jsonify(device_json(db.one("SELECT * FROM devices WHERE id = ?", (device_id,))))


@app.route("/api/devices")
def list_devices():
    if not current_device():
        return error("Register this device first.", 401)
    rows = db.query("SELECT * FROM devices ORDER BY is_host DESC, first_seen")
    return jsonify([device_json(r) for r in rows])


@app.route("/api/devices/<device_id>/disconnect", methods=["POST"])
def disconnect_device(device_id):
    me = current_device()
    if not me:
        return error("Register this device first.", 401)
    if not me["is_host"]:
        return error("Only the host can disconnect devices.", 403)
    target = db.one("SELECT * FROM devices WHERE id = ?", (device_id,)) if ID_RE.match(device_id) else None
    if not target:
        return error("Device not found.", 404)
    if target["is_host"]:
        return error("The host cannot be disconnected.", 400)
    db.run("UPDATE devices SET online = 0 WHERE id = ?", (device_id,))
    socketio.emit("kicked", {"reason": "The host disconnected this device."}, to=room(device_id))
    socketio.emit("devices_changed", {})
    return jsonify({"ok": True})


@app.route("/api/session/end", methods=["POST"])
def end_session():
    me = current_device()
    if not me:
        return error("Register this device first.", 401)
    if not me["is_host"]:
        return error("Only the host can end the session.", 403)
    db.run("UPDATE devices SET online = 0 WHERE is_host = 0")
    for row in db.query("SELECT id FROM devices WHERE is_host = 0"):
        socketio.emit("kicked", {"reason": "The host ended the session."}, to=room(row["id"]))
    socketio.emit("devices_changed", {})
    return jsonify({"ok": True})


# ---------------------------------------------------------------- dashboard data
@app.route("/api/stats")
def stats():
    me = current_device()
    if not me:
        return error("Register this device first.", 401)
    mid = me["id"]
    devices = db.one("SELECT COUNT(*) AS total, COALESCE(SUM(online), 0) AS online FROM devices")
    msgs = db.one("SELECT COUNT(*) AS n FROM messages WHERE kind = 'group' OR sender_id = ? OR recipient_id = ?", (mid, mid))
    private = db.one("SELECT COUNT(*) AS n FROM messages WHERE kind = 'private' AND (sender_id = ? OR recipient_id = ?)", (mid, mid))
    files = db.one("SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS bytes FROM transfers "
                   "WHERE status = 'ok' AND deleted = 0 AND (sender_id = ? OR recipient_id IS NULL OR recipient_id = ?)", (mid, mid))
    return jsonify({
        "devices_total": devices["total"], "devices_online": devices["online"],
        "messages_total": msgs["n"], "messages_private": private["n"],
        "files_total": files["n"], "files_bytes": files["bytes"],
        "uptime_seconds": int(time.time() - START_TIME),
        "started_at": datetime.fromtimestamp(START_TIME, timezone.utc).isoformat(timespec="seconds"),
    })


@app.route("/api/activity")
def activity():
    me = current_device()
    if not me:
        return error("Register this device first.", 401)
    mid = me["id"]
    items = []
    for d in db.query("SELECT * FROM devices WHERE id != ? ORDER BY first_seen DESC LIMIT 8", (mid,)):
        items.append({"icon": "smartphone", "title": "Device connected", "detail": f"{d['name']} joined the session", "time": d["first_seen"]})
    for m in db.query(MESSAGE_SQL + " WHERE m.kind = 'group' OR m.sender_id = ? OR m.recipient_id = ? ORDER BY m.id DESC LIMIT 8", (mid, mid)):
        mine = m["sender_id"] == mid
        what = m["file_name"] if m["file_id"] else m["text"]
        items.append({"icon": "send" if mine else "message", "title": "Message sent" if mine else "Message received",
                      "detail": (what or "")[:80] if mine else f"{m['sender_name']}: {(what or '')[:70]}", "time": m["created"]})
    sql = ("SELECT t.*, s.user AS sender_name, r.user AS recipient_name FROM transfers t JOIN devices s ON s.id = t.sender_id "
           "LEFT JOIN devices r ON r.id = t.recipient_id WHERE t.sender_id = ? OR t.recipient_id IS NULL OR t.recipient_id = ? "
           "ORDER BY t.id DESC LIMIT 8")
    for t in db.query(sql, (mid, mid)):
        if t["sender_id"] == mid:
            ok = t["status"] == "ok"
            items.append({"icon": "checkCircle" if ok else "alert", "title": "Transfer completed" if ok else "Transfer failed",
                          "detail": f"{t['original_name']} to {t['recipient_name'] or 'Everyone'}", "time": t["created"]})
        elif t["status"] == "ok":
            items.append({"icon": "download", "title": "File received", "detail": f"{t['original_name']} from {t['sender_name']}", "time": t["created"]})
    items.sort(key=lambda i: i["time"], reverse=True)
    return jsonify(items[:8])


# ---------------------------------------------------------------- messages
@app.route("/api/conversations")
def conversations():
    me = current_device()
    if not me:
        return error("Register this device first.", 401)
    mid = me["id"]
    everyone = db.query("SELECT id, user FROM devices ORDER BY first_seen")
    last_group = db.one(MESSAGE_SQL + " WHERE m.kind = 'group' ORDER BY m.id DESC LIMIT 1")
    result = [{"id": "group", "type": "group", "name": "Everyone",
               "members": [{"id": d["id"], "user": d["user"]} for d in everyone],
               "last": message_json(last_group) if last_group else None}]
    for d in other_devices(me):
        last = db.one(MESSAGE_SQL + " WHERE m.kind = 'private' AND ((m.sender_id = ? AND m.recipient_id = ?) OR (m.sender_id = ? AND m.recipient_id = ?)) "
                      "ORDER BY m.id DESC LIMIT 1", (mid, d["id"], d["id"], mid))
        result.append({"id": d["id"], "type": "private", "name": d["user"], "device": d["name"], "online": bool(d["online"]),
                       "members": [{"id": mid, "user": "You"}, {"id": d["id"], "user": d["user"]}],
                       "last": message_json(last) if last else None})
    return jsonify(result)


@app.route("/api/messages")
def list_messages():
    me = current_device()
    if not me:
        return error("Register this device first.", 401)
    other = request.args.get("with", "group")
    if other == "group":
        rows = db.query(MESSAGE_SQL + " WHERE m.kind = 'group' ORDER BY m.id DESC LIMIT 200")
    elif ID_RE.match(other):
        rows = db.query(MESSAGE_SQL + " WHERE m.kind = 'private' AND ((m.sender_id = ? AND m.recipient_id = ?) OR (m.sender_id = ? AND m.recipient_id = ?)) "
                        "ORDER BY m.id DESC LIMIT 200", (me["id"], other, other, me["id"]))
    else:
        return error("Unknown conversation.")
    return jsonify([message_json(r) for r in reversed(rows)])


# ---------------------------------------------------------------- files
def clean_filename(name):
    name = os.path.basename((name or "").replace("\\", "/"))
    name = re.sub(r'[\x00-\x1f<>:"/\\|?*]', "_", name).strip(" .")
    return name[:120]


def looks_valid(path, ext):
    """Cheap check that the file contents match the extension."""
    with open(path, "rb") as f:
        head = f.read(1024)
    if ext == "pdf":
        return head.startswith(b"%PDF")
    if ext == "png":
        return head.startswith(b"\x89PNG\r\n\x1a\n")
    if ext in ("jpg", "jpeg"):
        return head.startswith(b"\xff\xd8\xff")
    if ext == "gif":
        return head[:6] in (b"GIF87a", b"GIF89a")
    if ext in ("zip", "docx", "pptx", "xlsx"):
        return head.startswith(b"PK")
    if ext in ("mp4", "mov"):
        return head[4:8] in (b"ftyp", b"moov", b"mdat", b"wide", b"free", b"skip")
    if ext in ("txt", "csv"):
        return b"\x00" not in head
    return False


def log_failed_transfer(me, name, recipient_id, size, reason):
    db.run("INSERT INTO transfers (original_name, size, sender_id, recipient_id, status, reason, created) VALUES (?,?,?,?,?,?,?)",
           (name or "unnamed file", size, me["id"], recipient_id, "failed", reason, now_iso()))


def file_json(r):
    return {
        "id": r["id"], "name": r["original_name"], "size": r["size"], "by_id": r["sender_id"], "by": r["sender_name"],
        "to_id": r["recipient_id"], "to": r["recipient_name"] or "Everyone", "date": r["created"],
        "available": bool(r["stored_name"]) and os.path.exists(os.path.join(UPLOAD_DIR, r["stored_name"])),
    }


FILE_SQL = ("SELECT t.*, s.user AS sender_name, r.user AS recipient_name FROM transfers t JOIN devices s ON s.id = t.sender_id "
            "LEFT JOIN devices r ON r.id = t.recipient_id ")
VISIBLE = "(t.sender_id = ? OR t.recipient_id IS NULL OR t.recipient_id = ?)"


@app.route("/api/files", methods=["GET"])
def list_files():
    me = current_device()
    if not me:
        return error("Register this device first.", 401)
    rows = db.query(FILE_SQL + f"WHERE t.status = 'ok' AND t.deleted = 0 AND {VISIBLE} ORDER BY t.id DESC LIMIT 300", (me["id"], me["id"]))
    return jsonify([file_json(r) for r in rows])


@app.route("/api/files", methods=["POST"])
def upload_file():
    me = current_device()
    if not me:
        return error("Register this device first.", 401)

    to = request.form.get("to", "everyone")
    recipient_id = None
    if to != "everyone":
        if not ID_RE.match(to) or to == me["id"] or not db.one("SELECT 1 FROM devices WHERE id = ?", (to,)):
            return error("Choose a valid recipient.")
        recipient_id = to

    upload = request.files.get("file")
    if not upload or not upload.filename:
        return error("No file was sent.")
    name = clean_filename(upload.filename)
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    if ext not in ALLOWED_EXTENSIONS:
        log_failed_transfer(me, name, recipient_id, request.content_length or 0, "File type not allowed")
        return error(f"“.{ext or '?'}” files are not allowed.")

    os.makedirs(UPLOAD_DIR, exist_ok=True)
    stored = uuid.uuid4().hex + "." + ext  # the browser never chooses the name on disk
    path = os.path.join(UPLOAD_DIR, stored)
    upload.save(path)
    size = os.path.getsize(path)
    if size == 0 or not looks_valid(path, ext):
        os.remove(path)
        reason = "The file is empty" if size == 0 else "File contents do not match its type"
        log_failed_transfer(me, name, recipient_id, size, reason)
        return error(reason + ".")

    transfer_id = db.run("INSERT INTO transfers (stored_name, original_name, size, sender_id, recipient_id, status, created) VALUES (?,?,?,?,?,'ok',?)",
                         (stored, name, size, me["id"], recipient_id, now_iso()))
    info = file_json(db.one(FILE_SQL + "WHERE t.id = ?", (transfer_id,)))

    if request.form.get("as_message") == "1":
        message_id = db.run("INSERT INTO messages (kind, sender_id, recipient_id, text, file_id, created) VALUES (?,?,?,?,NULL,?)",
                            ("private" if recipient_id else "group", me["id"], recipient_id, "", now_iso()))
        db.run("UPDATE messages SET file_id = ? WHERE id = ?", (transfer_id, message_id))
        publish_message(message_json(db.one(MESSAGE_SQL + " WHERE m.id = ?", (message_id,))))

    if recipient_id:
        socketio.emit("file_shared", info, to=room(me["id"]))
        socketio.emit("file_shared", info, to=room(recipient_id))
    else:
        socketio.emit("file_shared", info)
    return jsonify({"ok": True, "file": info})


@app.route("/api/files/<int:file_id>/download")
def download_file(file_id):
    me = current_device()
    if not me:
        return error("Register this device first.", 401)
    row = db.one(FILE_SQL + f"WHERE t.id = ? AND t.status = 'ok' AND t.deleted = 0 AND {VISIBLE}", (file_id, me["id"], me["id"]))
    if not row or not row["stored_name"] or not os.path.exists(os.path.join(UPLOAD_DIR, row["stored_name"])):
        abort(404)
    if row["sender_id"] != me["id"]:
        socketio.emit("file_downloaded", {"name": row["original_name"], "by": me["user"]}, to=room(row["sender_id"]))
    return send_from_directory(UPLOAD_DIR, row["stored_name"], as_attachment=True,
                               download_name=row["original_name"], mimetype="application/octet-stream")


@app.route("/api/files/<int:file_id>", methods=["DELETE"])
def delete_file(file_id):
    me = current_device()
    if not me:
        return error("Register this device first.", 401)
    row = db.one("SELECT * FROM transfers WHERE id = ? AND deleted = 0", (file_id,))
    if not row:
        return error("File not found.", 404)
    if row["sender_id"] != me["id"] and not me["is_host"]:
        return error("Only the sender or the host can remove a file.", 403)
    if row["stored_name"]:
        try:
            os.remove(os.path.join(UPLOAD_DIR, row["stored_name"]))
        except OSError:
            pass
    db.run("UPDATE transfers SET deleted = 1 WHERE id = ?", (file_id,))
    socketio.emit("file_shared", {"id": file_id})
    return jsonify({"ok": True})


@app.route("/api/history")
def history():
    me = current_device()
    if not me:
        return error("Register this device first.", 401)
    mid = me["id"]
    result = []
    for t in db.query(FILE_SQL + f"WHERE {VISIBLE} ORDER BY t.id DESC LIMIT 200", (mid, mid)):
        if t["sender_id"] == mid:
            result.append({"file": t["original_name"], "direction": "Sent", "device": t["recipient_name"] or "Everyone", "size": t["size"],
                           "date": t["created"], "ok": t["status"] == "ok", "reason": t["reason"]})
        elif t["status"] == "ok":
            result.append({"file": t["original_name"], "direction": "Received", "device": t["sender_name"], "size": t["size"],
                           "date": t["created"], "ok": True, "reason": None})
    return jsonify(result)


# ---------------------------------------------------------------- real-time (Socket.IO)
def _go_offline_later(device_id):
    socketio.sleep(OFFLINE_GRACE_SECONDS)
    if not sessions.get(device_id):
        db.run("UPDATE devices SET online = 0 WHERE id = ?", (device_id,))
        socketio.emit("devices_changed", {})


@socketio.on("connect")
def on_connect(auth=None):
    device_id = auth.get("device_id") if isinstance(auth, dict) else None
    row = db.one("SELECT * FROM devices WHERE id = ?", (device_id,)) if isinstance(device_id, str) and ID_RE.match(device_id) else None
    if not row:
        return False  # unknown device: refuse the connection
    sessions.setdefault(device_id, set()).add(request.sid)
    sid_to_device[request.sid] = device_id
    join_room(room(device_id))
    db.run("UPDATE devices SET online = 1, last_seen = ? WHERE id = ?", (now_iso(), device_id))
    if not row["online"]:
        socketio.emit("device_joined", {"id": device_id, "name": row["name"], "user": row["user"]}, skip_sid=request.sid)
        socketio.emit("devices_changed", {})


@socketio.on("disconnect")
def on_disconnect(*_):
    device_id = sid_to_device.pop(request.sid, None)
    if device_id:
        sessions.get(device_id, set()).discard(request.sid)
        if not sessions.get(device_id):
            socketio.start_background_task(_go_offline_later, device_id)


@socketio.on("send_message")
def on_send_message(data):
    device_id = sid_to_device.get(request.sid)
    me = db.one("SELECT * FROM devices WHERE id = ?", (device_id,)) if device_id else None
    if not me or not isinstance(data, dict):
        return {"ok": False, "error": "Not connected."}
    text = clean_text(data.get("text"), 1, 1000, single_line=False)
    if not text:
        return {"ok": False, "error": "Write a message of 1-1000 characters."}
    kind = data.get("kind")
    recipient_id = None
    if kind == "private":
        recipient_id = data.get("to")
        if not isinstance(recipient_id, str) or recipient_id == device_id or not ID_RE.match(recipient_id) \
                or not db.one("SELECT 1 FROM devices WHERE id = ?", (recipient_id,)):
            return {"ok": False, "error": "That recipient doesn't exist."}
    elif kind != "group":
        return {"ok": False, "error": "Unknown message type."}

    message_id = db.run("INSERT INTO messages (kind, sender_id, recipient_id, text, created) VALUES (?,?,?,?,?)",
                        (kind, device_id, recipient_id, text, now_iso()))
    msg = message_json(db.one(MESSAGE_SQL + " WHERE m.id = ?", (message_id,)))
    publish_message(msg)
    return {"ok": True, "message": msg, "delivered": delivered_to_someone(device_id, recipient_id)}


# ---------------------------------------------------------------- start
if __name__ == "__main__":
    db.init_db()
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    ip = get_local_ip()
    print("\n  AirShare is running.")
    print(f"  On this computer:   http://localhost:{PORT}")
    if ip.startswith("127."):
        print("  No local network found. Connect to Wi-Fi or start a hotspot, then restart.")
    else:
        print(f"  Other devices:      http://{ip}:{PORT}   (same Wi-Fi / hotspot)")
    print()
    # debug stays off: Flask's debugger would let anyone on the network run code on this computer.
    socketio.run(app, host="0.0.0.0", port=PORT, debug=False, allow_unsafe_werkzeug=True)
