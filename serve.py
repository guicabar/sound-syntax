"""Local server for the dashboard: serves this folder (no caching) on http://127.0.0.1:8765 and, on a Mac, lets the
page read and set the computer's output volume. With a Bluetooth speaker (the JBL Clip 5) as the output, macOS keeps
the speaker's own volume in step with it, so the page's volume bar sets both.

    python3 serve.py            then open http://127.0.0.1:8765/sound-sponge-lab-v03.html

    GET  /api/volume            {"volume": 0-100, "muted": false, "device": "JBL Clip 5"}
    POST /api/volume            body {"volume": 0-100}

Only listens on this computer (127.0.0.1). Without it (python -m http.server, or the published copy) the page falls
back to its own volume, which does not change the speaker's."""
import http.server, json, os, subprocess, sys, threading, time

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
MAC = sys.platform == 'darwin'

def osa(script):
    return subprocess.run(['osascript', '-e', script], capture_output=True, text=True, timeout=5).stdout.strip()

# the output device's name, from system_profiler (slow, about 1 s), refreshed in the background
device = {'name': '', 'at': 0}
def refresh_device():
    try:
        out = subprocess.run(['system_profiler', 'SPAudioDataType'], capture_output=True, text=True, timeout=10).stdout
        name = ''
        for line in out.splitlines():
            s = line.strip()
            if s.endswith(':') and not s.startswith(('Audio', 'Devices')):
                name = s[:-1]
            if s == 'Default Output Device: Yes':
                device['name'] = name
                break
    except Exception:
        pass
    device['at'] = time.time()

def volume_state():
    if time.time() - device['at'] > 15:
        device['at'] = time.time()
        threading.Thread(target=refresh_device, daemon=True).start()
    v = osa('output volume of (get volume settings)')
    m = osa('output muted of (get volume settings)')
    return {'volume': int(v) if v.isdigit() else None, 'muted': m == 'true', 'device': device['name']}

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def send_json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path.split('?')[0] != '/api/volume':
            return super().do_GET()
        if not MAC:
            return self.send_json(501, {'error': 'only on a Mac'})
        self.send_json(200, volume_state())

    def do_POST(self):
        if self.path != '/api/volume':
            return self.send_json(404, {'error': 'not found'})
        if not MAC:
            return self.send_json(501, {'error': 'only on a Mac'})
        try:
            n = int(self.headers.get('Content-Length', 0))
            v = round(float(json.loads(self.rfile.read(n) or b'{}')['volume']))
        except Exception:
            return self.send_json(400, {'error': 'send {"volume": 0-100}'})
        osa(f'set volume output volume {max(0, min(100, v))}')
        self.send_json(200, volume_state())

    def log_message(self, fmt, *args):
        if '/api/volume' not in (args[0] if args else ''):
            super().log_message(fmt, *args)

if __name__ == '__main__':
    print(f'Serving {ROOT} on http://127.0.0.1:{PORT}/sound-sponge-lab-v03.html')
    http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
