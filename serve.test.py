"""Checks the wifi server's limits. Run: python3 serve.test.py"""
import http.client, json, threading, time
import serve

serve.time.sleep = lambda s: None  # skip the wrong-code delay
server = serve.Server(('127.0.0.1', 0), serve.Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
T, U, V = 'a' * 32, 'b' * 32, 'c' * 32


def call(path, data=None):
    c = http.client.HTTPConnection('127.0.0.1', server.server_port)
    c.request('POST' if data else 'GET', path, json.dumps(data) if data else None, {'X-High-Rise': '1'})
    r = c.getresponse()
    return r.status, r.read(), r.headers


def host(code='', token=T):
    s, b, _ = call('/net/host', {'code': code, 'id': 'host', 'token': token})
    return s, json.loads(b).get('code')


def join(code, who='0' * 12, token=U):
    return call('/net/join', {'code': code, 'id': who, 'token': token})[0]


code = host()[1]
assert join(code) == 200
assert [join('AAAAA') for _ in range(serve.TRIES + 1)][-1] == 429, 'wrong codes are limited'
assert join(code) == 200 and host(code) == (200, code), 'people already in a game are never shut out'
assert join(code, '1' * 12) == 429 and host('', V)[0] == 429
serve.tries.clear()
assert join(code, '1' * 12) == 200, 'new players can join again after the wait'
assert host(code, V)[1] != code, "nobody can take over someone else's game"

serve.tries.clear(); serve.rooms.clear()
assert [host()[0] for _ in range(serve.OWN + 1)] == [200] * serve.OWN + [429], 'one device cannot use up every game'
for r in serve.rooms.values():
    r['members']['host'].seen = time.time() - serve.IDLE - 1
assert host()[0] == 200 and len(serve.rooms) == 1, 'games left by their host are dropped'
serve.rooms.clear(); serve.tries.clear()
assert host('ABCDE') == (200, 'ABCDE'), 'a host gets its code back after a restart'

status, page, headers = call('/')
assert status == 200 and "script-src 'self';" in headers['Content-Security-Policy']
assert b'<script src="http' not in page
for f in serve.FILES:
    assert call(f)[0] == 200, f
for f in ('/serve.py', '/serve.test.py', '/../serve.py', '/.git/config'):
    assert call(f)[0] == 404, f
print('ok')
