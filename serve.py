"""Local server for the dashboard: serves this folder (no caching) on http://127.0.0.1:8765 and, on a Mac, lets the
page read and set the computer's output volume. With a Bluetooth speaker (the JBL Clip 5) as the output, macOS keeps
the speaker's own volume in step with it, so the page's volume bar sets both.

    python3 serve.py            then open http://127.0.0.1:8765/sound-sponge-lab-v03.html

    GET  /api/volume            {"volume": 0-100, "muted": false, "device": "JBL Clip 5"}
    POST /api/volume            body {"volume": 0-100}

It also keeps the page's saved data in a SQLite file, sound-syntax.db, next to this script (not in git):

    GET  /api/store             every saved key: {"keys": {key: {"v": text, "t": ms}}}
    PUT  /api/store/<key>       body {"v": text, "t": ms}; DELETE removes it
    GET  /api/tests             {"tests": [...], "readings": [...]}
    PUT  /api/tests             body {"tests": [...], "readings": [...]}, replaces them all

Saved shapes, named clusters and named networks get one row each (tables shapes, clusters, networks), test results go in tests and readings, and
everything else (builder settings, calibrations) in settings.

Only listens on this computer (127.0.0.1). Without it (python -m http.server, or the published copy) the page falls
back to its own volume, which does not change the speaker's."""
import http.server, json, os, sqlite3, subprocess, sys, threading, time, urllib.parse

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
MAC = sys.platform == 'darwin'
DB = os.environ.get('SOUND_SYNTAX_DB') or os.path.join(ROOT, 'sound-syntax.db')   # another file for testing
LISTS = {'sound-syntax-voronoi-saved-v1': 'shapes', 'sound-syntax-voronoi-clusters-v1': 'clusters', 'sound-syntax-voronoi-networks-v1': 'networks'}   # keys holding a list: one row per item

lock = threading.Lock()
db = sqlite3.connect(DB, check_same_thread=False)
db.executescript('''
create table if not exists settings (key text primary key, value text, updated integer);
create table if not exists shapes   (pos integer primary key, name text, type text, data text, updated integer);
create table if not exists clusters (pos integer primary key, name text, data text, updated integer);
create table if not exists networks (pos integer primary key, name text, data text, updated integer);
create table if not exists tests    (id integer primary key, time text, pod text, facade text, data text);
create table if not exists readings (id integer primary key, test_id integer, time text, pod text, facade text,
                                     freq real, round integer, mic integer, level real, noise real);
create table if not exists stamps   (key text primary key, updated integer);
''')

def store_all():
    with lock:
        out = {k: {'v': v, 't': t} for k, v, t in db.execute('select key, value, updated from settings')}
        stamps = dict(db.execute('select key, updated from stamps'))
        for key, table in LISTS.items():
            if key in stamps:
                rows = [json.loads(d) for (d,) in db.execute(f'select data from {table} order by pos')]
                out[key] = {'v': json.dumps(rows), 't': stamps[key]}
    return out

def store_put(key, value, t):
    with lock, db:
        if key in LISTS:
            table = LISTS[key]
            items = json.loads(value) if value is not None else []
            db.execute(f'delete from {table}')
            for i, it in enumerate(items if isinstance(items, list) else []):
                cols = ('pos, name, type, data, updated', '?, ?, ?, ?, ?') if table == 'shapes' else ('pos, name, data, updated', '?, ?, ?, ?')
                vals = [i, it.get('name')] + ([it.get('type')] if table == 'shapes' else []) + [json.dumps(it), t]
                db.execute(f'insert into {table} ({cols[0]}) values ({cols[1]})', vals)
            if value is None:
                db.execute('delete from stamps where key = ?', (key,))
            else:
                db.execute('insert or replace into stamps values (?, ?)', (key, t))
        elif value is None:
            db.execute('delete from settings where key = ?', (key,))
        else:
            db.execute('insert or replace into settings values (?, ?, ?)', (key, value, t))

def tests_all():
    with lock:
        tests = [dict(json.loads(d), id=i) for i, d in db.execute('select id, data from tests order by id')]
        cols = ('id', 'testId', 'time', 'pod', 'facade', 'freq', 'round', 'mic', 'level', 'noise')
        readings = [dict(zip(cols, r)) for r in db.execute(f'select {", ".join(c if c != "testId" else "test_id" for c in cols)} from readings order by id')]
    return {'tests': tests, 'readings': readings}

def tests_put(obj):
    with lock, db:
        db.execute('delete from tests')
        db.execute('delete from readings')
        for t in obj.get('tests', []):
            db.execute('insert into tests values (?, ?, ?, ?, ?)', (t['id'], t.get('time'), t.get('pod'), t.get('facade'), json.dumps(t)))
        for r in obj.get('readings', []):
            db.execute('insert into readings values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                       (r['id'], r.get('testId'), r.get('time'), r.get('pod'), r.get('facade'), r.get('freq'), r.get('round'), r.get('mic'), r.get('level'), r.get('noise')))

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

    def body(self):
        n = int(self.headers.get('Content-Length', 0))
        return json.loads(self.rfile.read(n) or b'{}')

    def store_key(self):
        return urllib.parse.unquote(self.path.split('?')[0][len('/api/store/'):])

    def do_GET(self):
        path = self.path.split('?')[0]
        if path == '/api/store':
            return self.send_json(200, {'keys': store_all()})
        if path == '/api/tests':
            return self.send_json(200, tests_all())
        if path != '/api/volume':
            return super().do_GET()
        if not MAC:
            return self.send_json(501, {'error': 'only on a Mac'})
        self.send_json(200, volume_state())

    def do_PUT(self):
        path = self.path.split('?')[0]
        try:
            obj = self.body()
            if path.startswith('/api/store/'):
                store_put(self.store_key(), obj['v'], int(obj.get('t') or time.time() * 1000))
            elif path == '/api/tests':
                tests_put(obj)
            else:
                return self.send_json(404, {'error': 'not found'})
        except Exception as e:
            return self.send_json(400, {'error': str(e)})
        self.send_json(200, {'ok': True})

    def do_DELETE(self):
        if not self.path.startswith('/api/store/'):
            return self.send_json(404, {'error': 'not found'})
        store_put(self.store_key(), None, int(time.time() * 1000))
        self.send_json(200, {'ok': True})

    def do_POST(self):
        if self.path.startswith('/api/store/'):
            return self.do_PUT()   # sendBeacon, when the page closes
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
        if not any(a in str(args[0] if args else '') for a in ('/api/volume', '/api/store', '/api/tests')):
            super().log_message(fmt, *args)

if __name__ == '__main__':
    print(f'Data in {DB}')
    print(f'Serving {ROOT} on http://127.0.0.1:{PORT}/sound-sponge-lab-v03.html')
    http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler).serve_forever()
