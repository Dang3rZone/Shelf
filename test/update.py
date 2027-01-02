"""Serves Shelf's releases and checks what the updates do: update.py <Shelf's folder>. /check fails if something went wrong."""
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, HTTPServer
from io import BytesIO
import json
from pathlib import Path
import sys
from zipfile import ZipFile

home = Path(sys.argv[1])


def files(): return {str(path.relative_to(home)): path.read_bytes() for path in home.rglob("*") if path.is_file() and ".update" not in path.parts}


def packed(names):
    data = BytesIO()
    with ZipFile(data, "w") as release:
        for name, text in names.items(): release.writestr(f"PPSA99817/{name}", text)
    return data.getvalue()


OLD = files()
NEW = {"eboot.bin": b"new", "assets/version": b"0.10.0\n", "sce_sys/param.json": b"{}"}
RELEASES = [packed({"assets/version": "0.10.0\n"}), packed(NEW), packed(NEW), packed(NEW)]  # one for each start
WRONG = 1  # the one that arrives with another checksum
asked = 0
kept = True  # Shelf stayed as it was until the third


class Releases(BaseHTTPRequestHandler):
    def do_GET(self):
        global asked, kept
        status, body = 200, b"ok\n"
        if self.path == "/releases/latest":
            kept = kept and (asked > 2 or files() == OLD)
            digest = sha256(RELEASES[asked] + b"." * (asked == WRONG)).hexdigest()
            body = json.dumps({"tag_name": "v0.10.0", "body": "Shelf 0.10.0\n\n- Better", "assets": [
                {"name": "other"}, {"name": "shelf.zip", "digest": f"sha256:{digest}",
                                    "browser_download_url": f"http://127.0.0.1:8911/{asked}.zip"}]}).encode()
            asked += 1
        elif self.path != "/check":
            body = RELEASES[int(self.path[1])]
        elif not kept or asked != len(RELEASES) or (home / ".update").exists() or files() != {
                **{name: data for name, data in OLD.items() if not name.startswith("assets/")}, **NEW}:
            status, body = 500, f"kept {kept}, {asked} looks, {sorted(files())}, {list(home.iterdir())}\n".encode()
        self.send_response(status)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_): pass


HTTPServer(("127.0.0.1", 8911), Releases).serve_forever()
