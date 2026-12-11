import sys, pathlib, unittest
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'backend'))
from rules import analyze, allowed
from importers import parse
class Tests(unittest.TestCase):
 def row(self,a,seq=1,qty=500,grupo='MEDICAMENTOS'):
  return dict(endereco=a,codigo='1',descricao='Teste fictício',sequencia=seq,lote='A',validade='2099-01-01',grupo=grupo,estoque=qty)
 def test_controlled(self):
  r=self.row('03.02.01',grupo='CONTROLADOS'); loc={a:{'capacidade':1000} for a in ['03.02.01','03.03.01']}; self.assertFalse(allowed(r,'03.02.01',{},loc));self.assertTrue(allowed(r,'03.03.01',{},loc));self.assertTrue(any(a['tipo']=='Controlados' for a in analyze([r],{},loc)))
 def test_threshold(self):
  loc={'01.01.01':{'capacidade':1000},'01.02.01':{'capacidade':1000}}; a=self.row('01.01.01');b=self.row('01.02.01',2,900); self.assertTrue(any(x['destino']=='01.01.01' for x in analyze([a,b],{},loc)));a['estoque']=501;self.assertFalse(any(x['tipo']=='Abastecimento' for x in analyze([a,b],{},loc)))
 def test_heights(self):
  a=self.row('01.01.05',1,800);loc={'01.01.05':{'capacidade':1000},'01.02.01':{'capacidade':1000}};self.assertTrue(any(x['destino']=='01.02.01' for x in analyze([a],{},loc)))
if __name__=='__main__':unittest.main()
