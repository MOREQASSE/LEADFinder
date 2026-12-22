import subprocess, sys, time, urllib.request, socket, os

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
        if health() == want: return True
        time.sleep(1)
    return health() == want

def chrom_count():
    out = subprocess.run(["tasklist"], capture_output=True, text=True).stdout
    return sum(1 for ln in out.splitlines() if "chrom" in ln.lower())

def p(msg): print(msg, flush=True)

p(f"start ports8000={port_busy(8000)} 5173={port_busy(5173)}")
assert not port_busy(8000) and not port_busy(5173)

p("STAGE launch via LEADFinder.exe ...")
proc = subprocess.Popen(["LEADFinder.exe"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
try:
    assert wait_health(900), "health never came up"
    p("STAGE launch PASS health ok")

    r = subprocess.run(["LEADFinder.exe"], capture_output=True, text=True, timeout=60)
    p("second-launch guard output tail: " + (r.stdout or "")[-200:].replace("\n", " | "))
    assert "already running" in r.stdout
    p("STAGE guard PASS")

    sys.path.insert(0, "backend")
    os.chdir("backend")  # config loads .env relative to cwd — match backend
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
    token = create_access_token({"sub": uid})
    os.chdir("..")
    req = urllib.request.Request("http://localhost:8000/api/system/quit", data=b"", method="POST",
                                 headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req, timeout=10) as resp:
        p(f"quit endpoint: {resp.status} {resp.read().decode()}")
    t0 = time.time()
    while time.time() - t0 < 90 and (port_busy(8000) or port_busy(5173)):
        time.sleep(1)
    assert not port_busy(8000) and not port_busy(5173), "ports busy after quit"
    proc.wait(timeout=60)
    time.sleep(2)
    p(f"launcher exited code={proc.returncode} chromium={chrom_count()} state_exists={os.path.exists('logs/app_state.json')}")
    assert chrom_count() == 0
    assert not os.path.exists("logs/app_state.json")
    p("STAGE in-app quit PASS")
finally:
    if proc.poll() is None:
        subprocess.run(["taskkill", "/T", "/F", "/PID", str(proc.pid)], capture_output=True)

# Relaunch + stopper
p("STAGE relaunch for stopper test ...")
proc2 = subprocess.Popen(["LEADFinder.exe"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    assert wait_health(300), "relaunch health failed"
    p("relaunch PASS")
    r = subprocess.run(["LEADFinder-Stop.exe"], capture_output=True, text=True, timeout=120)
    p("stopper tail: " + (r.stdout or "")[-300:].replace("\n", " | "))
    assert not port_busy(8000) and not port_busy(5173), "ports busy after stopper"
    proc2.wait(timeout=30)
    time.sleep(2)
    p(f"chromium after stopper={chrom_count()}")
    assert chrom_count() == 0
    p("STAGE stopper PASS")
finally:
    if proc2.poll() is None:
        subprocess.run(["taskkill", "/T", "/F", "/PID", str(proc2.pid)], capture_output=True)
p("ALL PASS")
