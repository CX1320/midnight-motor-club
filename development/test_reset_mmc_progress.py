"""Offline tests only. All Firestore and gcloud calls are intercepted."""
import contextlib
import importlib.util
import io
import json
from pathlib import Path
import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, unquote, urlsplit

spec = importlib.util.spec_from_file_location("mmc_reset", Path(__file__).with_name("reset-mmc-progress.py"))
reset = importlib.util.module_from_spec(spec)
spec.loader.exec_module(reset)
STAMP = "2026-12-20T01:02:03.123456Z"
PLAYER = "PrivatePlayer0001"
PLATE = "TST-009"
EVENT = "run-0123456789abcdefgh"


def player_paths():
    # Independent fixture derived from the production Firestore rules.
    return {
        "players/" + PLAYER, "profiles/" + PLAYER, "mechanicWork/" + PLAYER,
        "starterVehicles/" + PLAYER, "vehiclePlates/" + PLATE, "vehicleOil/" + PLATE,
        "vehiclePlugGap/" + PLATE, "vehicleTune/" + PLATE, "driverProfiles/" + PLAYER,
        "driverNames/road runner", "raceworks/" + PLATE, "vehicleTrackSafety/" + PLATE,
        "yardPreferences/" + PLAYER, "vehicleWear/" + PLATE, "engineProjects/" + PLAYER,
        f"offlineRep/{PLAYER}/runs/strip-{EVENT}", f"offlineRep/{PLAYER}/runs/maccas-{EVENT}",
        f"offlineRep/{PLAYER}/runs/cash-days-{EVENT}-1", f"maccasRaces/{PLAYER}/races/{EVENT}",
        f"cashDays/{PLAYER}/events/{EVENT}", f"oilStock/{PLAYER}/items/shop-oil",
        f"vehicleService/{PLATE}/items/plug", f"serviceStock/{PLAYER}/items/shop-plug-i4",
        f"dynoHistory/{PLAYER}/vehicles/{PLATE}", f"driverRuleAcceptances/{PLAYER}/versions/2",
        f"upgradeStock/{PLAYER}/items/{EVENT}", f"vehicleBuilds/{PLATE}/slots/gearbox",
        f"scrapStock/{PLAYER}/items/{EVENT}", "profiles/SecondPlayer",
    }


PRESERVED = {"partsCatalog/performance", "otherApp/user", "otherApp/user/items/other"}


class Fake:
    def __init__(self):
        self.docs = dict.fromkeys(player_paths() | PRESERVED, STAMP)
        self.deletes = []
        self.scans = []
        self.database = reset.DATABASE
        self.conflict = False
        self.recreate = False

    @staticmethod
    def paged(key, options, rows):
        offset = int(options.get("pageToken", "0"))
        page = {key: rows[offset:offset + 1]} if rows else {}
        if offset + 1 < len(rows):
            page["nextPageToken"] = str(offset + 1)
        return page

    def __call__(self, method, resource, params=None, body=None):
        if resource == reset.DATABASE:
            assert method == "GET"
            return {"name": self.database}
        assert resource.startswith(reset.ROOT + "/")
        path = resource[len(reset.ROOT) + 1:]
        assert path.split("/")[0] not in {"partsCatalog", "otherApp"}
        if method == "POST":
            assert path.endswith(":listCollectionIds")
            prefix = path.split(":")[0] + "/"
            ids = {p[len(prefix):].split("/")[0] for p in self.docs if p.startswith(prefix)}
            return self.paged("collectionIds", body, sorted(ids))
        if method == "GET":
            assert params["showMissing"] == "true"
            assert params["fields"] == "documents(name,createTime,updateTime),nextPageToken"
            self.scans.append(path)
            prefix = path + "/"
            names = {prefix + p[len(prefix):].split("/")[0] for p in self.docs if p.startswith(prefix)}
            rows = []
            for name in sorted(names):
                row = {"name": reset.ROOT + "/" + name}
                if name in self.docs:
                    row.update(createTime=STAMP, updateTime=self.docs[name])
                rows.append(row)
            return self.paged("documents", params, rows)
        assert method == "DELETE"
        assert params == {"currentDocument.updateTime": STAMP}
        if self.conflict:
            self.docs[path] = "2026-12-20T01:02:04Z"
        if self.docs[path] != params["currentDocument.updateTime"]:
            raise reset.Stop("Update time conflict.")
        del self.docs[path]
        self.deletes.append(path)
        if self.recreate:
            self.docs["profiles/NewPlayer"] = STAMP
        return {}


class ResetTests(unittest.TestCase):
    def setUp(self):
        self.fake = Fake()
        self.log = io.StringIO()
        self.stack = contextlib.ExitStack()
        self.addCleanup(self.stack.close)
        self.stack.enter_context(contextlib.redirect_stdout(self.log))
        self.stack.enter_context(contextlib.redirect_stderr(self.log))
        self.cloud = self.stack.enter_context(patch.object(reset, "gcloud", side_effect=AssertionError("No gcloud")))
        self.https = self.stack.enter_context(patch.object(reset.http.client, "HTTPSConnection", autospec=True))
        self.https.return_value.request.side_effect = AssertionError("No network")

    def test_preview_and_execute(self):
        reset.run(self.fake)
        self.assertFalse(self.fake.deletes)
        self.assertIn("Preview only", self.log.getvalue())
        self.assertIn("offlineRep/runs  3", self.log.getvalue())
        self.assertNotIn(PLAYER, self.log.getvalue())
        self.assertNotIn(PLATE, self.log.getvalue())
        reset.run(self.fake, execute=True)
        self.assertEqual(set(self.fake.deletes), player_paths())
        self.assertEqual(set(self.fake.docs), PRESERVED)
        self.assertIn("Zero allowlisted", self.log.getvalue())
        self.assertEqual(self.fake.scans.count("players"), 3)
        self.assertFalse(self.cloud.called)
        self.assertFalse(self.https.called)

    def test_wrong_project_or_database(self):
        self.cloud.side_effect = ["other-project"]
        self.assertEqual(reset.main(["--execute"]), 1)
        self.https.return_value.request.assert_not_called()
        self.assertEqual(self.cloud.call_count, 1)
        self.fake.database = "projects/midnight-motor-club/databases/test"
        with self.assertRaises(reset.Stop):
            reset.run(self.fake, True)
        self.assertFalse(self.fake.scans)

    def test_abort_entire_plan_on_unknown_descendant_or_populated_container(self):
        for unexpected in ("yardPreferences/person/private/key", f"offlineRep/{PLAYER}/unknown/key",
                           f"serviceStock/{PLAYER}", f"vehicleService/{PLATE}/items/unrelated",
                           f"vehicleWear/{PLATE}/extra/secret", "profiles/..", "profiles/a%2Fb"):
            with self.subTest(unexpected=unexpected):
                fake = Fake()
                fake.docs[unexpected] = STAMP
                with self.assertRaises(reset.Stop):
                    reset.run(fake, True)
                self.assertFalse(fake.deletes)
        self.assertFalse(reset.allowed(("partsCatalog", "performance")))
        self.assertFalse(reset.allowed(("upgradeStock", PLAYER)))

    def test_malformed_page_or_invalid_version(self):
        for name in ("projects/wrong/databases/(default)/documents/cashDays/u",
                     reset.ROOT + "/partsCatalog/item", reset.ROOT + "/cashDays/user/other/key"):
            def invalid(method, resource, params=None, body=None):
                if resource == reset.ROOT + "/cashDays":
                    return {"documents": [{"name": name}]}
                return self.fake(method, resource, params, body)
            with self.assertRaises(reset.Stop):
                reset.run(invalid, True)
        with self.assertRaises(reset.Stop):
            list(reset.pages(lambda _: {"nextPageToken": "again"}, "documents"))
        self.fake.docs["profiles/" + PLAYER] = "invalid-time"
        with self.assertRaises(reset.Stop):
            reset.run(self.fake, True)
        self.assertFalse(self.fake.deletes)

    def test_update_time_and_verification(self):
        self.fake.conflict = True
        with self.assertRaisesRegex(reset.Stop, "conflict"):
            reset.run(self.fake, True)
        self.assertFalse(self.fake.deletes)
        next_run = Fake()
        next_run.recreate = True
        with self.assertRaisesRegex(reset.Stop, "Verification"):
            reset.run(next_run, True)
        self.assertIn("profiles/NewPlayer", next_run.docs)

    def test_actual_http_encoding_and_cli_default(self):
        # Exercise the real URL builder against an in-process fake connection.
        for execute in (False, True):
            fake = Fake()
            connection = self.https.return_value
            self.cloud.side_effect = [reset.PROJECT, "private-test-token"]

            def intercept(method, url, body=None, headers=None):
                self.assertEqual(headers["Authorization"], "Bearer private-test-token")
                self.assertNotIn(" ", url)
                parsed = urlsplit(url)
                self.assertTrue(parsed.path.startswith("/v1/"))
                opts = {k: v[0] for k, v in parse_qs(parsed.query).items()}
                result = fake(method, unquote(parsed.path[4:]), opts, json.loads(body) if body else None)
                connection.getresponse.return_value.status = 200
                connection.getresponse.return_value.read.return_value = json.dumps(result).encode()

            connection.request.side_effect = intercept
            self.assertEqual(reset.main(["--execute"] if execute else []), 0)
            self.https.assert_called_with("firestore.googleapis.com", timeout=60)
            self.assertEqual(bool(fake.deletes), execute)
            self.assertNotIn("private-test-token", self.log.getvalue())
            self.assertNotIn(PLAYER, self.log.getvalue())


if __name__ == "__main__":
    unittest.main()
