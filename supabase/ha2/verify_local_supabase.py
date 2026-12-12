"""Disposable local Supabase integration. Refuses every non-loopback endpoint."""
import base64
import hashlib
import hmac
import json
import os
import struct
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

API = os.environ["API_URL"].rstrip("/")
DB = os.environ["DB_URL"]
ANON = os.environ["ANON_KEY"]
ADMIN = os.environ["SERVICE_ROLE_KEY"]
for url in (API, DB):
    if urllib.parse.urlparse(url).hostname not in ("127.0.0.1", "localhost", "::1"):
        raise SystemExit("Refusing nonlocal endpoint")
PASSWORD = "HQ-local-fixture-" + uuid.uuid4().hex

def request(method, path, token=ANON, data=None, profile=None, binary=False):
    headers = {"apikey": ADMIN if token == ADMIN else ANON, "Authorization": "Bearer " + token}
    if profile:
        headers["Accept-Profile"] = profile
        headers["Content-Profile"] = profile
    if data is not None:
        headers["Content-Type"] = "image/png" if binary else "application/json"
    if method in ("POST", "PATCH") and path.startswith("/rest/"):
        headers["Prefer"] = "return=representation"
    body = data if binary else (json.dumps(data).encode() if data is not None else None)
    req = urllib.request.Request(API + path, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=20) as res:
            raw = res.read()
            if not raw:
                return res.status, None
            if "json" in res.headers.get("Content-Type", ""):
                return res.status, json.loads(raw)
            return res.status, raw
    except urllib.error.HTTPError as err:
        return err.code, None

def ok(method, path, token=ANON, data=None, profile=None, binary=False):
    status, result = request(method, path, token, data, profile, binary)
    assert 200 <= status < 300, f"{method} {path.split('?')[0]} failed: HTTP {status}"
    return result

def sql(query):
    subprocess.run(["psql", DB, "-X", "-v", "ON_ERROR_STOP=1", "-q", "-c", query], check=True)

def new_user(label):
    email = label + "-" + uuid.uuid4().hex + "@example.test"
    user = ok("POST", "/auth/v1/admin/users", ADMIN, {"email": email, "password": PASSWORD, "email_confirm": True})
    uid = str(uuid.UUID(user["id"]))
    session = ok("POST", "/auth/v1/token?grant_type=password", data={"email": email, "password": PASSWORD})
    return uid, session["access_token"]

def elevate(token):
    factor = ok("POST", "/auth/v1/factors", token, {"factor_type": "totp", "friendly_name": "HQ fixture"})
    secret = factor["totp"]["secret"]
    key = base64.b32decode(secret.upper() + "=" * (-len(secret) % 8))
    # Avoid rolling into the next 30-second window during verification.
    if int(time.time()) % 30 > 24:
        time.sleep(7)
    challenge = ok("POST", "/auth/v1/factors/" + factor["id"] + "/challenge", token, {})
    digest = hmac.new(key, struct.pack(">Q", int(time.time()) // 30), hashlib.sha1).digest()
    offset = digest[-1] & 15
    code = str((struct.unpack(">I", digest[offset:offset+4])[0] & 0x7fffffff) % 1000000).zfill(6)
    return ok("POST", "/auth/v1/factors/" + factor["id"] + "/verify", token, {"challenge_id": challenge["id"], "code": code})["access_token"]

def no_read(path, token):
    status, value = request("GET", path, token, profile="hq")
    assert status in (401,403) or (status == 200 and value == []), f"Unexpected read status {status}"

def workspace(token):
    return ok("GET", "/rest/v1/workspace?id=eq.1&select=*", token, profile="hq")

owner_id, owner_aal1 = new_user("owner")
second_id, second_aal1 = new_user("second")
outsider_id, outsider_aal1 = new_user("outsider")
sql(f"insert into hq.members(slot,user_id) values(1,'{owner_id}'),(2,'{second_id}');")
for token in (owner_aal1, second_aal1):
    assert ok("POST", "/rest/v1/rpc/enrollment_allowed", token, {}, "hq") is True
    no_read("/rest/v1/members?select=slot", token)
assert ok("POST", "/rest/v1/rpc/enrollment_allowed", outsider_aal1, {}, "hq") is False
status, _ = request("POST", "/rest/v1/rpc/enrollment_allowed", ANON, {}, "hq")
assert status in (401,403,404)
owner, second, outsider = (elevate(t) for t in (owner_aal1, second_aal1, outsider_aal1))
assert ok("GET", "/rest/v1/members?select=slot", owner, profile="hq") == [{"slot":1}]
assert ok("GET", "/rest/v1/members?select=slot", second, profile="hq") == [{"slot":2}]
no_read("/rest/v1/members?select=slot", ANON)
no_read("/rest/v1/members?select=slot", owner_aal1)
no_read("/rest/v1/members?select=slot", outsider)
print("PASS actual Auth/TOTP and two-member API isolation")

collections = "currencies rates businessUnits categories accounts transactions recurring budgets productCategories products metrics valuations projects tasks milestones goals notes links activity charts invites".split()
payload = {key: [] for key in collections}
payload.update(version=3, reportingCurrency="USD", company={}, ui={}, notifications={},
               accounts=[{"id":"a"}], businessUnits=[{"id":"bu"}])
row = ok("POST", "/rest/v1/workspace?select=*", owner, {"id":1,"revision":0,"payload":payload}, "hq")
assert row[0]["revision"] == 0
assert workspace(second)[0]["revision"] == 0
for token in (ANON, owner_aal1, outsider):
    no_read("/rest/v1/workspace?select=*", token)
    status, value = request("PATCH", "/rest/v1/workspace?id=eq.1&revision=eq.0", token, {"revision":1,"payload":payload}, "hq")
    assert status in (401,403) or (status == 200 and value == [])
payload["transactions"] = [{"id":"tx","date":"2026-12-11","type":"income","status":"paid","currency":"USD","amountMinor":2000,"reportingAmountMinor":2000,"fxRate":1,"accountId":"a","businessUnitId":"bu","description":"fixture"}]
assert ok("PATCH", "/rest/v1/workspace?id=eq.1&revision=eq.0", owner, {"revision":1,"payload":payload}, "hq")[0]["revision"] == 1
assert ok("PATCH", "/rest/v1/workspace?id=eq.1&revision=eq.0", second, {"revision":1,"payload":payload}, "hq") == []
payload["transactions"][0]["status"] = "cancelled"
assert ok("PATCH", "/rest/v1/workspace?id=eq.1&revision=eq.1", second, {"revision":2,"payload":payload}, "hq")[0]["revision"] == 2
history = ok("GET", "/rest/v1/ledger_history?revision=eq.2&select=*", owner, profile="hq")
assert history[0]["previous_record"]["status"] == "paid" and history[0]["current_record"]["status"] == "cancelled"
payload["transactions"] = []
status, _ = request("PATCH", "/rest/v1/workspace?id=eq.1&revision=eq.2", owner, {"revision":3,"payload":payload}, "hq")
assert status >= 400
assert workspace(owner)[0]["revision"] == 2
print("PASS actual PostgREST persistence, conflict, cancellation and retained history")

png = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1sAAAAASUVORK5CYII=")
asset = "/storage/v1/object/hq-assets/fixture.png"
ok("POST", asset, owner, png, binary=True)
download = "/storage/v1/object/authenticated/hq-assets/fixture.png"
assert ok("GET", download, second) == png
for token in (ANON, owner_aal1, outsider):
    status, _ = request("GET", download, token)
    assert status >= 400
    status, _ = request("POST", "/storage/v1/object/hq-assets/denied-" + uuid.uuid4().hex + ".png", token, png, binary=True)
    assert status >= 400
print("PASS actual Storage private upload/download isolation")

# Delete only the disposable test session, not the user or shared database data.
sql(f"delete from auth.sessions where user_id='{owner_id}';")
no_read("/rest/v1/workspace?select=*", owner)
assert ok("POST", "/rest/v1/rpc/enrollment_allowed", owner, {}, "hq") is False
assert workspace(second)[0]["revision"] == 2
print("PASS revoked session loses API access; second member remains authorized")
