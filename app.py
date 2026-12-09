from flask import Flask, render_template, send_from_directory
import os

# Initialize Flask
app = Flask(
    __name__,
    template_folder="frontend/pages",
    static_folder=None
)

# Frontend folders
CSS_FOLDER = os.path.join("frontend", "css")
JS_FOLDER = os.path.join("frontend", "js")
ASSETS_FOLDER = os.path.join("frontend", "assets")


# Home page
@app.route("/")
def home():
    return render_template("index.html")


# Other frontend pages
@app.route("/<page>.html")
def pages(page):
    allowed_pages = [
        "index",
        "onboarding",
        "profile",
        "connect",
        "dashboard",
        "qr",
        "messages",
        "files",
        "devices",
        "history",
        "settings"
    ]

    if page not in allowed_pages:
        return "Page not found", 404

    return render_template(f"{page}.html")


# CSS files
@app.route("/css/<path:filename>")
def css_files(filename):
    return send_from_directory(CSS_FOLDER, filename)


# JavaScript files
@app.route("/js/<path:filename>")
def js_files(filename):
    return send_from_directory(JS_FOLDER, filename)


# Images and icons
@app.route("/assets/<path:filename>")
def asset_files(filename):
    return send_from_directory(ASSETS_FOLDER, filename)


# Start server
if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5000)