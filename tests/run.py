#!/usr/bin/env python3
"""Esegue i test in un browser headless. Usa solo la libreria standard.

Uso: python3 tests/run.py [browser]   (predefinito: il primo trovato)
"""
import functools
import http.server
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import threading

ROOT = pathlib.Path(__file__).resolve().parent.parent
BROWSERS = ["firefox", "google-chrome", "chromium", "chromium-browser"]
TIMEOUT = 90
report = {}
done = threading.Event()


class Handler(http.server.SimpleHTTPRequestHandler):
    def do_POST(self):
        report.update(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
        self.send_response(204)
        self.end_headers()
        done.set()

    def log_message(self, *args):
        pass


def main():
    browser = sys.argv[1] if len(sys.argv) > 1 else next(filter(shutil.which, BROWSERS), None)
    if not browser:
        sys.exit("Nessun browser trovato: indicane uno come argomento.")
    handler = functools.partial(Handler, directory=str(ROOT))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_port}/tests/?report"
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        # L'audio automatico serve al test con il motore vocale vero.
        if "firefox" in browser:
            prefs = 'user_pref("media.autoplay.default", 0);\nuser_pref("media.autoplay.blocking_policy", 0);\n'
            pathlib.Path(profile, "user.js").write_text(prefs)
            args = [browser, "--headless", "--no-remote", "--profile", profile, url]
        else:
            args = [browser, "--headless=new", "--no-first-run", "--autoplay-policy=no-user-gesture-required",
                    f"--user-data-dir={profile}", url]
        process = subprocess.Popen(args, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            finished = done.wait(TIMEOUT)
        finally:
            process.terminate()
            process.wait(10)
    if not finished:
        sys.exit(f"Nessun risultato entro {TIMEOUT} secondi.")
    print(report["text"])
    sys.exit(1 if report["failed"] else 0)


if __name__ == "__main__":
    main()
