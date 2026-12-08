"""Serve only the static app over loopback, using the same headers as Pages."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

APP = Path(__file__).resolve().parents[1] / "app"


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(APP), **kwargs)

    def end_headers(self):
        for key, value in self.server.app_headers:
            self.send_header(key, value)
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8848)
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", args.port), AppHandler) as server:
        server.app_headers = [
            line.strip().split(": ", 1)
            for line in (APP / "_headers").read_text(encoding="utf-8").splitlines()
            if line.startswith("  ")
        ]
        origin = f"http://localhost:{server.server_port}"
        print(f"Historical Charts    {origin}/historicalcharts/", flush=True)
        print(f"OAuth JavaScript origin    {origin}", flush=True)
        print("Enable the Drive API and add the origin to your Web OAuth client. Ctrl+C stops the server.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nLocal server stopped.", flush=True)


if __name__ == "__main__":
    main()
