"""MMC Firestore rules release automation. Never deploy without a fresh SHIP receipt."""
import hashlib
import json
import os
import pathlib
import re
import subprocess
import urllib.error
import urllib.request

PROJECT = "midnight-motor-club"
API = "https://firebaserules.googleapis.com/v1/"
RELEASE = f"projects/{PROJECT}/releases/cloud.firestore"
RECEIPT = ".github/firestore-ship.json"
RULES = "firestore.rules"
RULESET_RE = re.compile(r"projects/(?:midnight-motor-club|693911683571)/rulesets/[A-Za-z0-9_-]+")
HASH_RE = re.compile(r"[0-9a-f]{64}")
COMMIT_RE = re.compile(r"[0-9a-f]{40}")
TOKENIZER = re.compile("//[^\\r\\n]*|/\\*[\\s\\S]*?\\*/|\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*'|[A-Za-z_][A-Za-z_0-9]*|\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?|==|!=|>=|<=|&&|\\|\\||\\s+|.", re.DOTALL)
# One-time diagnostics for the rules manually installed before automation.
KNOWN_BASELINES = {
    "5b18d6fa7cf5f74a25053b5611c78ca461b19f46b67a2cde7cf0510b0a283d95": [
        "b4b4d1dfa8d42bf10ca189cb19d496b8b4457607"
    ],
    "994d3388c7e3dc95e33c49410502da091ff30825ff70bb0b01949f6200429282": [
        "e011d077739c5405a074262fe86ffb51f67fed4e"
    ],
    "6610e43f0089c24204bb34e26b1d9776d83bfb1e09d79792f1a55dea3b44b507": [
        "dd44d4dfedcb404740cfa1661f8a69363585e6c9"
    ],
    "3628d4af1e5195d2fb5cf1f33890cbb5747d4e279d717bca164612ef2aeff44c": [
        "5a907fab2d45620332615df8ebb0f2ab633b5c8f"
    ],
    "a7246734e0bab9157ad9da73a376c41cc6a188858dad55ba0dd4ea1912435cbd": [
        "63c73c13fde69dd9eebdae3a6538ba5841b1d494"
    ],
    "1f52a9b427b1f49464d297b39555fff786db5bd89bb35043c1ca9bda6f8a8ef2": [
        "19ce48cfe7c79ef6dac7b6160b29356437657456"
    ],
    "c9984b8605df5ed85649bd2199f4a1bdcdb8e1d22f2ba326787bcc6333eec7e6": [
        "1544c343124619ba83ef2ba0b8eb174dca577cab"
    ],
    "766fbd9168013b8934448dac2bf89823f88267c0b740821574f11486b0509aba": [
        "0bffc47deaf4013b9108af14aa8cd0bfa7431763"
    ],
    "406be833311f92d9c361d66f19ab4d165401a6c76c1219ed644041acbee8b5f7": [
        "ce667aceeead5eefccc7b60f50ece285a888ac38"
    ],
    "a633d25704626bb384494b9d70d88e53f1d8bf3d61d7ab5da41d07284c29d567": [
        "2dc26d7b3338c7c28f38cc2243a5c728c768d515"
    ],
    "08560ddbe00789b8ca3f0563ab8b0079455fca62b2bd8b0cbb92bcbf97973ff1": [
        "9d79013920380c36e1fe177f964e46f0febbf194"
    ],
    "9356e191ed959835ee057bcc0d67499107e88425dcc1c3695b219a1d40871fcc": [
        "development/engine-physics-foundation:firestore.rules"
    ],
    "88a3656e1c17ae0d158b9c6b2fdca5c0677a8715b0109fa67bb54eb628f1f2a2": [
        "development/engine-physics-foundation:development/firestore.upgrade-catalog.rules"
    ]
}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def token_hash(data):
    tokens = [m.group(0) for m in TOKENIZER.finditer(data.decode("utf-8"))
              if not (m.group(0).isspace() or m.group(0).startswith(("//", "/*")))]
    return sha(json.dumps(tokens, separators=(",", ":"), ensure_ascii=True).encode())


def checked_ruleset(name):
    if not isinstance(name, str) or not RULESET_RE.fullmatch(name):
        raise RuntimeError("Unexpected ruleset resource.")
    return name


def api(method, path, body=None):
    headers = {"Authorization": "Bearer " + os.environ["ACCESS_TOKEN"],
               "Accept": "application/json"}
    payload = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        payload = json.dumps(body).encode()
    request = urllib.request.Request(API + path, data=payload, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=35) as response:
            return json.load(response)
    except urllib.error.HTTPError as exc:
        # Never print tokens, live rule source, or arbitrary API error bodies in public logs.
        raise RuntimeError(f"Firebase {method} request failed (HTTP {exc.code}).") from None


def live_rules(call=api):
    release = call("GET", RELEASE)
    name = checked_ruleset(release["rulesetName"])
    result = call("GET", name)
    files = result["source"]["files"]
    if len(files) != 1:
        raise RuntimeError("Multiple live rule files: review required; no publish.")
    return name, files[0]["content"].encode("utf-8")


def validate(source, call=api):
    # The test endpoint checks syntax/semantics without creating a ruleset or updating a release.
    result = call("POST", f"projects/{PROJECT}:test",
                  {"source": source})
    issues = result.get("issues", [])
    errors = [i for i in issues if i.get("severity") == "ERROR"]
    for i in errors:
        position = i.get("sourcePosition", {})
        print("Compiler error at line", position.get("line", "?"), "column", position.get("column", "?"))
    if errors or any(t.get("state") != "SUCCESS" for t in result.get("testResults", [])):
        raise RuntimeError("Firebase validation failed; no publish.")
    print(f"Firebase compiler passed ({len(issues)} non-error notices).")


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def receipt_for_push(event, head, parent, subject, marker_changed, receipt_path, branch):
    """Return a fresh, structurally valid receipt or None. Fail closed."""
    if branch != "refs/heads/main":
        raise RuntimeError("Ref is not main.")
    if event.get("ref") != branch or event.get("after") != head or not COMMIT_RE.fullmatch(head):
        raise RuntimeError("Push metadata does not match checked-out commit.")
    if not subject.startswith("SHIP:"):
        if marker_changed:
            raise RuntimeError("Receipt changed without SHIP commit; no publish.")
        return None
    if not marker_changed:
        return None
    if event.get("before") != parent or not COMMIT_RE.fullmatch(parent):
        raise RuntimeError("SHIP must be one direct main update; no publish.")
    if not receipt_path.is_file() or receipt_path.is_symlink():
        raise RuntimeError("Missing or invalid SHIP receipt.")
    receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
    fields = {"approval", "previous_ruleset", "previous_sha256", "candidate_sha256"}
    if not isinstance(receipt, dict) or set(receipt) != fields or receipt["approval"] != "SHIP":
        raise RuntimeError("Invalid SHIP receipt.")
    checked_ruleset(receipt["previous_ruleset"])
    for key in ("previous_sha256", "candidate_sha256"):
        if not isinstance(receipt[key], str) or not HASH_RE.fullmatch(receipt[key]):
            raise RuntimeError("Invalid SHIP source fingerprint.")
    return receipt


def run(candidate, receipt=None, call=api):
    previous, live = live_rules(call)
    live_sha, candidate_sha = sha(live), sha(candidate)
    print("Firebase authentication and rule access verified.")
    print("Current release:", previous)
    print("Live source SHA-256:", live_sha)
    print("Repository source SHA-256:", candidate_sha)
    print("Exact source comparison:", "MATCH" if live == candidate else "DIFFERENT")
    live_tokens = token_hash(live)
    print("Token comparison (ignores comments and whitespace):",
          "MATCH" if live_tokens == token_hash(candidate) else "DIFFERENT")
    print("Known historical source matches:", ", ".join(KNOWN_BASELINES.get(live_tokens, [])) or "NONE")
    source = {"files": [{"name": RULES, "content": candidate.decode("utf-8")}]}
    if not receipt:
        validate(source, call)
        print("Verification only: no ruleset created and no release changed.")
        return "verified"
    if candidate_sha != receipt["candidate_sha256"]:
        raise RuntimeError("Candidate SHA does not match SHIP approval; no publish.")
    if live_sha == candidate_sha:
        print("Identical approved source is already live; nothing to publish.")
        return "already-live"
    if previous != receipt["previous_ruleset"] or live_sha != receipt["previous_sha256"]:
        raise RuntimeError("Live release changed since review; no publish.")
    validate(source, call)
    created = call("POST", f"projects/{PROJECT}/rulesets", {"source": source})
    new_name = checked_ruleset(created["name"])
    # Verify the immutable new ruleset before it is made live.
    new_files = call("GET", new_name)["source"]["files"]
    if len(new_files) != 1 or sha(new_files[0]["content"].encode("utf-8")) != candidate_sha:
        raise RuntimeError("New ruleset source differs from approval; no publish.")
    # Recheck immediately before publishing, so a console edit cannot silently overwrite a known change.
    current, current_source = live_rules(call)
    if current != previous or sha(current_source) != live_sha:
        raise RuntimeError("Live release changed during validation; no publish.")
    print("Previous release for rollback:", previous)
    print("Validated new release:", new_name)
    patched = call("PATCH", RELEASE, {"release": {"name": RELEASE, "rulesetName": new_name},
                                      "updateMask": "rulesetName"})
    if patched.get("rulesetName") != new_name:
        raise RuntimeError("Release response unexpected; inspect live rules before retrying.")
    after, after_source = live_rules(call)
    if after != new_name or sha(after_source) != candidate_sha:
        raise RuntimeError("Post-deploy verification failed; inspect live rules before retrying.")
    print("SHIP VERIFIED:", after)
    return "published"


def main():
    if os.environ.get("GITHUB_EVENT_NAME") != "push":
        raise RuntimeError("Only main push events are supported.")
    event = json.loads(pathlib.Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    head = git("rev-parse", "HEAD")
    if head != os.environ.get("GITHUB_SHA"):
        raise RuntimeError("Checked-out commit is not the trigger SHA.")
    parent = git("rev-parse", "HEAD^1")
    marker_changed = bool(git("diff", "--name-only", parent, head, "--", RECEIPT))
    receipt = receipt_for_push(event, head, parent, git("log", "-1", "--format=%s"), marker_changed,
                               pathlib.Path(RECEIPT), os.environ.get("GITHUB_REF"))
    return run(pathlib.Path(RULES).read_bytes(), receipt)


if __name__ == "__main__":
    main()
