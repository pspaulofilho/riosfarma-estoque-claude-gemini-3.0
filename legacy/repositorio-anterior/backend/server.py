import os, sys, sqlite3, json, secrets, hashlib, hmac, time, re, base64, getpass, datetime, mimetypes, urllib.parse, pathlib, threading
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from importers import parse, FIELDS
from rules import analyze
ROOT=pathlib.Path(__file__).resolve().parents[1]; PRIVATE=ROOT/'private'; PRIVATE.mkdir(exist_ok=True)
DB=PRIVATE/'estoque.sqlite3'; FRONT=ROOT/'frontend'; PORT=int(os.getenv('PORT','8000')); ORIGIN=os.getenv('FRONTEND_ORIGIN',''); HOST=os.getenv('HOST','127.0.0.1')
LIMIT=35*1024*1024; previews={}; failures={}; lock=threading.Lock()
def db():
 c=sqlite3.connect(DB,timeout=30); c.row_factory=sqlite3.Row; return c
def now(): return datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3))).isoformat(timespec='seconds')
def pw(s):
 salt=secrets.token_hex(16); return salt+':'+hashlib.pbkdf2_hmac('sha256',s.encode(),bytes.fromhex(salt),600000).hex()
def verify(s,stored):
 salt,expected=stored.split(':'); return hmac.compare_digest(expected,hashlib.pbkdf2_hmac('sha256',s.encode(),bytes.fromhex(salt),600000).hex())
def audit(c,u,a,d=''): c.execute('INSERT INTO audit(data,usuario,acao,detalhes) VALUES(?,?,?,?)',(now(),u,a,str(d)[:2000]))
def rows(c,query,args=()): return [dict(r) for r in c.execute(query,args)]
def state(c):
 stock=rows(c,'SELECT * FROM stock'); fixed={r['endereco']:r['codigo'] for r in rows(c,'SELECT * FROM fixed')}; loc={r['endereco']:r for r in rows(c,'SELECT * FROM locations')}; config={r['key']:r['value'] for r in rows(c,'SELECT * FROM config')};
 return stock,fixed,loc,config

def insert_stock(c,records):
 c.executemany('INSERT INTO stock('+','.join(FIELDS)+') VALUES('+','.join('?' for _ in FIELDS)+')',[[r[k] for k in FIELDS] for r in records]); c.executemany('INSERT OR IGNORE INTO locations(endereco) VALUES(?)',[(r['endereco'],) for r in records])
def key(r): return tuple(r[k] for k in ('endereco','codigo','lote','sequencia'))
def compare(old,new):
 from collections import Counter
 def agg(rs):
  d=Counter();
  for r in rs:d[key(r)]+=r['estoque']
  return d
 a,b=agg(old),agg(new); return {'novos':len(b.keys()-a.keys()),'removidos':len(a.keys()-b.keys()),'quantidades':sum(a[k]!=b[k] for k in a.keys()&b.keys())}
def valid_address(a): return bool(re.fullmatch(r'\d{2}\.\d{2}\.0[0-6]',a))
class Handler(BaseHTTPRequestHandler):
 def end_headers(self):
  self.send_header('X-Content-Type-Options','nosniff'); self.send_header('Referrer-Policy','no-referrer'); self.send_header('Cache-Control','no-store');
  if ORIGIN and self.headers.get('Origin')==ORIGIN:self.send_header('Access-Control-Allow-Origin',ORIGIN); self.send_header('Vary','Origin'); self.send_header('Access-Control-Allow-Headers','Authorization, Content-Type'); self.send_header('Access-Control-Allow-Methods','GET, POST, OPTIONS')
  super().end_headers()
 def out(self,obj,status=200):
  raw=json.dumps(obj,ensure_ascii=False).encode(); self.send_response(status);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(raw))); self.end_headers();self.wfile.write(raw)
 def do_OPTIONS(self): self.send_response(204);self.end_headers()
 def do_GET(self): self.handle_request('GET')
 def do_POST(self): self.handle_request('POST')
 def handle_request(self,method):
  path=urllib.parse.urlsplit(self.path).path
  if not path.startswith('/api/'):
   if method!='GET': return self.out({'error':'Método inválido'},405)
   file=(FRONT/(urllib.parse.unquote(path).lstrip('/') or 'index.html')).resolve()
   if FRONT not in file.parents or not file.is_file():return self.out({'error':'Não encontrado'},404)
   raw=file.read_bytes();self.send_response(200);self.send_header('Content-Type',mimetypes.guess_type(file.name)[0] or 'application/octet-stream'); self.end_headers();self.wfile.write(raw);return
  try:
   with db() as c:
    size=int(self.headers.get('Content-Length',0));
    if size>LIMIT: return self.out({'error':'Arquivo acima do limite de 35 MB'},413)
    data=json.loads(self.rfile.read(size)) if method=='POST' and size else {}
    token=self.headers.get('Authorization','').removeprefix('Bearer '); hashed=hashlib.sha256(token.encode()).hexdigest()
    if path=='/api/login' and method=='POST':
     user=str(data.get('usuario','')).strip(); ip=self.client_address[0]; bucket=(ip,user.lower()); t=time.time(); f=failures.get(bucket,[]);f=[x for x in f if t-x<600]
     if len(f)>=5:return self.out({'error':'Muitas tentativas. Aguarde 10 minutos.'},429)
     u=c.execute('SELECT * FROM users WHERE username=?',(user,)).fetchone(); password=str(data.get('senha',''))[:512]
     if not u or not verify(password,u['password']): failures[bucket]=f+[t]; return self.out({'error':'Usuário ou senha inválidos'},401)
     failures.pop(bucket,None); tok=secrets.token_urlsafe(32); c.execute('DELETE FROM sessions WHERE expiry<?',(int(t),));c.execute('INSERT INTO sessions VALUES(?,?,?)',(hashlib.sha256(tok.encode()).hexdigest(),u['id'],int(t)+36000));audit(c,user,'Login');return self.out({'token':tok,'usuario':user,'perfil':u['role']})
    u=c.execute('SELECT users.* FROM sessions JOIN users ON users.id=sessions.user_id WHERE token=? AND expiry>?',(hashed,int(time.time()))).fetchone()
    if not u:return self.out({'error':'Entre no sistema novamente.'},401)
    name=u['username']; role=u['role']; admin=role=='Administrador'; editor=role in ('Administrador','Supervisor','Auxiliar')
    if path=='/api/logout' and method=='POST':c.execute('DELETE FROM sessions WHERE token=?',(hashed,));audit(c,name,'Logout');return self.out({'ok':True})
    if path=='/api/password' and method=='POST':
     new=str(data.get('nova','')); 
     if len(new)<10 or not verify(str(data.get('atual','')),u['password']):raise ValueError('Senha atual incorreta ou nova senha com menos de 10 caracteres.')
     c.execute('UPDATE users SET password=? WHERE id=?',(pw(new),u['id']));c.execute('DELETE FROM sessions WHERE user_id=? AND token!=?',(u['id'],hashed));audit(c,name,'Alterou senha');return self.out({'ok':True})
    if path=='/api/state' and method=='GET':
     stock,fixed,loc,config=state(c); alerts=analyze(stock,fixed,loc,float(config.get('limite',500)),config.get('exclusivo')=='true'); tasks=rows(c,'SELECT * FROM tasks ORDER BY id DESC'); inv=rows(c,'SELECT * FROM inventory ORDER BY id DESC');
     for r in tasks+inv:r['payload']=json.loads(r['payload'])
     return self.out({'usuario':name,'perfil':role,'stock':stock,'fixed':fixed,'locations':loc,'config':config,'alerts':alerts,'tasks':tasks,'inventory':inv,'imports':rows(c,'SELECT id,data,usuario,arquivo,quantidade,modo FROM imports ORDER BY id DESC'),'audit':rows(c,'SELECT * FROM audit ORDER BY id DESC LIMIT 500') if admin else [],'users':rows(c,'SELECT id,username,role FROM users') if admin else []})
    if method!='POST':return self.out({'error':'Rota inválida'},404)
    if path=='/api/preview' and editor:
     raw=base64.b64decode(data['base64'],validate=True); result=parse(raw,str(data['name'])); p=secrets.token_urlsafe(16); old=rows(c,'SELECT * FROM stock');
     with lock:
      for k,v in list(previews.items()):
       if time.time()-v[0]>1800:previews.pop(k,None)
      previews[p]=(time.time(),name,result,str(data['name'])[:200]);
     return self.out({'id':p,'total':len(result['records']),'sample':result['records'][:20],'errors':result['errors'][:100],'errorCount':len(result['errors']),'warnings':result['warnings'],'diff':compare(old,result['records'])})
    if path=='/api/import' and editor:
     with lock: v=previews.get(data.get('id'))
     if not v or v[1]!=name or time.time()-v[0]>1800:raise ValueError('Prévia expirada. Selecione o arquivo novamente.')
     _,_,res,filename=v; records=res['records'];mode=data.get('modo'); old=rows(c,'SELECT * FROM stock');
     if not records or res['errors'] or res['warnings']:raise ValueError('Importação bloqueada: corrija os erros e avisos no arquivo de origem.')
     if mode not in ('completo','parcial'):raise ValueError('Selecione o tipo de relatório.')
     if mode=='parcial':
      keys={key(r) for r in records}; records=[r for r in old if key(r) not in keys]+records
     c.execute('DELETE FROM stock');insert_stock(c,records);c.execute('INSERT INTO imports(data,usuario,arquivo,quantidade,modo,snapshot) VALUES(?,?,?,?,?,?)',(now(),name,filename,len(records),mode,json.dumps(records)));audit(c,name,'Importação',filename);previews.pop(data['id'],None);return self.out({'ok':True,'total':len(records)})
    if path=='/api/restore' and admin:
     r=c.execute('SELECT snapshot FROM imports WHERE id=?',(int(data['id']),)).fetchone();
     if not r:raise ValueError('Importação inexistente')
     records=json.loads(r[0]);c.execute('DELETE FROM stock');insert_stock(c,records);c.execute('INSERT INTO imports(data,usuario,arquivo,quantidade,modo,snapshot) VALUES(?,?,?,?,?,?)',(now(),name,'Restauração '+str(data['id']),len(records),'restaurado',json.dumps(records)));audit(c,name,'Restauração',data['id']);return self.out({'ok':True})
    if path=='/api/location' and admin:
     a=str(data['endereco']); cap=float(data['capacidade']);
     if not valid_address(a) or cap<0:raise ValueError('Endereço ou capacidade inválida')
     c.execute('INSERT INTO locations VALUES(?,?,?) ON CONFLICT(endereco) DO UPDATE SET capacidade=excluded.capacidade,bloqueado=excluded.bloqueado',(a,cap,int(bool(data.get('bloqueado')))));audit(c,name,'Endereço',a);return self.out({'ok':True})
    if path=='/api/fixed' and admin:
     a=str(data['endereco']); code=str(data.get('codigo','')).strip()
     if not valid_address(a) or (code and not code.isdigit()):raise ValueError('Endereço ou código inválido')
     if code:c.execute('INSERT INTO fixed VALUES(?,?) ON CONFLICT(endereco) DO UPDATE SET codigo=excluded.codigo',(a,code));c.execute('INSERT OR IGNORE INTO locations(endereco) VALUES(?)',(a,))
     else:c.execute('DELETE FROM fixed WHERE endereco=?',(a,))
     audit(c,name,'Endereço fixo',a);return self.out({'ok':True})
    if path=='/api/fixed-batch' and admin:
     items=data['items'];
     if not isinstance(items,list) or len(items)>10000:raise ValueError('Lista inválida')
     for item in items:
      a=str(item['endereco']); code=str(item['codigo']);
      if not valid_address(a) or not code.isdigit():raise ValueError('Endereço fixo inválido: '+a)
      c.execute('INSERT INTO fixed VALUES(?,?) ON CONFLICT(endereco) DO UPDATE SET codigo=excluded.codigo',(a,code));c.execute('INSERT OR IGNORE INTO locations(endereco) VALUES(?)',(a,))
     audit(c,name,'Importação de endereços fixos',len(items));return self.out({'ok':True})
    if path=='/api/config' and admin:
     n=int(data['limite']);
     if n<0:raise ValueError('Limite inválido')
     for k,v in [('limite',str(n)),('exclusivo',str(bool(data.get('exclusivo'))).lower())]:c.execute('INSERT INTO config VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',(k,v))
     audit(c,name,'Configuração');return self.out({'ok':True})
    if path=='/api/task' and editor:
     stock,fixed,loc,config=state(c); matches=analyze(stock,fixed,loc,float(config.get('limite',500)),config.get('exclusivo')=='true'); sel=data['item']; item=next((x for x in matches if x==sel and x['destino'] and x['quantidade']),None)
     if not item:raise ValueError('Sugestão indisponível ou desatualizada.')
     existing=rows(c,"SELECT payload FROM tasks WHERE status NOT IN ('Cancelada','Confirmada')")
     for ex in existing:
      old=json.loads(ex['payload']);
      if old['origem']==item['origem'] or old['destino']==item['destino']:raise ValueError('Origem ou destino já reservado por outra tarefa ativa.')
     c.execute('INSERT INTO tasks(data,usuario,payload,status,responsavel,observacao) VALUES(?,?,?,?,?,?)',(now(),name,json.dumps(item),'Pendente',str(data.get('responsavel',''))[:100],''));audit(c,name,'Criou tarefa',item['codigo']);return self.out({'ok':True})
    if path=='/api/task-status':
     status=data['status'];
     if status not in ('Pendente','Em andamento','Aguardando confirmação no ERP','Cancelada','Confirmada') or (status in ('Cancelada','Confirmada','Pendente') and not editor):raise ValueError('Status não autorizado')
     task=c.execute('SELECT * FROM tasks WHERE id=?',(int(data['id']),)).fetchone()
     if not task or (not editor and task['responsavel']!=name):raise ValueError('Tarefa não atribuída a este usuário')
     c.execute('UPDATE tasks SET status=? WHERE id=?',(status,int(data['id'])));audit(c,name,'Atualizou tarefa',str(data['id'])+' '+status);return self.out({'ok':True})
    if path=='/api/inventory' and editor:
     r=c.execute('SELECT * FROM stock WHERE id=?',(int(data['id']),)).fetchone(); qty=float(data['quantidade']);
     if not r or qty<0:raise ValueError('Registro ou quantidade inválida')
     payload=dict(r);payload.update(fisico=qty,diferenca=qty-r['estoque'],observacao=str(data.get('observacao',''))[:1000]);c.execute('INSERT INTO inventory(data,usuario,payload) VALUES(?,?,?)',(now(),name,json.dumps(payload)));audit(c,name,'Inventário',r['codigo']);return self.out({'ok':True})
    if path=='/api/user' and admin:
     username=str(data['usuario']).strip(); password=str(data['senha']); profile=data['perfil'];
     if not username or len(password)<10 or profile not in ('Administrador','Supervisor','Auxiliar','Operador'):raise ValueError('Usuário, senha ou perfil inválido')
     old=c.execute('SELECT id FROM users WHERE username=?',(username,)).fetchone();
     if old:
      c.execute('UPDATE users SET password=?,role=? WHERE id=?',(pw(password),profile,old[0]));c.execute('DELETE FROM sessions WHERE user_id=?',(old[0],))
     else:c.execute('INSERT INTO users(username,password,role) VALUES(?,?,?)',(username,pw(password),profile))
     audit(c,name,'Cadastrou/redefiniu usuário',username);return self.out({'ok':True})
    if path=='/api/backup' and admin:
     dest=PRIVATE/'backups';dest.mkdir(exist_ok=True); filename='backup-'+str(int(time.time()))+'.sqlite3'; target=sqlite3.connect(dest/filename);c.backup(target);target.close();audit(c,name,'Backup',filename);return self.out({'ok':True,'arquivo':filename})
    return self.out({'error':'Ação não autorizada'},403)
  except (ValueError,KeyError,TypeError,ImportError,sqlite3.IntegrityError) as e:return self.out({'error':str(e)},400)
  except Exception as e:print('Erro:',type(e).__name__,str(e),file=sys.stderr);return self.out({'error':'Falha ao processar a operação. Consulte o terminal.'},500)

def main():
 with db() as c:
  c.executescript((ROOT/'database/schema.sql').read_text());
  if '--reset-admin' in sys.argv or not c.execute('SELECT 1 FROM users LIMIT 1').fetchone():
   print('Configure o administrador local.'); user=input('Usuário [admin]: ').strip() or 'admin'; password=getpass.getpass('Senha (mínimo 10 caracteres): '); confirm=getpass.getpass('Repita a senha: ')
   if len(password)<10 or password!=confirm:sys.exit('Senha inválida.')
   c.execute('INSERT INTO users(username,password,role) VALUES(?,?,?) ON CONFLICT(username) DO UPDATE SET password=excluded.password,role=excluded.role',(user,pw(password),'Administrador'));c.execute('DELETE FROM sessions');print('Administrador configurado.')
   if '--reset-admin' in sys.argv:return
 print(f'RIOSFARMA: http://{HOST}:{PORT} — Ctrl+C para encerrar.');ThreadingHTTPServer((HOST,PORT),Handler).serve_forever()
if __name__=='__main__':main()
