#!/usr/bin/env python3
"""MMC catalogue publisher: Firebase ID token, no Google Cloud data IAM.
Only creates new immutable catalogue revisions when a SHIP receipt changes.
No credentials or response bodies are written to stdout or disk.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

PROJECT = "midnight-motor-club"
REPO = "CX1320/midnight-motor-club"
UID = "SunYaJPDDgRQ6gjIhZsXtAwk1GI3"
EMAIL = "mmc-catalog-publisher@midnight-motor-club.invalid"
ROOT = f"https://firestore.googleapis.com/v1/projects/{PROJECT}/databases/(default)"
DOC_PREFIX = f"projects/{PROJECT}/databases/(default)/documents/partsCatalog/"
RECEIPT = Path(".github/catalogue-ship.json")
MANIFEST = Path("development/parts-catalogue.json")
FIELDS = {"id","partId","revision","enabled","brand","shopId","family","slot","name","category","type","price","pitPrice","initialCondition","minimumRep","fitmentModelIds","fitmentTransmissions","physics"}
IDENT = re.compile(r"^[A-Za-z0-9_-]{1,100}$")
TEXT = re.compile(r"^[^\x00-\x1f\x7f]{1,120}$")
class Failure(Exception): pass

def fail(message):
    raise Failure(message)

def request_json(url, body=None, token=None, expected=(200,)):
    headers = {"Content-Type":"application/json"}
    if token: headers["Authorization"] = "Bearer "+token
    request = urllib.request.Request(url, data=None if body is None else json.dumps(body,separators=(",",":")).encode(), headers=headers)
    try:
        with urllib.request.urlopen(request,timeout=45) as r:
            status=r.status
            raw=r.read()
    except urllib.error.HTTPError as e:
        status=e.code
        # Firebase errors may contain identifying data. Log only HTTP status
        # or a short, allowlisted error identifier; never the response body.
        raw=e.read()
    if status not in expected:
        tag=""
        try:
            candidate=json.loads(raw).get("error",{}).get("message","").split(" : ")[0]
            if candidate in {"INVALID_LOGIN_CREDENTIALS","INVALID_PASSWORD","EMAIL_NOT_FOUND","USER_DISABLED","OPERATION_NOT_ALLOWED","API_KEY_INVALID","PASSWORD_LOGIN_DISABLED","PERMISSION_DENIED","UNAUTHENTICATED"}:
                tag=" ("+candidate+")"
        except (ValueError,AttributeError): pass
        fail(f"Google API denied or failed: HTTP {status}{tag}")
    return status, json.loads(raw) if raw else {}

def login():
    config=Path("pwa/firebase-config.js").read_text()
    key=re.search(r'apiKey\s*:\s*["\']([^"\']+)["\']',config)
    if not key or not re.search(r'projectId\s*:\s*["\']midnight-motor-club["\']',config):
        fail("Public Firebase configuration does not match MMC.")
    password=os.environ.get("MMC_CATALOG_PASSWORD","")
    if not password: fail("Missing MMC_CATALOG_PASSWORD Actions secret.")
    endpoint="https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+urllib.parse.quote(key[1],safe="")
    _, result=request_json(endpoint,{"email":EMAIL,"password":password,"returnSecureToken":True})
    if result.get("localId") != UID or result.get("email") != EMAIL or not result.get("idToken"):
        fail("Publisher account UID or email does not match the approved identity.")
    token=result["idToken"]
    # Do not emit workflow commands containing the credential or persist it.
    print("Dedicated MMC catalogue publisher authenticated; UID verified.")
    return token

def verify_isolation(token):
    # Only query the publisher's own nonexistent gameplay documents; never
    # access an actual player's record. The live rules must deny these reads.
    for path in [f"profiles/{UID}",f"players/{UID}",f"starterVehicles/{UID}",f"driverProfiles/{UID}",f"upgradeStock/{UID}/items"]:
        status,_=request_json(ROOT+"/documents/"+path,token=token,expected=(200,403,404))
        if status!=403:
            fail("Publisher unexpectedly has access to a gameplay collection. No catalogue writes attempted.")
    print("Player profiles, activity, vehicles, driver profiles and upgrade inventory denied.")

def changed_receipt():
    if os.environ.get("GITHUB_EVENT_NAME")!="push" or os.environ.get("GITHUB_REF")!="refs/heads/main" or os.environ.get("GITHUB_REPOSITORY")!=REPO:
        fail("Publishing is only permitted from MMC main push runs.")
    def git(*args): return subprocess.check_output(["git",*args],text=True).strip()
    head=git("rev-parse","HEAD")
    parent=git("rev-parse","HEAD^1")
    event=json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text())
    if event.get("after")!=head or event.get("ref")!="refs/heads/main" or head!=os.environ.get("GITHUB_SHA"):
        fail("Trigger metadata does not match checked-out commit.")
    changed=git("diff","--name-only",parent,head,"--",str(RECEIPT))==str(RECEIPT)
    if not changed: return False
    if not git("log","-1","--format=%s").startswith("SHIP:") or event.get("before")!=parent:
        fail("Catalogue receipt changed without a direct SHIP commit.")
    if not RECEIPT.is_file() or RECEIPT.is_symlink() or not MANIFEST.is_file() or MANIFEST.is_symlink():
        fail("Invalid catalogue manifest or receipt file.")
    return True

def integer(x,minval,maxval): return type(x) is int and minval<=x<=maxval

def checked_entries(raw):
    data=json.loads(raw)
    if not isinstance(data,list) or not 1<=len(data)<=500: fail("Catalogue manifest must contain 1–500 entries.")
    seen=set()
    for p in data:
        if not isinstance(p,dict) or set(p)!=FIELDS: fail("Invalid catalogue document fields.")
        for k in ("id","partId","revision","shopId","family","slot"):
            if not isinstance(p[k],str) or not IDENT.fullmatch(p[k]): fail("Invalid catalogue identifier.")
        if p["id"] in seen or p["id"]!=p["partId"]: fail("Duplicate or inconsistent catalogue ID.")
        seen.add(p["id"])
        for k in ("brand","name","category","type"):
            if not isinstance(p[k],str) or not TEXT.fullmatch(p[k]): fail("Invalid catalogue display field.")
        if p["enabled"] is not True or not integer(p["price"],1,100000000) or p["pitPrice"]!=(p["price"]*11+9)//10 or type(p["pitPrice"]) is not int or p["initialCondition"]!=100 or type(p["initialCondition"]) is not int or p["minimumRep"]!=0 or type(p["minimumRep"]) is not int:
            fail("Invalid catalogue economy fields.")
        for k in ("fitmentModelIds","fitmentTransmissions"):
            v=p[k]
            if not isinstance(v,list) or not 1<=len(v)<=100 or not all(isinstance(s,str) and IDENT.fullmatch(s) for s in v) or len(set(v))!=len(v): fail("Invalid fitments.")
        if not set(p["fitmentTransmissions"])<={"manual","automatic"}: fail("Invalid transmission fitments.")
        physics=p["physics"]
        if not isinstance(physics,dict) or not 1<=len(physics)<=64 or not all(IDENT.fullmatch(k) and type(v) in (int,float) and -100000000<=v<=100000000 for k,v in physics.items()): fail("Invalid physics data.")
    return data

def firestore_value(v):
    if isinstance(v,bool): return {"booleanValue":v}
    if type(v) is int: return {"integerValue":str(v)}
    if type(v) is float: return {"doubleValue":v}
    if isinstance(v,str): return {"stringValue":v}
    if isinstance(v,list): return {"arrayValue":{"values":[firestore_value(x) for x in v]}}
    if isinstance(v,dict): return {"mapValue":{"fields":{k:firestore_value(x) for k,x in v.items()}}}
    fail("Invalid Firestore value.")

def normalize(v):
    # Firestore may return integral JSON doubles as integers; compare values
    # semantically without accepting boolean/string substitution.
    if isinstance(v,dict) and len(v)==1:
        k,x=next(iter(v.items()))
        if k=="integerValue": return ("number",int(x))
        if k=="doubleValue": return ("number",float(x))
        if k=="arrayValue": return ("array",tuple(normalize(a) for a in x.get("values",[])))
        if k=="mapValue": return ("map",tuple(sorted((a,normalize(b)) for a,b in x.get("fields",{}).items())))
        if k in ("booleanValue","stringValue"): return (k,x)
    fail("Unexpected Firestore document value.")

def fields_equal(a,b):
    return normalize({"mapValue":{"fields":a}})==normalize({"mapValue":{"fields":b}})

def publish(token, entries):
    missing=[]
    # Get exactly the catalogue documents in the approved manifest only.
    for p in entries:
        name=DOC_PREFIX+p["id"]
        fields={k:firestore_value(v) for k,v in p.items() if k!="id"}
        status,doc=request_json(ROOT+"/documents/partsCatalog/"+urllib.parse.quote(p["id"],safe=""),token=token,expected=(200,404))
        if status==200:
            if not fields_equal(doc.get("fields",{}),fields):
                fail("Existing immutable catalogue revision differs: "+p["id"]+". Create a new revision; no overwrite.")
        else:
            missing.append({"update":{"name":name,"fields":fields},"currentDocument":{"exists":False}})
    if missing:
        result=request_json(ROOT+"/documents:commit",{"writes":missing},token=token)[1]
        if len(result.get("writeResults",[]))!=len(missing): fail("Unexpected Firestore commit receipt.")
    print(f"Catalogue verified: {len(entries)} entries; {len(missing)} new immutable revisions. No player data modified.")

def main():
    token=login()
    verify_isolation(token)
    if not changed_receipt():
        print("Setup test only: no Firestore documents written, no rules published, no game release.")
        return
    receipt=json.loads(RECEIPT.read_text())
    if set(receipt)!={"approval","catalogue_sha256"} or receipt["approval"]!="SHIP": fail("Missing explicit SHIP receipt.")
    raw=MANIFEST.read_bytes()
    if hashlib.sha256(raw).hexdigest()!=receipt["catalogue_sha256"]: fail("Manifest hash does not match the SHIP receipt.")
    entries=checked_entries(raw)
    publish(token,entries)
if __name__=="__main__":
    try: main()
    except Failure as e:
        print(str(e),file=sys.stderr);sys.exit(1)
    except Exception:
        print("Catalogue workflow failed safely. No credentials exposed.",file=sys.stderr);sys.exit(1)
