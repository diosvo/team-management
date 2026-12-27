"""Security page for the live traffic reports: scores the IPs of both sites.

Usage: python3 server.py <port> <work-dir> <window> <ssh-host> <ban-ssh-host> [--geo <file.mmdb>]
- Serves <work-dir>/page.js, bundled from page/ by traffic-live.sh.
- Reads <work-dir>/{portal,intro}.requests, which traffic-live.sh keeps filling.
- Reads current fail2ban bans over SSH every minute and when the page asks; never changes them.
- Puts <ban-ssh-host> in the ban commands that the page copies; never signs in there.
- Listens on 127.0.0.1 only: the data holds visitor IPs.
"""

import argparse
import ipaddress
import json
import re
import subprocess
import threading
import time
from collections import Counter, defaultdict, deque
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
SITES = ("portal", "intro")
VIETNAM = timezone(timedelta(hours=7))
JAIL = "team-portal-probe"
BAN_REFRESH_SECONDS = 60
# Expired requests are dropped at most this often.
EXPIRE_SECONDS = 60
UNITS = {"m": 60, "h": 3600, "d": 86400}
# Shortest time between two reads, however often the page asks.
BAN_PAUSE_SECONDS = 3
# Chakra UI adds its styles inline.
CONTENT_POLICY = "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"

# URLs neither site serves; only scanners ask for them.
PROBE = re.compile(
    r"/\.(env|git|svn|hg|aws|ssh|vscode|htaccess|htpasswd|ds_store)"
    r"|\.(php\d?|aspx?|jsp|sql|bak)(/|$)"
    r"|/wp-|/phpmyadmin|/cgi-bin/|/actuator|/server-status"
    r"|/api/(env|config)$",
    re.IGNORECASE,
)
# Portal pages that answer 200 only after signing in.
MEMBER_PAGE = re.compile(
    r"^/(dashboard|attendance|roster|training|matches|assets|accounts|reports|profile)(/|$)"
)
SIGN_IN = "/api/auth/sign-in"

HIGH = 50
MEDIUM = 25
FLAGGED = ("high", "medium")


class GeoDatabase:
    """Minimal reader for a country .mmdb file (MaxMind DB format 2): no floats or bytes."""

    MARKER = b"\xab\xcd\xefMaxMind.com"

    def __init__(self, path):
        self.data = Path(path).read_bytes()
        start = self.data.rindex(self.MARKER) + len(self.MARKER)
        meta, _ = self._decode(start, start)
        self.nodes = meta["node_count"]
        self.bits = meta["record_size"]
        self.ip_version = meta["ip_version"]
        self.tree_size = self.nodes * self.bits // 4
        self.base = self.tree_size + 16

    def _record(self, node, side):
        width = self.bits // 4
        raw = self.data[node * width : (node + 1) * width]
        if self.bits == 24:
            return int.from_bytes(raw[side * 3 : side * 3 + 3], "big")
        if self.bits == 28:
            high = raw[3] >> 4 if side == 0 else raw[3] & 0x0F
            low = raw[0:3] if side == 0 else raw[4:7]
            return (high << 24) | int.from_bytes(low, "big")
        return int.from_bytes(raw[side * 4 : side * 4 + 4], "big")

    def _decode(self, at, base):
        control = self.data[at]
        at += 1
        kind = control >> 5
        if kind == 1:
            size = (control >> 3) & 3
            value = control & 7
            raw = int.from_bytes(self.data[at : at + size + 1], "big")
            offsets = (0, 2048, 526336, 0)
            pointer = raw if size == 3 else (value << (8 * (size + 1))) + raw
            target, _ = self._decode(base + pointer + offsets[size], base)
            return target, at + size + 1
        if kind == 0:
            kind = self.data[at] + 7
            at += 1
        size = control & 0x1F
        if size >= 29:
            extra = size - 28
            raw = int.from_bytes(self.data[at : at + extra], "big")
            size = (29, 285, 65821)[extra - 1] + raw
            at += extra
        if kind == 7:
            result = {}
            for _ in range(size):
                key, at = self._decode(at, base)
                result[key], at = self._decode(at, base)
            return result, at
        if kind == 11:
            items = []
            for _ in range(size):
                item, at = self._decode(at, base)
                items.append(item)
            return items, at
        if kind == 14:
            return bool(size), at
        raw = self.data[at : at + size]
        at += size
        if kind == 2:
            return raw.decode("utf-8", "replace"), at
        return int.from_bytes(raw, "big"), at

    def country(self, ip):
        """Returns (code, English name); (None, None) if unknown."""
        address = ipaddress.ip_address(ip)
        value, length = int(address), address.max_prefixlen
        if address.version == 6 and self.ip_version == 4:
            return None, None
        if address.version == 4 and self.ip_version == 6:
            length = 128
        node = 0
        for shift in range(length - 1, -1, -1):
            node = self._record(node, (value >> shift) & 1)
            if node >= self.nodes:
                break
        if node <= self.nodes:
            return None, None
        record, _ = self._decode(node - self.nodes + self.tree_size, self.base)
        country = record.get("country") or {}
        return country.get("iso_code"), (country.get("names") or {}).get("en")


class Visitor:
    """Everything one IP did on both sites."""

    def __init__(self):
        self.requests = Counter()
        self.probes = Counter()
        self.served = {}
        self.not_found = 0
        self.rejected_posts = 0
        self.failed_sign_ins = 0
        self.guessed_password = False
        self.signed_in = False
        self.agents = Counter()
        self.paths = Counter()
        self.first = None
        self.last = None
        self.burst = 0
        self.burst_at = None
        self.hours = Counter()
        self.recent = {site: deque() for site in SITES}

    @property
    def suspicious(self):
        return bool(self.probes or self.rejected_posts >= 3)

    def add(self, site, entry):
        request = entry["request"]
        path = request["uri"].split("?")[0]
        method, status, at = request["method"], entry["status"], entry["ts"]
        self.requests[site] += 1
        self.first = at if self.first is None else min(self.first, at)
        self.last = at if self.last is None else max(self.last, at)
        agent = (request.get("headers", {}).get("User-Agent") or ["(empty)"])[0]
        self.agents[agent[:200]] += 1
        self.paths[(site, method, path[:200], status)] += 1

        self._add_burst(site, at)
        self.hours[(site, int(at // 3600) * 3600)] += 1

        if PROBE.search(path):
            self.probes[site] += 1
            if status == 200 and entry.get("size", 0) > 0:
                self.served[(site, path[:200])] = entry["size"]
        if status == 404:
            self.not_found += 1
        if path.startswith(SIGN_IN):
            self._add_sign_in(status)
        elif method not in ("GET", "HEAD", "OPTIONS") and status >= 400:
            self.rejected_posts += 1
        if site == "portal" and status == 200 and MEMBER_PAGE.match(path):
            self.signed_in = True

    def _add_burst(self, site, at):
        window = self.recent[site]
        window.append(at)
        while at - window[0] > 60:
            window.popleft()
        if len(window) > self.burst:
            self.burst, self.burst_at = len(window), at

    def _add_sign_in(self, status):
        if status == 200:
            self.signed_in = True
            self.guessed_password |= self.failed_sign_ins >= 5
        elif status in (400, 401, 403, 429):
            self.failed_sign_ins += 1


def network(ip):
    address = ipaddress.ip_address(ip)
    prefix = 24 if address.version == 4 else 48
    return str(ipaddress.ip_network(f"{ip}/{prefix}", strict=False))


# https://www.cloudflare.com/ips, plus 104.28.0.0/16: exits of WARP and iCloud Private Relay.
CLOUDFLARE = [
    ipaddress.ip_network(block)
    for block in (
        "173.245.48.0/20 103.21.244.0/22 103.22.200.0/22 103.31.4.0/22 141.101.64.0/18 "
        "108.162.192.0/18 190.93.240.0/20 188.114.96.0/20 197.234.240.0/22 198.41.128.0/17 "
        "162.158.0.0/15 104.16.0.0/13 104.24.0.0/14 172.64.0.0/13 131.0.72.0/22 104.28.0.0/16"
    ).split()
]


def is_shared(ip):
    address = ipaddress.ip_address(ip)
    return any(address in block for block in CLOUDFLARE)


def plural(count, noun):
    return f"{count} {noun}" if count == 1 else f"{count} {noun}s"


def strong_signs(visitor):
    """Returns [(points, reason)] for clear signs of probing."""
    signs = []
    probes = sum(visitor.probes.values())
    if visitor.served:
        signs.append((60, f"{plural(len(visitor.served), 'probe URL')} returned content"))
    if probes:
        value = 50 if probes >= 20 else 30 if probes >= 5 else 10
        signs.append((value, f"{plural(probes, 'request')} to probe URLs"))
    if visitor.failed_sign_ins >= 5:
        signs.append((50, f"{visitor.failed_sign_ins} failed sign-ins"))
    if visitor.rejected_posts >= 3:
        value = 50 if visitor.rejected_posts >= 10 else 25
        signs.append((value, f"{visitor.rejected_posts} rejected POSTs"))
    if visitor.not_found >= 50:
        signs.append((20, f"404: {visitor.not_found}"))
    return signs


def weak_signs(visitor, neighbours):
    """Returns [(points, reason)]; members load pages fast, crawlers change names too."""
    signs = []
    if len(visitor.agents) >= 5:
        signs.append((20, f"Used {len(visitor.agents)} browser names"))
    if visitor.burst >= 60:
        signs.append((10, f"{visitor.burst} reqs / 1 min"))
    if neighbours >= 3:
        signs.append((15, f"{neighbours} suspicious IPs in the same network"))
    if all(visitor.probes[site] for site in SITES):
        signs.append((20, "Probed both sites"))
    return signs


def score(visitor, neighbours):
    """Returns (points up to 100, reasons)."""
    probes = sum(visitor.probes.values())
    # A member can mistype a URL or two.
    if visitor.signed_in and probes < 5 and visitor.failed_sign_ins < 5:
        return 0, []
    signs = strong_signs(visitor)
    # Weak signs only count next to a strong one.
    if signs:
        signs += weak_signs(visitor, neighbours)
    return min(sum(points for points, _ in signs), 100), [reason for _, reason in signs]


def pick(entry):
    """Keeps only the fields that are counted; raises if one is missing or invalid."""
    request = entry["request"]
    ipaddress.ip_address(request["client_ip"])
    agents = request.get("headers", {}).get("User-Agent")
    return {
        "ts": float(entry["ts"]),
        "status": int(entry["status"]),
        "size": entry.get("size", 0),
        "request": {
            **{key: request[key] for key in ("client_ip", "method", "uri")},
            "headers": {"User-Agent": agents} if agents else {},
        },
    }


class Traffic:
    def __init__(self, work, window, geo, host, ban_host):
        self.files = {site: Path(work) / f"{site}.requests" for site in SITES}
        self.offsets = dict.fromkeys(SITES, 0)
        self.window = window
        self.seconds = int(window[:-1]) * UNITS[window[-1]]
        self.events = []
        self.geo = geo
        self.host = host
        self.ban_host = ban_host
        self.countries = {}
        self.reset()
        self.bans = None
        self.jail_logs = []
        self.jail_asked = threading.Event()
        self.lock = threading.Lock()

    def reset(self):
        """Sets every count back to zero."""
        self.oldest = float("inf")
        self.visitors = defaultdict(Visitor)
        self.sites = {
            site: {
                "requests": 0,
                "visitors": set(),
                "errors4": 0,
                "errors5": 0,
                "ips": set(),
            }
            for site in SITES
        }

    def expire(self, now):
        """Counts again without the requests older than the window."""
        cutoff = now - self.seconds
        if self.oldest >= cutoff - EXPIRE_SECONDS:
            return
        self.events = [event for event in self.events if event[1]["ts"] >= cutoff]
        self.reset()
        for site, entry in self.events:
            self.add(site, entry)

    def read(self):
        """Adds the complete lines written since the last call."""
        for site, file in self.files.items():
            with file.open("rb") as handle:
                handle.seek(self.offsets[site])
                chunk = handle.read()
            chunk = chunk[: chunk.rfind(b"\n") + 1]
            self.offsets[site] += len(chunk)
            for line in chunk.splitlines():
                try:
                    entry = pick(json.loads(line))
                except (ValueError, KeyError, TypeError):
                    continue
                self.events.append((site, entry))
                self.add(site, entry)

    def add(self, site, entry):
        ip = entry["request"]["client_ip"]
        self.oldest = min(self.oldest, entry["ts"])
        self.visitors[ip].add(site, entry)
        totals = self.sites[site]
        agent = (entry["request"].get("headers", {}).get("User-Agent") or [""])[0]
        day = datetime.fromtimestamp(entry["ts"], VIETNAM).date()
        totals["requests"] += 1
        totals["ips"].add(ip)
        if 400 <= entry["status"] < 500:
            totals["errors4"] += 1
        else:
            # Like GoAccess: a visitor needs at least one request that isn't a 4xx.
            totals["visitors"].add((ip, agent, day))
        totals["errors5"] += entry["status"] >= 500

    def country(self, ip):
        if ip not in self.countries:
            self.countries[ip] = self.geo.country(ip) if self.geo else (None, None)
        return self.countries[ip]

    def report(self):
        with self.lock:
            self.read()
            self.expire(time.time())
            groups = Counter(
                network(ip) for ip, visitor in self.visitors.items() if visitor.suspicious
            )
            rows, alerts, levels = [], [], {}
            for ip, visitor in self.visitors.items():
                neighbours = groups[network(ip)] if visitor.suspicious else 0
                points, reasons = score(visitor, neighbours)
                level = "high" if points >= HIGH else "medium" if points >= MEDIUM else "low"
                levels[ip] = level if points else None
                found = self.alerts(ip, visitor)
                alerts += found
                if points or found:
                    rows.append(self.row(ip, visitor, points, level, reasons))
            rows.sort(key=lambda row: (-row["score"], -row["last"]))
            return {
                "window": self.window,
                "updated": time.time(),
                # None until fail2ban is read.
                "banned": None
                if self.bans is None
                else [{"ip": ip, "until": end} for ip, end in self.bans.items()],
                "jailCommand": f"ssh {self.ban_host} fail2ban-client set {JAIL}",
                "jailWatchesIntro": any("/intro/" in log for log in self.jail_logs),
                "timeline": self.timeline(levels),
                "sites": {site: self.summary(site, levels) for site in SITES},
                "alerts": alerts,
                "ips": rows,
            }

    def timeline(self, levels):
        """Requests of flagged IPs per hour and site."""
        hours = defaultdict(lambda: dict.fromkeys(SITES, 0))
        for ip, visitor in self.visitors.items():
            if levels[ip] in FLAGGED:
                for (site, hour), count in visitor.hours.items():
                    hours[hour][site] += count
        return [{"at": hour, **counts} for hour, counts in sorted(hours.items())]

    def alerts(self, ip, visitor):
        code, name = self.country(ip)
        found = [
            {"ip": ip, "text": f"{path} ({site}) returned content, {size} bytes. Check it now."}
            for (site, path), size in visitor.served.items()
        ]
        if visitor.guessed_password:
            found.append({"ip": ip, "text": "Signed in after many failed tries: the password may have been guessed."})
        if visitor.signed_in and code and code != "VN":
            found.append({"ip": ip, "text": f"Signed in from {name}. Ask the member if it was them."})
        if visitor.signed_in and sum(visitor.probes.values()) >= 5:
            found.append({"ip": ip, "text": "Signed in, but also requested many probe URLs."})
        return found

    def row(self, ip, visitor, points, level, reasons):
        shared = is_shared(ip)
        return {
            "ip": ip,
            "score": points,
            "level": level,
            "reasons": reasons + ["Shared Cloudflare IP: a ban can block real visitors"] * shared,
            "code": self.country(ip)[0],
            "requests": dict(visitor.requests),
            "first": visitor.first,
            "last": visitor.last,
            "bannedUntil": (self.bans or {}).get(ip),
            "burst": visitor.burst,
            "burstAt": visitor.burst_at,
            "signedIn": visitor.signed_in,
            "shared": shared,
            "rejectedPosts": visitor.rejected_posts,
            "agents": [agent for agent, _ in visitor.agents.most_common(20)],
            "urls": sorted({path for _, _, path, _ in visitor.paths}),
            "paths": [
                {"site": site, "method": method, "path": path, "status": status, "count": count}
                for (site, method, path, status), count in visitor.paths.most_common(30)
            ],
            "pathCount": len(visitor.paths),
        }

    def summary(self, site, levels):
        totals = self.sites[site]
        flagged = [ip for ip in totals["ips"] if levels[ip] in FLAGGED]
        suspect = sum(self.visitors[ip].requests[site] for ip in flagged)
        countries = Counter()
        for ip, _, _ in totals["visitors"]:
            code, _ = self.country(ip)
            if code:
                countries[code] += 1
        return {
            "requests": totals["requests"],
            "visitors": len(totals["visitors"]),
            "ips": len(totals["ips"]),
            "flaggedIps": len(flagged),
            "flaggedRequests": suspect,
            "probes": sum(self.visitors[ip].probes[site] for ip in totals["ips"]),
            "errors4": totals["errors4"],
            "errors5": totals["errors5"],
            "failedSignIns": sum(self.visitors[ip].failed_sign_ins for ip in totals["ips"])
            if site == "portal"
            else None,
            "countries": [
                {"code": code, "visitors": count} for code, count in countries.most_common(3)
            ],
        }


def read_jail(host):
    """Returns ({ip: end of ban}, log files); (None, []) if the server can't be reached."""
    client = f"fail2ban-client get {JAIL}"
    # Only root may ask fail2ban; the read-only user has sudo for exactly these two.
    command = " ".join(
        f"if [ $(id -u) = 0 ]; then {ask}; else sudo -n {ask}; fi;"
        for ask in (f"{client} banip --with-time", f"{client} logpath")
    )
    try:
        result = subprocess.run(
            ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10", host, command],
            stdin=subprocess.DEVNULL,
            capture_output=True,
            text=True,
            timeout=30,
            check=True,
        )
    except (subprocess.SubprocessError, OSError):
        return None, []
    bans, logs = {}, []
    for line in result.stdout.splitlines():
        ban = re.match(r"(\S+)\s.*= (\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)$", line.strip())
        log = re.search(r"- (/\S+)$", line)
        if ban:
            # The VPS clock runs on UTC.
            end = datetime.strptime(ban[2], "%Y-%m-%d %H:%M:%S")
            bans[ban[1]] = end.replace(tzinfo=timezone.utc).timestamp()
        elif log:
            logs.append(log[1])
    return bans, logs


def watch_jail(traffic):
    while True:
        traffic.jail_asked.clear()
        bans, logs = read_jail(traffic.host)
        with traffic.lock:
            traffic.bans, traffic.jail_logs = bans, logs
        time.sleep(BAN_PAUSE_SECONDS)
        traffic.jail_asked.wait(BAN_REFRESH_SECONDS)


def make_handler(traffic, port, script):
    files = {
        "/": (HERE / "index.html", "text/html"),
        "/page.js": (script, "text/javascript"),
        "/icon.png": (HERE.parents[1] / "public/icon.png", "image/png"),
        "/squiggle.svg": (HERE.parents[1] / "public/squiggle.svg", "image/svg+xml"),
    }
    hosts = {f"localhost:{port}", f"127.0.0.1:{port}"}

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            # Filters live in the query string.
            path = self.path.split("?")[0]
            # Blocks other websites that point their own domain at this address.
            if self.headers.get("Host") not in hosts:
                self.send_error(403)
            elif path == "/data.json":
                if self.path.endswith("?bans"):
                    traffic.jail_asked.set()
                self.reply(json.dumps(traffic.report()).encode(), "application/json")
            elif path in files:
                file, kind = files[path]
                self.reply(file.read_bytes(), kind)
            else:
                self.send_error(404)

        def reply(self, body, kind):
            self.send_response(200)
            self.send_header("Content-Type", f"{kind}; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            # Paths and browser names come from attackers: no inline script can run.
            self.send_header("Content-Security-Policy", CONTENT_POLICY)
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_):
            pass

    return Handler


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("port", type=int)
    parser.add_argument("work")
    parser.add_argument("window")
    parser.add_argument("host")
    parser.add_argument("ban_host")
    parser.add_argument("--geo")
    args = parser.parse_args()
    geo = GeoDatabase(args.geo) if args.geo else None
    traffic = Traffic(args.work, args.window, geo, args.host, args.ban_host)
    threading.Thread(target=watch_jail, args=(traffic,), daemon=True).start()
    handler = make_handler(traffic, args.port, Path(args.work) / "page.js")
    ThreadingHTTPServer(("127.0.0.1", args.port), handler).serve_forever()


if __name__ == "__main__":
    main()
