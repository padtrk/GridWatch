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
for i,r in enumerate(b["Notes"].iter_rows(values_only=True)):
    v=[str(x)[:260] for x in r if x is not None]
    if v and re.search(r"DF|CM|SMNCC|DRC|EBIT|HAP|evelisation|IC|Policy|Core",str(v)): print("N",i,v)
b=book(lambda s:"etwork" in s and "lectricity" in s and ".xlsx" in s)
for n in ("2c BSUoS","1a Network Cost Allowance-Elec"):
  hdr=None
  for i,r in enumerate(b[n].iter_rows(values_only=True)):
    if i<45 or n[0]=="1" and i<72:
      p=[(j,str(x)[:32]) for j,x in enumerate(r[:8]) if x is not None]
      q=[x if not isinstance(x,float) else round(x,3) for x in r[36:46]]
      if p or any(x is not None for x in q): print(n[:2],i,p,"|",[str(x)[:34] for x in q])
for u in ("https://cloud.highcharts.com/embed/_o5LqZ5Dk","https://cloud.highcharts.com/inject/_o5LqZ5Dk","https://cloud.highcharts.com/show/_o5LqZ5Dk"):
    try: d=get(u).decode(); print("HC",u,len(d),d[:5000])
    except Exception as e: print("HC",u,e)
