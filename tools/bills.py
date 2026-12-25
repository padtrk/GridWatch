import re, io, urllib.request, urllib.parse, openpyxl
UA={"User-Agent":"GridCanary (github.com/padtrk/GridWatch)"}
def get(u):
    with urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=90) as r: return r.read()
L="https://www.ofgem.gov.uk/energy-regulation/domestic-and-non-domestic/energy-pricing-rules/energy-price-cap/energy-price-cap-default-tariff-levels"
print(get("https://www.ofgem.gov.uk/robots.txt").decode()[:900])
h=get(L).decode()
links=[(urllib.parse.urljoin(L,a),re.sub(r"<[^>]+>|\s+"," ",t).strip()) for a,t in re.findall(r'<a[^>]+href="([^"]+\.(?:xlsx|pdf))"[^>]*>(.*?)</a>',h,re.S)]
for l in links[:26]: print(l)
def book(key):
    u=next(a for a,t in links if key(a+" "+t)); print("##BOOK",u); return openpyxl.load_workbook(io.BytesIO(get(u)),read_only=True,data_only=True)
b=book(lambda s:"Annex 9" in s and ".xlsx" in s)
print([w.title for w in b])
for w in b:
    if w.title.startswith("1c"):
        for i,r in enumerate(w.iter_rows(values_only=True)):
            v=[(j,(round(x,2) if isinstance(x,float) else x)) for j,x in enumerate(r) if x is not None]
            if v and i<130: print(i,v[:5],"...",v[-3:])
b=book(lambda s:"etwork" in s and "lectricity" in s and ".xlsx" in s)
print([w.title for w in b])
for w in b:
    n=0
    for i,r in enumerate(w.iter_rows(values_only=True)):
        if any(isinstance(x,str) and re.search("BSUoS|alancing",x) for x in r):
            v=[(j,(round(x,4) if isinstance(x,float) else str(x)[:90])) for j,x in enumerate(r) if x is not None]; print(w.title,i,v[:6],"...",v[-3:]); n+=1
            if n>7: break
for p in ("https://www.ofgem.gov.uk/news-and-insight/data/data-portal/retail-market-indicators",):
    h=get(p).decode(); print(len(h)); 
    for m in re.finditer("Electricity supply market share",h): print(m.start(),h[max(0,m.start()-300):m.start()+500].replace("\n"," ")); print("--")
    print(set(re.findall(r'[^"\' ]+(?:highchart|\.csv|\.json)[^"\' ]*',h)))
h=get("https://www.ofgem.gov.uk/your-energy-supply/your-energy-bill/energy-price-cap-unit-rates-and-standing-charges").decode()
i=h.find("26.32"); print(h[max(0,i-2500):i+1500])
