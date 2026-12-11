from collections import defaultdict
from datetime import date

def controlled(r): return r['grupo'].strip().upper()=='CONTROLADOS'
def allowed(r,a,fixed,locations,exclusive=False):
 if a not in locations or locations[a].get('bloqueado'): return False
 ru,p,h=map(int,a.split('.'))
 if controlled(r) and (ru!=3 or p%2==0): return False
 if exclusive and ru==3 and p%2 and not controlled(r): return False
 if a in fixed and fixed[a]!=r['codigo']: return False
 return True

def analyze(rows,fixed,locations,limit=500,exclusive=False):
 groups=defaultdict(list); bycode=defaultdict(list); occupied=defaultdict(list)
 for r in rows:
  groups[(r['endereco'],r['codigo'])].append(r); bycode[r['codigo']].append(r); occupied[r['endereco']].append(r)
 alerts=[]; today=date.today().isoformat(); reserved=set()
 def add(kind,r,msg,dest='',src='',qty=None):
  alerts.append({'tipo':kind,'codigo':r['codigo'],'descricao':r['descricao'],'lote':r.get('lote',''),'sequencia':r.get('sequencia',0),'origem':src or r['endereco'],'destino':dest,'quantidade':qty,'motivo':msg})
 def candidates(r,heights):
  a=r['endereco']; ar,ap,ah=map(int,a.split('.'))
  return sorted([b for b in locations if b not in occupied and b not in reserved and allowed(r,b,fixed,locations,exclusive) and int(b[-2:]) in heights and locations[b].get('capacidade',0)>=r['estoque']],key=lambda b:(heights.index(int(b[-2:])),abs(int(b[:2])-ar),abs(int(b[3:5])-ap)))
 for r in rows:
  a=r['endereco']; ru,p,h=map(int,a.split('.')); seq=r['sequencia']; expiry=r['validade']; isfixed=fixed.get(a)==r['codigo']; heights=None; msg=''; kind='Reorganização'
  if expiry and expiry<today: add('Validade',r,'Produto vencido — não abastecer'); continue
  if expiry and (date.fromisoformat(expiry)-date.today()).days<=90: add('Validade',r,'Validade em até 90 dias')
  if controlled(r) and (ru!=3 or p%2==0): kind='Controlados'; msg='Endereço incompatível com regra de controlados'; heights=[0,1,2,3,4] if seq==1 else [4,5,6,3,2,1,0]
  elif a in fixed and not isfixed: msg='Produto incompatível com endereço fixo'; heights=[0,1,2,3,4] if seq==1 else [4,5,6,3,2,1,0]
  elif locations.get(a,{}).get('bloqueado'): msg='Endereço bloqueado'; heights=[0,1,2,3,4] if seq==1 else [4,5,6,3,2,1,0]
  elif not isfixed and seq==1 and h>4: msg='Sequência 1 acima da altura 04'; heights=[0,1,2,3,4]
  elif not isfixed and seq>=3 and h<4: msg='Sequência 3+ em altura inferior'; heights=[4,5,6]
  if heights is not None:
   opts=candidates(r,heights); dest=opts[0] if opts else ''
   if dest: reserved.add(dest)
   add(kind,r,msg+('' if dest else ' — sem destino confirmado com capacidade.'),dest,qty=r['estoque'] if dest else None)
 for a,code in fixed.items():
  if (a,code) not in groups and bycode.get(code):
   base=dict(bycode[code][0],endereco=a,estoque=0); groups[(a,code)]=[base]
 used=defaultdict(float); destused=defaultdict(float)
 for (a,code),rs in groups.items():
  total=sum(r['estoque'] for r in rs); r=min(rs,key=lambda x:x['sequencia']); seq=r['sequencia'];
  if total>limit: continue
  options=sorted([s for s in bycode[code] if s['endereco']!=a and s['sequencia'] in (seq,seq+1) and s['validade']>=today and s['estoque']>0],key=lambda s:(s['sequencia'],s['validade'],abs(int(s['endereco'][:2])-int(a[:2])),abs(int(s['endereco'][3:5])-int(a[3:5]))))
  if not allowed(r,a,fixed,locations,exclusive): add('Abastecimento',r,'Estoque baixo — destino incompatível ou não cadastrado');continue
  cap=locations[a].get('capacidade',0); free=cap-sum(x['estoque'] for x in occupied[a])-destused[a]
  if free<=0: add('Abastecimento',r,'Estoque baixo — confira capacidade do endereço');continue
  chosen=False
  for s in options:
   k=(s['endereco'],s['codigo'],s['lote'],s['sequencia']); qty=min(s['estoque']-used[k],free,max(0,limit+1-total));
   if qty<=0: continue
   used[k]+=qty; destused[a]+=qty; add('Abastecimento',s,f'Estoque no destino: {total:g}; sequência atual {seq}',a,s['endereco'],qty);chosen=True;break
  if not chosen: add('Abastecimento',r,'Estoque baixo — sem origem compatível')
 return alerts
