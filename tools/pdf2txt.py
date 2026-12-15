import re,zlib,sys
d=open(sys.argv[1],'rb').read()
objs={}
for m in re.finditer(rb'(?<![0-9])(\d+) 0 obj(.*?)endobj',d,re.S):
    objs[int(m.group(1))]=m.group(2)
def stream(n):
    s=objs[n]; m=re.search(rb'stream\r?\n(.*?)\r?\nendstream',s,re.S)
    raw=m.group(1)
    return zlib.decompressobj().decompress(raw) if b"FlateDecode" in s else raw
def ref(v,key):
    m=re.search(key+rb'\s+(\d+) 0 R',v); return int(m.group(1)) if m else None
def cmap(n):
    t=stream(n); mp={}
    for blk in re.findall(rb'beginbfchar(.*?)endbfchar',t,re.S):
        for a,b in re.findall(rb'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>',blk):
            mp[int(a,16)]=bytes.fromhex(b.decode()).decode('utf-16-be','replace')
    for blk in re.findall(rb'beginbfrange(.*?)endbfrange',t,re.S):
        for a,b,c in re.findall(rb'<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>',blk):
            a,b,c=int(a,16),int(b,16),int(c,16)
            for i in range(a,b+1): mp[i]=chr(c+i-a)
    return mp
cmcache={}
def fonts_for(page):
    res=objs[page]; r=ref(res,rb'/Resources')
    if r: res=objs[r]
    m=re.search(rb'/Font\s*(<<.*?>>|\d+ 0 R)',res,re.S)
    fd=m.group(1)
    if fd.endswith(b'R'): fd=objs[int(fd.split()[0])]
    out={}
    for name,num in re.findall(rb'/(\w+)\s+(\d+) 0 R',fd):
        f=objs[int(num)]; tu=ref(f,rb'/ToUnicode')
        if tu not in cmcache: cmcache[tu]=cmap(tu) if tu else {}
        out[name.decode()]=cmcache[tu]
    return out
def kids(n):
    v=objs[n]
    if re.search(rb'/Type\s*/Pages',v):
        k=re.search(rb'/Kids\s*\[(.*?)\]',v,re.S).group(1)
        r=[]
        for x in re.findall(rb'(\d+) 0 R',k): r+=kids(int(x))
        return r
    return [n]
root=[k for k,v in objs.items() if re.search(rb'/Type\s*/Catalog',v)][0]
pages=kids(ref(objs[root],rb'/Pages'))
for pi,p in enumerate(pages,1):
    fm=fonts_for(p)
    cs=re.search(rb'/Contents\s*(\[.*?\]|\d+ 0 R)',objs[p],re.S).group(1)
    content=b''.join(stream(int(x)) for x in re.findall(rb'(\d+) 0 R',cs))
    print(f'\n===== PAGE {pi} =====')
    cur={}; lines=[]; lasty=None; line=''
    for tok in re.finditer(rb'/(\w+)\s+[\d.]+\s+Tf|[\d.\-]+\s+[\d.\-]+\s+[\d.\-]+\s+[\d.\-]+\s+([\d.\-]+)\s+([\d.\-]+)\s+Tm|\[(.*?)\]\s*TJ',content,re.S):
        if tok.group(1): cur=fm.get(tok.group(1).decode(),{})
        elif tok.group(3):
            y=float(tok.group(3)); x=float(tok.group(2))
            if lasty is not None and abs(y-lasty)>2: lines.append(line); line=''
            elif line: line+=' '
            lasty=y
        elif tok.group(4) is not None:
            for h in re.findall(rb'<([0-9A-Fa-f]+)>',tok.group(4)):
                h=h.decode()
                for i in range(0,len(h),4): line+=cur.get(int(h[i:i+4],16),'?')
    lines.append(line)
    print('\n'.join(l for l in lines if l.strip()))
