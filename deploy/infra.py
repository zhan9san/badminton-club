#!/usr/bin/env python3
# /// script
# requires-python = ">=3.11"
# dependencies = ["pyyaml>=6"]
# ///
"""Check or apply the Cloudflare and Resend setup described in deploy/infra.yaml.

    uv run deploy/infra.py check     # read only; exit code 1 if anything is off
    uv run deploy/infra.py apply     # create or update what doesn't match
    uv run deploy/infra.py turnstile-keys | ...   # used by deploy/server-env.sh

Cloudflare: the zone, the tunnel (exists, connector healthy, routes), the DNS
records for routed hostnames, other DNS records, the Turnstile bot-check
widget, the One-time PIN login method, the allowed-emails policies and the
Access applications.

Resend: the sending domain, its settings, the DNS records Resend asks for
(added in Cloudflare) and its verification.

Then it checks from outside that each Access application asks for sign-in and
that every other routed site answers. Running apply twice changes nothing the
second time. The API keys and the Turnstile secret key are never printed to a
terminal.

Started as a copy of the mathwork repo's deploy/cloudflare.py, extended with
the other DNS records, Turnstile, Resend and the outside check of open sites.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

import yaml

API = "https://api.cloudflare.com/client/v4"
HERE = Path(__file__).resolve().parent
TOKEN_FILE = Path.home() / ".config" / "xiti" / "cloudflare-token"
CATCH_ALL = {"service": "http_status:404"}
RESEND_API = "https://api.resend.com"
# A full-access key, kept on the laptop only. The server has its own key that can only send.
RESEND_KEY_FILE = Path.home() / ".config" / "xiti" / "resend-admin-key"


class ApiError(RuntimeError):
    pass


class CloudflareError(ApiError):
    pass


class ResendError(ApiError):
    pass


# --------------------------------------------------------------------- API


class Client:
    def __init__(self, token: str) -> None:
        self.token = token

    def call(self, method: str, path: str, body: Any = None) -> Any:
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(
            API + path,
            data=data,
            method=method,
            headers={"Authorization": f"Bearer {self.token}", "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                payload = json.load(resp)
        except urllib.error.HTTPError as exc:
            try:
                payload = json.load(exc)
            except json.JSONDecodeError:
                raise CloudflareError(f"{method} {path}: HTTP {exc.code}") from exc
        except urllib.error.URLError as exc:
            raise CloudflareError(f"{method} {path}: {exc.reason}") from exc
        if not payload.get("success", False):
            msgs = "; ".join(f"{e.get('code')}: {e.get('message')}" for e in payload.get("errors", []))
            raise CloudflareError(f"{method} {path}: {msgs or 'request failed'}")
        return payload.get("result")


class Resend:
    def __init__(self, key: str) -> None:
        self.key = key

    def call(self, method: str, path: str, body: Any = None) -> Any:
        data = json.dumps(body).encode() if body is not None else None
        for attempt in range(3):
            req = urllib.request.Request(
                RESEND_API + path,
                data=data,
                method=method,
                headers={
                    "Authorization": f"Bearer {self.key}",
                    "Content-Type": "application/json",
                    "User-Agent": "badminton-club-infra",
                },
            )
            try:
                with urllib.request.urlopen(req, timeout=30) as resp:
                    raw = resp.read()
                    return json.loads(raw) if raw else {}
            except urllib.error.HTTPError as exc:
                if exc.code == 429 and attempt < 2:  # rate limit: a few requests a second
                    time.sleep(1)
                    continue
                try:
                    payload = json.load(exc)
                except json.JSONDecodeError:
                    raise ResendError(f"{method} {path}: HTTP {exc.code}") from exc
                raise ResendError(f"{method} {path}: {payload.get('name')}: {payload.get('message')}") from exc
            except urllib.error.URLError as exc:
                raise ResendError(f"{method} {path}: {exc.reason}") from exc
        raise ResendError(f"{method} {path}: rate limited")


def load_resend_key() -> str:
    key = os.environ.get("RESEND_ADMIN_KEY", "").strip()
    if not key and RESEND_KEY_FILE.exists():
        key = RESEND_KEY_FILE.read_text().strip()
    if not key:
        sys.exit(f"No Resend key: set RESEND_ADMIN_KEY or save a full-access key to {RESEND_KEY_FILE} (chmod 600).")
    return key


def load_token() -> str:
    token = os.environ.get("CF_API_TOKEN", "").strip()
    if not token and TOKEN_FILE.exists():
        token = TOKEN_FILE.read_text().strip()
    if not token:
        sys.exit(f"No API token: set CF_API_TOKEN or save it to {TOKEN_FILE} (chmod 600).")
    return token


def load_emails(policy: dict[str, Any], base: Path) -> list[str]:
    """Emails listed in the YAML plus those in emails_file (relative to the YAML)."""
    raw: list[str] = list(policy.get("emails") or [])
    if policy.get("emails_file"):
        path = base / Path(os.path.expanduser(policy["emails_file"]))
        if not path.exists():
            sys.exit(f"Emails file not found: {path} (one address per line)")
        raw += path.read_text().splitlines()
    emails = sorted({e.strip().lower() for e in raw if e.strip() and not e.strip().startswith("#")})
    if not emails or any("@" not in e for e in emails):
        sys.exit(f"Policy '{policy.get('name')}' needs valid email addresses.")
    return emails


# ------------------------------------------------------------------ report


@dataclass
class Report:
    apply: bool
    problems: int = 0
    changes: int = 0
    lines: list[str] = field(default_factory=list)

    def ok(self, what: str) -> None:
        print(f"  OK    {what}")

    def fail(self, what: str, hint: str = "") -> None:
        """Something apply can't fix: the user has to act."""
        self.problems += 1
        print(f"  FAIL  {what}" + (f"\n        -> {hint}" if hint else ""))

    def drift(self, what: str, fix: Callable[[], None], after: str = "") -> None:
        """Something that doesn't match; apply fixes it, then shows the `after` note."""
        if self.apply:
            fix()
            self.changes += 1
            print(f"  FIXED {what}" + (f"\n        -> {after}" if after else ""))
        else:
            self.problems += 1
            print(f"  DIFF  {what}  (apply will fix)")


# ------------------------------------------------------------------ checks


def norm_ingress(rule: dict[str, Any]) -> tuple[str, str, str]:
    return (rule.get("hostname", ""), rule.get("path", ""), rule.get("service", ""))


def check_zone(cf: Client, r: Report, name: str) -> str | None:
    zones = cf.call("GET", f"/zones?name={name}") or []
    if not zones:
        r.fail(f"zone {name} not found", "Add or register the domain in this Cloudflare account.")
        return None
    zone = zones[0]
    if zone.get("status") != "active":
        r.fail(f"zone {name} is {zone.get('status')}", "Finish activating the domain in Cloudflare.")
    else:
        r.ok(f"zone {name} active")
    return zone["id"]


def check_tunnel(cf: Client, r: Report, acct: str, cfg: dict[str, Any]) -> str | None:
    name = cfg["name"]
    tunnels = cf.call("GET", f"/accounts/{acct}/cfd_tunnel?name={name}&is_deleted=false") or []
    if not tunnels:
        r.fail(f"tunnel {name} not found",
               "Check the name in Networking > Tunnels. If it is there, the token lacks the "
               "'Account > Cloudflare Tunnel' permission (Cloudflare then returns an empty list).")
        return None
    tunnel = tunnels[0]
    status = tunnel.get("status")
    if status == "healthy":
        r.ok(f"tunnel {name} healthy")
    else:
        r.fail(f"tunnel {name} is {status}", "Check the cloudflared service on the server: systemctl status cloudflared")
    return tunnel["id"]


def check_routes(cf: Client, r: Report, acct: str, tunnel_id: str, routes: list[dict[str, Any]]) -> None:
    current = (cf.call("GET", f"/accounts/{acct}/cfd_tunnel/{tunnel_id}/configurations") or {}).get("config") or {}
    ingress: list[dict[str, Any]] = [rule for rule in current.get("ingress") or [] if rule.get("hostname")]
    wanted = {rt["hostname"]: {"hostname": rt["hostname"], "service": rt["service"]} for rt in routes}
    mismatched = [
        h for h, rule in wanted.items()
        if not any(norm_ingress(x) == norm_ingress(rule) for x in ingress)
    ]
    for h in wanted:
        if h not in mismatched:
            r.ok(f"route {h} -> {wanted[h]['service']}")
    if not mismatched:
        return

    def fix() -> None:
        kept = [x for x in ingress if x.get("hostname") not in wanted]  # other hostnames stay
        new = {**current, "ingress": kept + list(wanted.values()) + [CATCH_ALL]}
        cf.call("PUT", f"/accounts/{acct}/cfd_tunnel/{tunnel_id}/configurations", {"config": new})

    r.drift(f"routes {', '.join(mismatched)} missing or different on the tunnel", fix)


def check_dns(cf: Client, r: Report, zone_id: str, zone: str, tunnel_id: str, hostname: str) -> None:
    target = f"{tunnel_id}.cfargotunnel.com"
    records = cf.call("GET", f"/zones/{zone_id}/dns_records?name={hostname}") or []
    body = {"type": "CNAME", "name": hostname, "content": target, "proxied": True, "ttl": 1}
    match = [x for x in records if x.get("type") == "CNAME"]
    if match and match[0].get("content") == target and match[0].get("proxied"):
        r.ok(f"DNS {hostname} -> tunnel (proxied)")
        return
    if records and not match:
        r.fail(f"DNS {hostname} has other records ({', '.join(x['type'] for x in records)})",
               "Delete them in DNS settings so the tunnel's CNAME can be created.")
        return
    if match:
        r.drift(f"DNS {hostname} points elsewhere or isn't proxied",
                lambda: cf.call("PUT", f"/zones/{zone_id}/dns_records/{match[0]['id']}", body))
    else:
        r.drift(f"DNS {hostname} missing", lambda: cf.call("POST", f"/zones/{zone_id}/dns_records", body))


def unquote(content: str) -> str:
    """TXT content without the quotes Cloudflare may add around it."""
    return content[1:-1] if len(content) >= 2 and content[0] == content[-1] == '"' else content


def check_record(cf: Client, r: Report, zone_id: str, rec: dict[str, Any]) -> None:
    """One DNS record that isn't for the tunnel, such as an email record. A name may
    hold one record of each type; a different one of that type is replaced."""
    kind, name, content = rec["type"].upper(), rec["name"], str(rec["content"])
    body: dict[str, Any] = {"type": kind, "name": name, "content": content, "ttl": 1, "proxied": False}
    if "priority" in rec:
        body["priority"] = int(rec["priority"])
    label = f"DNS {kind} {name}"
    same_type = [x for x in cf.call("GET", f"/zones/{zone_id}/dns_records?name={name}&type={kind}") or []]
    good = [x for x in same_type if unquote(x.get("content", "")) == content
            and ("priority" not in body or x.get("priority") == body["priority"])]
    if good:
        r.ok(label)
    elif len(same_type) > 1:
        r.fail(f"{label} has {len(same_type)} other records", "Delete the wrong ones in DNS settings, then run apply.")
    elif same_type:
        r.drift(f"{label} differs",
                lambda: cf.call("PUT", f"/zones/{zone_id}/dns_records/{same_type[0]['id']}", body))
    else:
        r.drift(f"{label} missing", lambda: cf.call("POST", f"/zones/{zone_id}/dns_records", body))


def find_widget(cf: Client, acct: str, name: str) -> dict[str, Any] | None:
    widgets = cf.call("GET", f"/accounts/{acct}/challenges/widgets?per_page=100") or []
    return next((w for w in widgets if w.get("name") == name), None)


def check_turnstile(cf: Client, r: Report, acct: str, cfg: dict[str, Any]) -> None:
    body = {"name": cfg["name"], "domains": sorted(cfg["domains"]), "mode": cfg.get("mode", "managed")}
    existing = find_widget(cf, acct, cfg["name"])
    if existing is None:
        r.drift(f"Turnstile widget '{cfg['name']}' missing",
                lambda: cf.call("POST", f"/accounts/{acct}/challenges/widgets", body))
        return
    sitekey = existing["sitekey"]
    if sorted(existing.get("domains") or []) == body["domains"] and existing.get("mode") == body["mode"]:
        r.ok(f"Turnstile widget '{cfg['name']}' for {', '.join(body['domains'])} (site key {sitekey})")
    else:
        r.drift(f"Turnstile widget '{cfg['name']}' differs (domains or mode)",
                lambda: cf.call("PUT", f"/accounts/{acct}/challenges/widgets/{sitekey}", body))


def resend_record_name(name: str, domain: str, zone: str) -> str:
    """Resend names records relative to the domain or to the zone ('send' or
    'send.bm' for bm.xiti.fyi); Cloudflare wants the full name."""
    if name == zone or name.endswith("." + zone):
        return name
    sub = domain[: -len(zone) - 1] if domain != zone else ""
    if sub and (name == sub or name.endswith("." + sub)):
        return f"{name}.{zone}"
    return f"{name}.{domain}"


def check_resend(cf: Client, rs: Resend, r: Report, zone_id: str, zone: str, cfg: dict[str, Any]) -> None:
    domain = cfg["domain"]
    region = cfg.get("region", "us-east-1")
    settings = {
        "open_tracking": bool(cfg.get("open_tracking", False)),
        "click_tracking": bool(cfg.get("click_tracking", False)),
        "tls": cfg.get("tls", "opportunistic"),
    }
    found = next((d for d in rs.call("GET", "/domains").get("data") or [] if d.get("name") == domain), None)
    if found is None:
        created: dict[str, Any] = {}
        r.drift(f"Resend domain {domain} missing",
                lambda: created.update(rs.call("POST", "/domains", {"name": domain, "region": region, **settings})))
        if not created:
            print("        (its DNS records are known once the domain exists)")
            return
        domain_id = created["id"]
    else:
        domain_id = found["id"]

    info = rs.call("GET", f"/domains/{domain_id}")
    if info.get("region") != region:
        r.fail(f"Resend domain {domain} sends from region {info.get('region')}, not {region}",
               "The region can't be changed: put it in the YAML, or delete the domain in Resend and run apply.")
    elif found is not None:
        r.ok(f"Resend domain {domain} ({region})")
    # Resend doesn't return every setting (not TLS, for one): check those it does.
    shown = {k: v for k, v in settings.items() if k in info}
    differ = [k for k, v in shown.items() if info[k] != v]
    if differ:
        r.drift(f"Resend settings differ ({', '.join(differ)})",
                lambda: rs.call("PATCH", f"/domains/{domain_id}", settings))
    else:
        r.ok("Resend settings: " + ", ".join(f"{k} {v}" for k, v in shown.items()))

    for rec in info.get("records") or []:
        wanted: dict[str, Any] = {
            "type": rec["type"],
            "name": resend_record_name(rec["name"], domain, zone),
            "content": unquote(str(rec["value"])),
        }
        if rec.get("priority") is not None:
            wanted["priority"] = rec["priority"]
        guard(r, f"DNS {wanted['type']} {wanted['name']}", check_record, cf, r, zone_id, wanted)

    status = info.get("status")
    if status == "verified":
        r.ok(f"Resend domain {domain} verified")
    elif status == "pending":
        r.fail(f"Resend domain {domain} is being verified", "Resend is checking the records: run check again in a few minutes.")
    else:
        r.drift(f"Resend domain {domain} not verified ({status})",
                lambda: rs.call("POST", f"/domains/{domain_id}/verify"),
                after="Resend is checking the records: run check again in a few minutes.")


def check_login(cf: Client, r: Report, acct: str, kind: str) -> str | None:
    for idp in cf.call("GET", f"/accounts/{acct}/access/identity_providers") or []:
        if idp.get("type") == kind:
            r.ok(f"login method {kind}")
            return idp["id"]
    created: dict[str, Any] = {}

    def fix() -> None:
        created.update(cf.call("POST", f"/accounts/{acct}/access/identity_providers",
                               {"name": "One-time PIN", "type": kind, "config": {}}))

    r.drift(f"login method {kind} missing", fix)
    return created.get("id")


def check_policy(cf: Client, r: Report, acct: str, pol: dict[str, Any], session: str, base: Path) -> str | None:
    emails = load_emails(pol, base)
    body = {
        "name": pol["name"],
        "decision": "allow",
        "include": [{"email": {"email": e}} for e in emails],
        "session_duration": session,
    }
    existing = next((p for p in cf.call("GET", f"/accounts/{acct}/access/policies") or []
                     if p.get("name") == pol["name"]), None)
    if existing is None:
        created: dict[str, Any] = {}
        r.drift(f"policy '{pol['name']}' missing ({len(emails)} emails)",
                lambda: created.update(cf.call("POST", f"/accounts/{acct}/access/policies", body)))
        return created.get("id")
    have = sorted((rule.get("email") or {}).get("email", "").lower() for rule in existing.get("include") or [])
    other_rules = [rule for rule in existing.get("include") or [] if "email" not in rule]
    if existing.get("decision") == "allow" and have == emails and not other_rules \
            and existing.get("session_duration") == session:
        r.ok(f"policy '{pol['name']}' allows exactly {len(emails)} emails")
    else:
        r.drift(f"policy '{pol['name']}' differs (emails, rules or session)",
                lambda: cf.call("PUT", f"/accounts/{acct}/access/policies/{existing['id']}", body))
    return existing["id"]


def check_app(cf: Client, r: Report, acct: str, app: dict[str, Any], idp: str | None, policy: str | None) -> None:
    session = app.get("session_duration", "24h")
    body = {
        "name": app["name"],
        "domain": app["domain"],
        "type": "self_hosted",
        "session_duration": session,
        "allowed_idps": [idp] if idp else [],
        "auto_redirect_to_identity": bool(idp),
        "policies": [{"id": policy, "precedence": 1}] if policy else [],
    }
    existing = next((a for a in cf.call("GET", f"/accounts/{acct}/access/apps") or []
                     if a.get("domain") == app["domain"]), None)
    if existing is None:
        r.drift(f"Access application for {app['domain']} missing",
                lambda: cf.call("POST", f"/accounts/{acct}/access/apps", body))
        return
    linked = [p.get("id") if isinstance(p, dict) else p for p in existing.get("policies") or []]
    good = (
        existing.get("type") == "self_hosted"
        and existing.get("session_duration") == session
        and (not idp or existing.get("allowed_idps") == [idp])
        and (not policy or linked == [policy])
    )
    if good:
        r.ok(f"Access application for {app['domain']}")
    else:
        r.drift(f"Access application for {app['domain']} differs (login, policy or session)",
                lambda: cf.call("PUT", f"/accounts/{acct}/access/apps/{existing['id']}", body))


BROWSER_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 "
        "(KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9",
}


def fetch_from_outside(domain: str) -> tuple[int, str, str]:
    """Status, Location and the start of the body of https://domain/, like a phone browser."""

    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args: Any, **kwargs: Any) -> None:  # noqa: ARG002
            return None

    opener = urllib.request.build_opener(NoRedirect)
    # Ask like a phone browser: Cloudflare's Browser Integrity Check answers
    # Python's default User-Agent with 403 (error 1010).
    req = urllib.request.Request(f"https://{domain}/", headers=BROWSER_HEADERS)
    try:
        resp = opener.open(req, timeout=20)
        return resp.status, resp.headers.get("Location", ""), ""
    except urllib.error.HTTPError as exc:
        return exc.code, exc.headers.get("Location", ""), exc.read(2000).decode("utf-8", "replace")


def check_site_from_outside(r: Report, domain: str) -> None:
    """A site without Cloudflare Access must answer, not show a Cloudflare error page."""
    try:
        status, _, body = fetch_from_outside(domain)
    except urllib.error.URLError as exc:
        r.fail(f"https://{domain} unreachable: {exc.reason}")
        return
    if status < 500:
        r.ok(f"https://{domain} answers ({status})")
    elif "1010" in body:
        r.fail(f"https://{domain} answered {status}: Cloudflare blocked this script as a bot",
               "Open the site in a browser to check it by hand.")
    else:
        r.fail(f"https://{domain} answered {status}: the app isn't answering behind the tunnel",
               "Check the app's service on the server, and the route's port.")


def check_signin_from_outside(r: Report, domain: str) -> None:
    """Without credentials, the site must redirect to Cloudflare's sign-in."""
    try:
        status, location, body = fetch_from_outside(domain)
    except urllib.error.URLError as exc:
        r.fail(f"https://{domain} unreachable: {exc.reason}")
        return
    if status in (301, 302, 303, 307) and "cloudflareaccess.com" in location:
        r.ok(f"https://{domain} asks for sign-in")
    elif "1010" in body:
        r.fail(f"https://{domain} answered {status}: Cloudflare blocked this script as a bot",
               "Open the site in a browser to check the sign-in by hand.")
    else:
        r.fail(f"https://{domain} answered {status} without asking for sign-in",
               "Run apply; if it persists, check the Access application in the dashboard.")


# -------------------------------------------------------------------- main


def account_id(cf: Client, given: str | None) -> str:
    if given:
        return given
    accounts = cf.call("GET", "/accounts") or []
    if len(accounts) == 1:
        return accounts[0]["id"]
    names = ", ".join(f"{a['name']} ({a['id']})" for a in accounts) or "none visible to this token"
    sys.exit(f"Set account_id in the YAML; accounts: {names}")


PERMISSION_HINT = (
    "The API token is probably missing a permission for this step. Edit the token "
    "(My Profile > API Tokens) and compare with the list in deploy/infra.yaml."
)
RESEND_KEY_HINT = f"Resend needs a full-access key here, saved to {RESEND_KEY_FILE}."


def guard(r: Report, label: str, fn: Callable[..., Any], *args: Any) -> Any:
    """Run one check; an API error fails that check instead of the whole run."""
    try:
        return fn(*args)
    except ResendError as exc:
        msg = str(exc)
        hint = RESEND_KEY_HINT if ("restricted_api_key" in msg or "invalid_api_key" in msg) else ""
        r.fail(f"{label}: {msg.split(': ', 1)[-1]}", hint)
        return None
    except CloudflareError as exc:
        msg = str(exc)
        hint = PERMISSION_HINT if ("10000" in msg or "Authentication" in msg or "403" in msg) else ""
        r.fail(f"{label}: {msg.split(': ', 1)[-1]}", hint)
        return None


def run(cfg: dict[str, Any], apply: bool, base: Path = HERE) -> Report:
    cf = Client(load_token())
    r = Report(apply)
    acct = account_id(cf, cfg.get("account_id"))

    print("Domain and tunnel")
    zone_id = guard(r, "zone", check_zone, cf, r, cfg["zone"])
    tunnel_cfg = cfg.get("tunnel")
    if tunnel_cfg:
        tunnel_id = guard(r, "tunnel", check_tunnel, cf, r, acct, tunnel_cfg)
        if tunnel_id:
            guard(r, "tunnel routes", check_routes, cf, r, acct, tunnel_id, tunnel_cfg.get("routes", []))
            if zone_id:
                for route in tunnel_cfg.get("routes", []):
                    guard(r, f"DNS {route['hostname']}", check_dns, cf, r, zone_id, cfg["zone"],
                          tunnel_id, route["hostname"])

    if zone_id and cfg.get("dns_records"):
        print("Other DNS records")
        for rec in cfg["dns_records"]:
            guard(r, f"DNS {rec['type']} {rec['name']}", check_record, cf, r, zone_id, rec)

    if zone_id and cfg.get("resend"):
        print("Email (Resend)")
        rs = Resend(load_resend_key())
        guard(r, "Resend", check_resend, cf, rs, r, zone_id, cfg["zone"], cfg["resend"])

    if cfg.get("turnstile"):
        print("Bot check (Turnstile)")
        guard(r, "Turnstile widget", check_turnstile, cf, r, acct, cfg["turnstile"])

    access = cfg.get("access") or {}
    if access:
        print("Sign-in (Cloudflare Access)")
        idp = guard(r, "login method", check_login, cf, r, acct, access.get("login_method", "onetimepin"))
        for app in access.get("applications", []):
            policy = guard(r, "policy", check_policy, cf, r, acct, app["policy"],
                           app.get("session_duration", "24h"), base)
            guard(r, f"Access application {app['domain']}", check_app, cf, r, acct, app, idp, policy)

    protected = {app["domain"] for app in access.get("applications", [])}
    open_sites = [rt["hostname"] for rt in (tunnel_cfg or {}).get("routes", []) if rt["hostname"] not in protected]
    if protected or open_sites:
        print("From outside")
        for app in access.get("applications", []):
            check_signin_from_outside(r, app["domain"])
        for host in open_sites:
            check_site_from_outside(r, host)
    return r


def turnstile_keys(cfg: dict[str, Any]) -> None:
    """Print the widget's keys as TURNSTILE_SITE_KEY=... lines for the app's settings."""
    if sys.stdout.isatty():
        sys.exit("This prints the Turnstile secret key: pipe it instead, as deploy/server-env.sh does.")
    if not cfg.get("turnstile"):
        sys.exit("No turnstile section in the YAML.")
    cf = Client(load_token())
    acct = account_id(cf, cfg.get("account_id"))
    widget = find_widget(cf, acct, cfg["turnstile"]["name"])
    if widget is None:
        sys.exit(f"Turnstile widget '{cfg['turnstile']['name']}' not found: run apply first.")
    full = cf.call("GET", f"/accounts/{acct}/challenges/widgets/{widget['sitekey']}")
    print(f"TURNSTILE_SITE_KEY={full['sitekey']}")
    print(f"TURNSTILE_SECRET_KEY={full['secret']}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("action", choices=["check", "apply", "turnstile-keys"])
    parser.add_argument("--config", type=Path, default=HERE / "infra.yaml")
    args = parser.parse_args()
    cfg = yaml.safe_load(args.config.read_text())
    if args.action == "turnstile-keys":
        try:
            turnstile_keys(cfg)
        except ApiError as exc:
            sys.exit(f"API error: {exc}")
        return
    try:
        r = run(cfg, apply=args.action == "apply", base=args.config.resolve().parent)
    except ApiError as exc:
        sys.exit(f"API error: {exc}")
    if args.action == "apply":
        print(f"\n{r.changes} change(s) made; {r.problems} problem(s) need you.")
    else:
        print(f"\n{'All in place.' if not r.problems else f'{r.problems} item(s) not in place.'}")
    sys.exit(1 if r.problems else 0)


if __name__ == "__main__":
    main()
