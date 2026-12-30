"""Cache public Tarkov.dev tiles for the offline viewer. No requests at run time."""
import concurrent.futures, http.client, re, sys, time
from pathlib import Path

cache = Path("tools/data/tiles")
cache.mkdir(exist_ok=True)

def fetch(path):
    dest = cache / path.replace("/","_")
    if dest.exists():
        return
    data = bytearray()
    size = None
    while size is None or len(data)<size:
        for attempt in range(4):
            try:
                other=path.startswith(("icebreaker/","terminal/"))
                conn=http.client.HTTPSConnection("maps.tarkov.dev" if other else "assets.tarkov.dev",timeout=6)
                conn.request("GET",("/" if other else "/maps/")+path,headers={"Range":f"bytes={len(data)}-{len(data)+18999}","Connection":"close"})
                res=conn.getresponse()
                if res.status==404:
                    res.read()
                    print("absent",path,flush=True)
                    return
                if res.status==200:
                    data=bytearray(res.read())
                    size=len(data)
                elif res.status==206:
                    start,end,total=map(int,re.findall(r"\d+",res.getheader("content-range")))
                    assert start==len(data)
                    block=res.read()
                    assert len(block)==end+1-start
                    size=total
                    data.extend(block)
                else:
                    raise ValueError(res.status)
                break
            except Exception as e:
                if attempt==3:
                    print("failed",path,repr(e),flush=True)
                    return
                time.sleep(1+attempt)
            finally:
                conn.close()
    if not data.startswith(b"\x89PNG") or data[-8:-4]!=b"IEND":
        print("unexpected format",path,data[:16],flush=True)
        return
    dest.write_bytes(data)

if __name__=="__main__":
    jobs=[]
    for spec in sys.argv[1:]:
        level,zoom=spec.split(":")
        layer="interchange_summer/main" if level=="mall" else level if "/" in level else "labs_v4/"+level
        n=2**int(zoom)
        jobs.extend(f"{layer}/{zoom}/{x}/{y}.png" for x in range(n) for y in range(n)
                    if not layer.startswith("icebreaker/") or x<n/4)
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for i,_ in enumerate(pool.map(fetch,jobs),1):
            if i%10==0 or i==len(jobs):
                print(i,len(jobs),flush=True)
