import json, pathlib, subprocess, sys
def git(*args):
    return subprocess.check_output(["git",*args])
ref=sys.argv[1]
prefix="docs/evolution03-recovery/lab/joint-intelligence/"
m=json.loads(git("show",ref+":"+prefix+"manifest.json"))
assert git("rev-parse","HEAD").decode().strip()==m["macro03"]
assert git("rev-parse","MERGE_HEAD").decode().strip()==m["intelligence"]
for f in m["files"]:
    p=pathlib.Path(f["path"])
    if f["preimage"] is None:
        assert not p.exists(),str(p)
    else:
        assert git("hash-object",str(p)).decode().strip()==f["preimage"],str(p)
    data=git("show",ref+":"+prefix+"overlay/"+str(p))
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_bytes(data)
    assert git("hash-object",str(p)).decode().strip()==f["postimage"],str(p)
    print("EXACT_OVERLAY",p)
