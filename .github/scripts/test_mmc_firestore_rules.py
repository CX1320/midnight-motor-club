import pathlib, tempfile, json
import mmc_firestore_rules as m

OLD = b"rules_version = '2'; // old\nservice cloud.firestore { match /databases/{database}/documents { match /{doc=**} { allow read: if false; } } }"
NEW = OLD.replace(b"// old", b"// new").replace(b"if false", b"if request.auth != null")
OLD_NAME = f"projects/{m.PROJECT}/rulesets/old-id"
NEW_NAME = f"projects/{m.PROJECT}/rulesets/new-id"
class Fake:
    def __init__(self):
        self.live_name = OLD_NAME
        self.sources = {OLD_NAME: OLD}
        self.calls = []
        self.errors = False
        self.drift = False
        self.bad_create = False
        self.unexpected_patch = False
    def __call__(self, method, path, body=None):
        self.calls.append((method, path))
        if method == "GET" and path == m.RELEASE:
            return {"rulesetName": self.live_name}
        if method == "GET" and path in self.sources:
            return {"source":{"files":[{"name":m.RULES,"content":self.sources[path].decode()}]}}
        if method == "POST" and path.endswith(":test"):
            return {"issues":[{"severity":"ERROR","sourcePosition":{"line":1,"column":1}}] if self.errors else []}
        if method == "POST" and path.endswith("/rulesets"):
            self.sources[NEW_NAME] = b"wrong" if self.bad_create else body["source"]["files"][0]["content"].encode()
            if self.drift:
                self.sources[OLD_NAME] = b"changed elsewhere"
            return {"name":NEW_NAME}
        if method == "PATCH":
            assert path == m.RELEASE
            assert body["updateMask"]=="rulesetName"
            assert body["release"]=={"name":m.RELEASE,"rulesetName":NEW_NAME}
            if not self.unexpected_patch:
                self.live_name = NEW_NAME
            return {"rulesetName":self.live_name}
        raise AssertionError((method,path))

receipt = {"approval":"SHIP","previous_ruleset":OLD_NAME,"previous_sha256":m.sha(OLD),"candidate_sha256":m.sha(NEW)}
def expect_error(fn, text):
    try: fn()
    except RuntimeError as e:
        assert text in str(e), str(e)
    else: raise AssertionError("expected a refusal")
def no_writes(f):
    assert not any(method=="PATCH" or path.endswith("/rulesets") for method,path in f.calls), f.calls

# A setup commit cannot create/publish, even with a different candidate.
f=Fake(); assert m.run(NEW,None,f)=="verified"; no_writes(f)
# Receipt approves exact candidate and previous live release.
f=Fake(); assert m.run(NEW,receipt,f)=="published"; assert f.live_name==NEW_NAME
assert [c[0] for c in f.calls].count("PATCH")==1
# Rerun idempotence.
f.calls=[]; assert m.run(NEW,receipt,f)=="already-live"; no_writes(f)
# Syntax validation refuses bad rules.
f=Fake(); f.errors=True; expect_error(lambda:m.run(NEW,receipt,f),"validation failed"); no_writes(f)
# Stale source and altered candidate fail.
f=Fake(); f.sources[OLD_NAME]=b"external edit"; expect_error(lambda:m.run(NEW,receipt,f),"changed since review"); no_writes(f)
f=Fake(); expect_error(lambda:m.run(NEW+b"\n",receipt,f),"Candidate SHA"); no_writes(f)
# Creation output and concurrent edit verified before patch.
f=Fake(); f.bad_create=True; expect_error(lambda:m.run(NEW,receipt,f),"source differs"); assert not any(x[0]=="PATCH" for x in f.calls)
f=Fake(); f.drift=True; expect_error(lambda:m.run(NEW,receipt,f),"changed during"); assert not any(x[0]=="PATCH" for x in f.calls)
f=Fake(); f.unexpected_patch=True; expect_error(lambda:m.run(NEW,receipt,f),"response unexpected")
# SHIP gate.
head="a"*40; parent="b"*40; branch="refs/heads/main"; event={"ref":branch,"after":head,"before":parent}
with tempfile.TemporaryDirectory() as d:
    p=pathlib.Path(d)/"receipt.json"; p.write_text(json.dumps(receipt))
    assert m.receipt_for_push(event,head,parent,"Setup: verify",False,p,branch) is None
    assert m.receipt_for_push(event,head,parent,"SHIP: unchanged receipt",False,p,branch) is None
    assert m.receipt_for_push(event,head,parent,"SHIP: new receipt",True,p,branch)==receipt
    expect_error(lambda:m.receipt_for_push(event,head,parent,"Setup: bad receipt",True,p,branch),"without SHIP")
    expect_error(lambda:m.receipt_for_push(event,head,"c"*40,"SHIP: wrong parent",True,p,branch),"direct main")
    expect_error(lambda:m.receipt_for_push(event,head,parent,"SHIP: wrong branch",True,p,"refs/heads/dev"),"not main")
    p.unlink(); expect_error(lambda:m.receipt_for_push(event,head,parent,"SHIP: missing receipt",True,p,branch),"Missing")
# Token fingerprint only diagnostic: preserves code and literal strings; ignores formatting/comments.
assert m.token_hash(OLD)==m.token_hash(OLD.replace(b"// old",b"// different").replace(b"service ",b"service\n "))
assert m.token_hash(OLD)!=m.token_hash(NEW)
print("PASS: all 18 release safety and diagnostic checks.")
