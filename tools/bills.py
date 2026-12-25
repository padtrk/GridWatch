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
for i,r in enumerate(b["1c Consumption adjusted levels"].iter_rows(values_only=True)):
    if 36<=i<=54 or i==18: print(i,r[1],[x if isinstance(x,str) else x and round(x,2) for x in r[26:34]])
b=book(lambda s:"etwork" in s and "lectricity" in s and ".xlsx" in s)
for i,r in enumerate(b["1a Network Cost Allowance-Elec"].iter_rows(values_only=True)):
    v=[(j,(round(x,3) if isinstance(x,float) else str(x)[:60])) for j,x in enumerate(r) if x is not None]
    if v and (i<14 or i>58): print(i,v[:4],"...",v[-7:])
b=book(lambda s:"etwork" in s and "gas" in s.lower() and ".xlsx" in s) if 0 else None
h=get("https://www.ofgem.gov.uk/news-and-insight/data/data-portal/retail-market-indicators").decode()
print("LEN",len(h)); 
for k in ("Octopus","market share","_o5LqZ5Dk","chart-c","drupalSettings"):
    p=[m.start() for m in re.finditer(k,h)]; print(k,len(p)); 
    for q in p[:2]: print("   ",h[max(0,q-200):q+700].replace("\n"," "))
