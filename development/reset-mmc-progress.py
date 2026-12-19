#!/usr/bin/env python3
"""Remove MMC player progress from midnight-motor-club/(default) only.

Run in Google Cloud Shell with existing administrator access. Keep player
writes paused through verification. The default is a read-only inventory.

    python3 reset-mmc-progress.py
    python3 reset-mmc-progress.py --execute

Each document has an independent update-time precondition. An interrupted
run can leave a partial reset. Review a new preview before retrying. This
does not erase backups, local saves, sign-in identities or shared content.
"""
import argparse
from collections import Counter
from datetime import datetime
import http.client
import json
import re
import subprocess
import sys
import time
from urllib.parse import quote, urlencode

PROJECT = "midnight-motor-club"
DATABASE = "projects/midnight-motor-club/databases/(default)"
ROOT = DATABASE + "/documents"
HOST = "firestore.googleapis.com"

# V1.13.10 player paths. No top-level wildcard or user-provided collection.
UID = r"[A-Za-z0-9_-]{1,128}"
PLATE = r"[A-Z]{3}-[0-9]{3}"
EVENT = r"[A-Za-z0-9_-]{16,80}"
DIRECT = {
    "players": UID, "profiles": UID, "driverProfiles": UID,
    "driverNames": r"(?!.*  )[a-z0-9][a-z0-9 _-]{0,22}[a-z0-9]",
    "mechanicWork": UID, "engineProjects": UID, "yardPreferences": UID,
    "starterVehicles": UID, "vehiclePlates": PLATE, "vehicleOil": PLATE,
    "vehiclePlugGap": PLATE, "vehicleTune": PLATE, "raceworks": PLATE,
    "vehicleTrackSafety": PLATE, "vehicleWear": PLATE,
}
# These collections contain subdocuments under missing parent documents.
# Their parent paths are traversal points only, never deletion targets.
NESTED = {
    "offlineRep": (UID, "runs", rf"(?:(?:strip|maccas)-{EVENT}|cash-days-{EVENT}-[0-2])"),
    "maccasRaces": (UID, "races", EVENT),
    "cashDays": (UID, "events", EVENT),
    "oilStock": (UID, "items", UID),
    "vehicleService": (PLATE, "items", r"coolant|filter|plug"),
    "serviceStock": (UID, "items", UID),
    "dynoHistory": (UID, "vehicles", PLATE),
    "driverRuleAcceptances": (UID, "versions", r"[1-9][0-9]{0,8}"),
    "upgradeStock": (UID, "items", EVENT),
    "vehicleBuilds": (PLATE, "slots", r"[A-Za-z0-9_-]{1,80}"),
    "scrapStock": (UID, "items", EVENT),
}


class Stop(Exception):
    """Only static, non-player-specific messages are safe to display."""


def require(ok, message="Unexpected Firestore response."):
    if not ok:
        raise Stop(message)


def gcloud(*args):
    try:
        result = subprocess.run(["gcloud", *args, "--quiet"], check=True,
                                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                stdin=subprocess.DEVNULL, text=True, timeout=60)
    except (OSError, subprocess.SubprocessError):
        raise Stop("Check the existing Cloud Shell project and administrator session.") from None
    return result.stdout.strip()


class Firestore:
    """Fixed HTTPS endpoint. No redirects, token files or replayed writes."""

    def __init__(self):
        self.conn = http.client.HTTPSConnection(HOST, timeout=60)
        self.refresh = 0

    def close(self):
        self.conn.close()

    def __call__(self, method, resource, params=None, body=None):
        require(resource == DATABASE or resource.startswith(ROOT + "/"), "Wrong database.")
        if time.monotonic() >= self.refresh:
            require(gcloud("config", "get-value", "project") == PROJECT,
                    "Stop. The active gcloud project must be midnight-motor-club.")
            self.token = gcloud("auth", "print-access-token")
            require(self.token and not any(c.isspace() for c in self.token), "Invalid gcloud session.")
            self.refresh = time.monotonic() + 2400
        headers = {"Authorization": "Bearer " + self.token, "X-Goog-User-Project": PROJECT}
        url = "/v1/" + quote(resource, safe="/():")
        if params:
            url += "?" + urlencode(params)
        if body is not None:
            headers["Content-Type"] = "application/json"
            body = json.dumps(body).encode()
        self.conn.request(method, url, body=body, headers=headers)
        response = self.conn.getresponse()
        raw = response.read()
        if response.status != 200:
            raise Stop(f"Firestore returned HTTP {response.status}. Check access and concurrent writes.")
        data = json.loads(raw)
        require(isinstance(data, dict))
        return data


def pages(fetch, field):
    token = ""
    seen = set()
    while True:
        page = fetch({"pageSize": 300, **({"pageToken": token} if token else {})})
        require(isinstance(page, dict) and set(page) <= {field, "nextPageToken"})
        rows = page.get(field, [])
        require(isinstance(rows, list))
        yield from rows
        token = page.get("nextPageToken", "")
        require(isinstance(token, str) and token not in seen, "Invalid pagination response.")
        if not token:
            return
        seen.add(token)


def allowed(path):
    if len(path) == 2 and path[0] in DIRECT:
        return bool(re.fullmatch(DIRECT[path[0]], path[1]))
    if len(path) == 4 and path[0] in NESTED:
        owner, child, item = NESTED[path[0]]
        return bool(re.fullmatch(owner, path[1]) and path[2] == child and re.fullmatch(item, path[3]))
    return False


def valid_time(value):
    if not isinstance(value, str) or not re.fullmatch(
        r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{3}(?:[0-9]{3}(?:000)?)?)?Z", value
    ):
        return False
    try:
        datetime.fromisoformat(value[:-1])
        return True
    except ValueError:
        return False


def inventory(request):
    # GET listDocuments with showMissing is essential for collections such
    # as upgradeStock/{uid}/items. Enumerate every page before any deletion.
    manifest = {}
    visited = set()

    def scan(collection):
        prefix = ROOT + "/" + "/".join(collection)
        parent_only = len(collection) == 1 and collection[0] in NESTED
        child = NESTED[collection[0]][1] if parent_only else None

        def fetch(options):
            return request("GET", prefix, {**options, "showMissing": "true",
                           "fields": "documents(name,createTime,updateTime),nextPageToken"})

        for row in pages(fetch, "documents"):
            require(isinstance(row, dict) and set(row) <= {"name", "createTime", "updateTime"})
            name = row.get("name")
            require(isinstance(name, str) and name.startswith(prefix + "/"), "Unexpected document location.")
            doc_id = name[len(prefix) + 1:]
            path = (*collection, doc_id)
            valid = re.fullmatch(NESTED[path[0]][0], doc_id) if parent_only else allowed(path)
            require(valid and path not in visited, "Unrecognised or repeated document path.")
            visited.add(path)
            if parent_only:
                require(set(row) == {"name"}, "Found a populated container outside the deletion allowlist.")
            else:
                require(valid_time(row.get("updateTime")), "Missing or invalid document update time.")
                manifest[path] = row["updateTime"]

            # Even a known leaf could contain unrelated subcollections.
            def children(options):
                return request("POST", name + ":listCollectionIds", body=options)

            ids = list(pages(children, "collectionIds"))
            require(ids == ([child] if child else []), "Unexpected or missing nested collection.")
            if child:
                scan((*path, child))

    for root in sorted((*DIRECT, *NESTED)):
        scan((root,))
    return manifest


def run(request, execute=False):
    require(request("GET", DATABASE, {"fields": "name"}).get("name") == DATABASE,
            "Database mismatch. Expected midnight-motor-club/(default).")
    plan = inventory(request)
    print("MMC player progress in midnight-motor-club/(default)")
    for label, count in sorted(Counter("/".join(path[::2]) for path in plan).items()):
        print(f"  {label}  {count}")
    print(f"Total player documents  {len(plan)}", flush=True)
    if not execute:
        print("Preview only. No documents deleted.")
        return
    # Children first, account profiles and reserved names/plates last.
    for path in sorted(plan, key=lambda p: (p[0] in {"profiles", "driverNames", "vehiclePlates"}, -len(p), p)):
        require(allowed(path) and valid_time(plan[path]), "Invalid deletion target.")
        result = request("DELETE", ROOT + "/" + "/".join(path), {"currentDocument.updateTime": plan[path]})
        require(result == {}, "Unexpected deletion response.")
    require(not inventory(request), "Verification found remaining or recreated player documents.")
    print(f"Verified {len(plan)} deletions. Zero allowlisted player documents remain.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--execute", action="store_true", help="Permanently delete MMC player progress.")
    args = parser.parse_args(argv)
    client = Firestore()
    try:
        run(client, args.execute)
    except (Exception, KeyboardInterrupt) as error:
        print(str(error) if isinstance(error, Stop) else "Stopped due to a connection or processing error.",
              file=sys.stderr)
        if args.execute:
            print("A partial reset is possible. Preview again before retrying.", file=sys.stderr)
        return 1
    finally:
        client.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
