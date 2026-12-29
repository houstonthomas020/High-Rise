"""High Rise on your own wifi: hands out the game's files and passes messages between players. It knows no rules."""
import json, os, queue, re, secrets, socket, sys, threading, time, webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

PORT = int(os.environ.get('PORT', 8433))
HERE = os.path.dirname(os.path.abspath(__file__))
# Only these files are ever served, whatever else is in the folder.
FILES = {'/': 'index.html', **{'/' + f: f for f in ('index.html', 'island.css', 'monster.js', 'rules.js', 'cards.js', 'sound.js', 'board.js', 'net.js', 'ui.js', 'three.min.js', 'OrbitControls.js', 'rules-city.jpg', 'rules-setup.jpg', 'rules-roll.jpg', 'rules-build.jpg', 'rules-monster.jpg', 'rules-road.jpg', 'rules-port.jpg')}}
# Pages may only run this folder's scripts and talk to this server. Styles, fonts and graphics are local.
POLICY = ("default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "
          "font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'  # no I or O, which look like 1 and 0
TRIES, OWN, IDLE = 30, 8, 1800  # per device: wrong codes a minute, open games. Seconds before a game whose host has gone is dropped
lock, rooms, tries = threading.RLock(), {}, {}


class Member:
    def __init__(self, token):
        self.token, self.box, self.stream, self.seen = token, None, 0, time.time()


def blocked(ip):  # call with the lock held
    now = time.time()
    for k in [k for k, t in tries.items() if now - t[-1] > 60]:
        del tries[k]
    tries[ip] = [t for t in tries.get(ip, []) if now - t < 60]
    if not tries[ip]:
        del tries[ip]
    return len(tries.get(ip, [])) >= TRIES


def missed(ip):
    tries.setdefault(ip, []).append(time.time())


def address():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))  # sends nothing: only asks which network address would be used
        ip = s.getsockname()[0]
    except OSError:
        ip = '127.0.0.1'
    finally:
        s.close()
    return f'http://{ip}:{PORT}'


def post(member, data):
    if member and member.box:
        try:
            member.box.put_nowait(data)
        except queue.Full:
            member.stream += 1  # hopelessly behind: end its stream, and it reconnects


def tell_room(room, who, up):
    if who == 'host':
        for k, m in room['members'].items():
            if k != 'host':
                post(m, {'sys': 'host', 'up': up})
    else:
        post(room['members'].get('host'), {'sys': 'up' if up else 'down', 'id': who})


class Handler(BaseHTTPRequestHandler):
    timeout = 40

    def log_message(self, *a):
        pass

    def reply(self, code, body, kind='application/json'):
        body = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        if kind.startswith('text/html'):
            self.send_header('Content-Security-Policy', POLICY)
        self.end_headers()
        self.wfile.write(body)

    def local(self):  # refuses other websites' names pointed at this computer
        return re.fullmatch(r'(localhost|[\w-]+\.local|\d+\.\d+\.\d+\.\d+)(:\d+)?', self.headers.get('Host', ''))

    def do_GET(self):
        url = urlparse(self.path)
        if not self.local():
            return self.reply(403, {'error': 'Not allowed'})
        if url.path == '/net/hello':
            return self.reply(200, {'game': 'high-rise', 'address': address()})
        if url.path == '/net/events':
            q = {k: v[0] for k, v in parse_qs(url.query).items()}
            return self.events(q.get('code', ''), q.get('id', ''), q.get('token', ''))
        name = FILES.get(url.path)
        if not name:
            return self.reply(404, {'error': 'Not found'})
        with open(os.path.join(HERE, name), 'rb') as f:
            self.reply(200, f.read(), 'image/jpeg' if name.endswith('jpg') else 'text/html; charset=utf-8' if name.endswith('html') else 'text/css; charset=utf-8' if name.endswith('css') else 'text/javascript; charset=utf-8')

    def member(self, code, who, token):
        room = rooms.get(code)
        m = room and room['members'].get(who)
        return (room, m) if m and secrets.compare_digest(m.token.encode(), str(token).encode()) else (None, None)

    def events(self, code, who, token):
        with lock:
            room, m = self.member(code, who, token)
            if m:
                m.stream += 1
                mine, box = m.stream, queue.Queue(300)
                m.box, m.seen = box, time.time()
                if who == 'host':
                    for k, o in room['members'].items():
                        if k != 'host' and o.box:
                            box.put({'sys': 'up', 'id': k})
                tell_room(room, who, True)
        if not m:
            return self.reply(404, {'error': 'No such game'})
        try:
            self.send_response(200)
            self.send_header('Content-Type', 'text/event-stream')
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(b'data: {"sys": "beat"}\n\n')
            while m.stream == mine and time.time() - m.seen < 75:
                try:
                    line = b'data: ' + json.dumps(box.get(timeout=3)).encode() + b'\n\n'
                except queue.Empty:
                    line = b'data: {"sys": "beat"}\n\n'  # pages use this to notice a dead link
                self.wfile.write(line)
                self.wfile.flush()
        except OSError:
            pass
        finally:
            with lock:
                if m.box is box:
                    m.box = None
                    tell_room(room, who, False)

    def do_POST(self):
        # The custom header stops other websites from posting here through a player's browser.
        try:
            size = int(self.headers.get('Content-Length', 0))
        except ValueError:
            size = -1
        if not self.local() or not self.headers.get('X-High-Rise') or not 0 < size < 400_000:
            return self.reply(403, {'error': 'Not allowed'})
        try:
            d = json.loads(self.rfile.read(size))
            code, who, token = (str(d.get(k, ''))[:64] for k in ('code', 'id', 'token'))
        except (ValueError, AttributeError):
            return self.reply(400, {'error': 'Bad message'})
        if len(token) < 16:
            return self.reply(400, {'error': 'Bad message'})
        code, ip = code.upper(), self.client_address[0]
        if self.path == '/net/host':
            with lock:
                for k in [k for k, r in rooms.items() if time.time() - r['members']['host'].seen > IDLE]:
                    del rooms[k]
                if code in rooms and not self.member(code, 'host', token)[1]:
                    missed(ip)
                    code = ''
                if code not in rooms and blocked(ip):
                    return self.reply(429, {'error': 'Too many tries. Wait a minute'})
                if not re.fullmatch(f'[{LETTERS}]{{5}}', code):
                    code = ''.join(secrets.choice(LETTERS) for _ in range(5))
                if code not in rooms:
                    if len(rooms) >= 40 or sum(r['ip'] == ip for r in rooms.values()) >= OWN:
                        return self.reply(429, {'error': 'Too many games are open'})
                    missed(ip)  # asking for a code shows whether it is in use, so it counts as a try
                    rooms[code] = {'ip': ip, 'members': {'host': Member(token)}}
            return self.reply(200, {'code': code, 'address': address()})
        if self.path == '/net/join':
            with lock:
                room = rooms.get(code)
                if not self.member(code, who, token)[1] and blocked(ip):  # players already in a game can always come back
                    return self.reply(429, {'error': 'Too many tries. Wait a minute'})
                if room and re.fullmatch(r'[0-9a-f]{12}', who) and len(room['members']) < 40:
                    m = room['members'].setdefault(who, Member(token))
                    if m.token == token:
                        return self.reply(200, {'code': code})
                missed(ip)
            time.sleep(.6)  # makes guessing codes slow
            return self.reply(404, {'error': 'No game has that code'})
        with lock:
            room, m = self.member(code, who, token)
            if m:
                m.seen = time.time()
                if self.path == '/net/send':  # players may only talk to the host
                    to = str(d.get('to', '')) if who == 'host' else 'host'
                    post(room['members'].get(to), {'from': who, 'data': d.get('data')})
                elif self.path == '/net/close':
                    if who == 'host':
                        for o in room['members'].values():
                            post(o, {'sys': 'end'})
                        del rooms[code]
                    else:
                        m.stream += 1
        self.reply(200 if m else 404, {'ok': bool(m)})


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], OSError):  # a player closing their page is not an error
            super().handle_error(request, client_address)


if __name__ == '__main__':
    try:
        server = Server(('0.0.0.0', PORT), Handler)
    except OSError:
        sys.exit(f'High Rise is already running. Open http://localhost:{PORT}')
    print(f'High Rise is running.\n\n  You:              http://localhost:{PORT}\n  Everyone else:    {address()}\n\nThey must be on the same wifi. Keep this window open while you play. Press Control+C to stop.', flush=True)
    if '--quiet' not in sys.argv:
        webbrowser.open(f'http://localhost:{PORT}')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nStopped.')
