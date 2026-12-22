import subprocess, sys, time, urllib.request, socket, json, os

def port_busy(p):
    s = socket.socket(); s.settimeout(0.5)
    try: return s.connect_ex(("127.0.0.1", p)) == 0
    finally: s.close()

def health():
    try:
        with urllib.request.urlopen("http://localhost:8000/api/health", timeout=2) as r:
            return r.status == 200
    except Exception:
        return False

def wait_health(timeout_s, want=True):
    t0 = time.time()
    while time.time() - t0 < timeout_s:
        if health() == want:
            return True
        time.sleep(1)
    return health() == want

def chrom_count():
    out = subprocess.run(["tasklist"], capture_output=True, text=True).stdout
    return sum(1 for ln in out.splitlines() if "chrom" in ln.lower())

print("ports before:", port_busy(8000), port_busy(5173), "health:", health())

# Test 1: already-running guard (user backend currently running)
r = subprocess.run(["LEADFinder.exe"], capture_output=True, text=True, timeout=60)
print("guard run exit:", r.returncode)
print(r.stdout[-400:] if r.stdout else "")
assert r.returncode == 0 and "already running" in r.stdout, "guard failed"
print("TEST1 already-running guard PASS")

# Test 2: stopper kills everything
r = subprocess.run(["LEADFinder-Stop.exe"], capture_output=True, text=True, timeout=120)
print("stopper exit:", r.returncode); print(r.stdout[-600:])
assert not port_busy(8000) and not port_busy(5173), "ports still busy after stopper"
print("TEST2 stopper PASS chromium procs:", chrom_count())

# Test 3: fresh launch via LEADFinder.exe (first-run bootstrap)
logf = open("logs/launcher_test.log", "wb")
proc = subprocess.Popen(["LEADFinder.exe"], stdout=logf, stderr=subprocess.STDOUT)
try:
    assert wait_health(900), "app did not come up via LEADFinder.exe"
    print("TEST3 launch PASS (launcher pid", proc.pid, ") health ok, ports:", port_busy(8000), port_busy(5173))
    # second launch while running -> guard
    r = subprocess.run(["LEADFinder.exe"], capture_output=True, text=True, timeout=60)
    assert "already running" in r.stdout
    print("TEST3b second-launch guard PASS")

    # Test 4: in-app quit endpoint with real auth token
    sys.path.insert(0, "backend")
    os.chdir("backend")
    from auth import create_access_token
    from database import async_session
    from models import User
    from sqlalchemy import select
    import asyncio as _aio
    async def _uid():
        async with async_session() as db:
            u = (await db.execute(select(User).limit(1))).scalars().first()
            return str(u.id), u.email
    uid, email = _aio.run(_uid())
    os.chdir("..")
    token = create_access_token({"sub": uid})
    print("quit token for user:", email)
    req = urllib.request.Request("http://localhost:8000/api/system/quit", data=b"", method="POST",
                                 headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req, timeout=10) as resp:
        print("quit endpoint:", resp.status, resp.read().decode())
    t0 = time.time()
    while time.time() - t0 < 90 and (port_busy(8000) or port_busy(5173)):
        time.sleep(1)
    assert not port_busy(8000) and not port_busy(5173), "ports busy after quit"
    proc.wait(timeout=60)
    time.sleep(2)
    print("launcher exited code:", proc.returncode)
    print("chromium procs after quit:", chrom_count())
    assert chrom_count() == 0
    assert not os.path.exists("logs/app_state.json"), "state file not cleaned"
    print("TEST4 in-app quit PASS")
finally:
    if proc.poll() is None:
        subprocess.run(["taskkill", "/T", "/F", "/PID", str(proc.pid)], capture_output=True)
    logf.close()
print("ALL LAUNCHER TESTS PASS")
