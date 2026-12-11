import re, io, csv, datetime as dt, xml.etree.ElementTree as ET, zipfile, unicodedata
FIELDS=['endereco','codigo','descricao','sequencia','lote','fornecedor','classificacao','validade','grupo','estoque']
NS='{urn:schemas-microsoft-com:office:spreadsheet}'
def norm(s): return ''.join(c for c in unicodedata.normalize('NFD',str(s)) if unicodedata.category(c)!='Mn').lower().strip()
def date(v):
 if isinstance(v,(dt.date,dt.datetime)): return v.strftime('%Y-%m-%d')
 s=str(v or '').strip();
 for fmt in ('%d/%m/%y','%d/%m/%Y','%Y-%m-%d','%Y-%m-%dT%H:%M:%S.%f'):
  try: return dt.datetime.strptime(s,fmt).date().isoformat()
  except ValueError: pass
 return ''
def number(v):
 s=str(v).strip().replace(' ',''); return float(s.replace('.','').replace(',','.') if ',' in s else s)
def xml_rows(raw):
 root=ET.fromstring(raw); out=[]; merged={}
 for idx,row in enumerate(root.iter(NS+'Row')):
  vals=['']*10; pos=0
  for p,(val,end) in list(merged.items()):
   if idx<=end and p<10: vals[p]=val
   else: merged.pop(p,None)
  for c in row.findall(NS+'Cell'):
   if NS+'Index' in c.attrib: pos=int(c.attrib[NS+'Index'])-1
   d=c.find(NS+'Data'); val=d.text if d is not None and d.text is not None else ''
   if pos<10: vals[pos]=val
   if NS+'MergeDown' in c.attrib: merged[pos]=(val,idx+int(c.attrib[NS+'MergeDown']))
   pos+=1+int(c.get(NS+'MergeAcross','0'))
  out.append(vals)
 return out
def pdf_rows(raw):
 import fitz
 doc=fitz.open(stream=raw,filetype='pdf'); result=[]; warnings=[]
 for page in doc:
  tables=[]
  if hasattr(page,'find_tables'):
   try: tables=page.find_tables().tables
   except Exception: pass
  used=False
  for tab in tables:
   rows=tab.extract()
   if any('endereco' in norm(' '.join(str(x or '') for x in row)) for row in rows) or (rows and len(rows[0])==10):
    result.extend(rows); used=True
  if not used:
   # Derive columns from actual header x coordinates; no guessing of missing values.
   words=page.get_text('words'); headers=[]
   names=['endereco','cod_produto_rel','descricao','sequencia','lote','fornecedor','classificacao','validadelote','grupo','estoque']
   for name in names:
    candidates=[w for w in words if norm(w[4]).replace(' ','')==name]
    if candidates: headers.append(candidates[0])
   if len(headers)==10 and all(headers[i][0]<headers[i+1][0] for i in range(9)):
    y=max(w[3] for w in headers); bounds=[w[0]-3 for w in headers]+[page.rect.width+1]; lines=[]
    for w in sorted([w for w in words if w[1]>=y],key=lambda w:(w[1],w[0])):
     if not lines or abs(w[1]-lines[-1][0])>3: lines.append((w[1],[]))
     lines[-1][1].append(w)
    for _,line in lines:
     row=['']*10
     for w in sorted(line,key=lambda w:w[0]):
      for i in range(10):
       if bounds[i]<=w[0]<bounds[i+1]: row[i]+=(' ' if row[i] else '')+w[4];break
     if re.fullmatch(r'\d{2}\.\d{2}\.\d{2}',row[0]) or re.fullmatch(r'\d+',row[1]): result.append(row)
    used=True
   if not used: warnings.append(f'Página {page.number+1}: tabela não reconhecida; confira o layout ou utilize Excel. PDF digitalizado requer OCR externo.')
 return result,warnings

def parse(raw,name):
 warnings=[]; suffix=name.lower().rsplit('.',1)[-1]
 if raw.lstrip(b'\xef\xbb\xbf \r\n\t').startswith(b'<'): rows=xml_rows(raw)
 elif raw.startswith(b'PK'):
  import openpyxl
  wb=openpyxl.load_workbook(io.BytesIO(raw),read_only=False,data_only=True); ws=wb.active
  merged={}
  for rg in ws.merged_cells.ranges:
   for r in range(rg.min_row,rg.max_row+1):
    if rg.min_col==1: merged[r]=ws.cell(rg.min_row,1).value
  rows=[]
  for i,row in enumerate(ws.iter_rows(values_only=True),1):
   row=list(row); 
   if row and i in merged: row[0]=merged[i]
   rows.append(row)
 elif raw.startswith(b'%PDF'): rows,warnings=pdf_rows(raw)
 elif raw.startswith(bytes.fromhex('D0CF11E0')):
  import xlrd
  sh=xlrd.open_workbook(file_contents=raw,formatting_info=True).sheet_by_index(0); rows=[sh.row_values(i) for i in range(sh.nrows)]
  for a,b,c,d in sh.merged_cells:
   if c==0:
    for i in range(a,b): rows[i][0]=rows[a][0]
  for i in range(sh.nrows):
   if sh.ncols>7 and sh.cell_type(i,7)==xlrd.XL_CELL_DATE: rows[i][7]=xlrd.xldate_as_datetime(rows[i][7],sh.book.datemode)
 else: raise ValueError('Formato não reconhecido. Envie XML, XLS, XLSX ou PDF.')
 records=[]; errors=[]; current=''; active=False
 for i,row in enumerate(rows,1):
  row=(list(row)+['']*10)[:10]; row=[x if x is not None else '' for x in row]
  if 'endereco' in norm(row[0]) and ('produto' in norm(row[1]) or 'codigo' in norm(row[1])): active=True; continue
  if re.fullmatch(r'\d{2}\.\d{2}\.\d{2}',str(row[0]).strip()): current=str(row[0]).strip(); active=True
  if not active or not any(row[1:]): continue
  if norm(row[0]).startswith('total') or norm(row[1]).startswith('total'): continue
  if not row[1] and not row[2]: continue
  try:
   addr=str(row[0]).strip() or current; code=str(row[1]).strip(); code=re.sub(r'\.0$','',code); seq=number(row[3]); qty=number(row[9]); val=date(row[7]);
   if not re.fullmatch(r'\d{2}\.\d{2}\.0[0-6]',addr) or not re.fullmatch(r'\d+',code) or not str(row[2]).strip() or seq<1 or seq%1 or qty<0 or not val: raise ValueError('endereço, código, sequência, validade ou estoque inválido')
   records.append(dict(zip(FIELDS,[addr,code,str(row[2]).strip(),int(seq),str(row[4]).strip(),str(row[5]).strip(),str(row[6]).strip(),val,str(row[8]).strip(),qty])))
  except Exception as e: errors.append({'linha':i,'motivo':str(e),'dados':[str(x) for x in row]})
 if not records: warnings.append('Nenhum registro válido encontrado.')
 return {'records':records,'errors':errors,'warnings':warnings}
