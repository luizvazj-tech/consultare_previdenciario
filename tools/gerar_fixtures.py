"""Gera os PDFs de teste do CNIS (tests/fixtures). Requer reportlab.
Uso: python3 tools/gerar_fixtures.py
Os dados são fictícios (NIT, CNPJ e nomes inventados)."""
import os, sys
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib import pdfencrypt

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tests', 'fixtures')
os.makedirs(OUT, exist_ok=True)

def linhas_cnis():
    L = ['INSS - CNIS - Extrato Previdenciário',
         'Identificação do Filiado NIT: 123.45678.90-1 Nome: SEGURADO FICTICIO DE TESTE Data de nascimento: 10/05/1970',
         'Relações Previdenciárias',
         'Seq. NIT Código Emp. Origem do Vínculo Data Início Data Fim Tipo Filiado no Vínculo Últ. Remun.',
         '1 123.45678.90-1 12.345.678/0001-90 EMPRESA ALFA LTDA 01/03/1995 31/12/2005 Empregado 12/2005',
         'Competência Remuneração Competência Remuneração Competência Remuneração']
    v = 900.0
    comps = []
    for y in range(1995, 2006):
        for m in range(1, 13):
            if y == 1995 and m < 3: continue
            comps.append((m, y, v)); v += 15
    for i in range(0, len(comps), 3):
        L.append(' '.join(f'{m:02d}/{y} {fmt(val)}' for m, y, val in comps[i:i+3]))
    L += ['2 123.45678.90-1 98.765.432/0001-10 BETA SERVICOS S.A. 01/02/2006 15/11/2019 Empregado 11/2019 PEXT',
          'Competência Remuneração Competência Remuneração Competência Remuneração']
    comps = []
    v = 2500.0
    for y in range(2006, 2020):
        for m in range(1, 13):
            if (y == 2006 and m < 2) or (y == 2019 and m > 11): continue
            comps.append((m, y, v)); v += 20
    for i in range(0, len(comps), 3):
        L.append(' '.join(f'{m:02d}/{y} {fmt(val)}' for m, y, val in comps[i:i+3]))
    L += ['3 123.45678.90-1 Recolhimento Contribuinte Individual 01/01/2020 Contribuinte Individual 12/2025',
          'Competência Data Pgto. Contribuição Salário Contribuição Indicadores']
    for y in range(2020, 2026):
        for m in range(1, 13):
            L.append(f'{m:02d}/{y} 15/{(m % 12) + 1:02d}/{y + (1 if m == 12 else 0)} {fmt(0.2 * 3000)} {fmt(3000)}' + (' PREC-MENOR-MIN' if (y, m) == (2021, 5) else ''))
    return L

def fmt(v):
    s = f'{v:,.2f}'
    return s.replace(',', 'X').replace('.', ',').replace('X', '.')

def escrever(c, L, largura, altura, rot=False):
    y = altura - 40
    for ln in L:
        if y < 40:
            c.showPage()
            if rot: c.setPageRotation(90)
            y = altura - 40
        c.setFont('Helvetica', 7)
        c.drawString(30, y, ln)
        y -= 10

def retrato():
    c = canvas.Canvas(os.path.join(OUT, 'cnis_retrato.pdf'), pagesize=A4)
    escrever(c, linhas_cnis(), *A4)
    c.save()

def paisagem_rotacionada():
    """Página A4 em pé com /Rotate 90 e conteúdo desenhado girado, como o extrato do Meu INSS:
    o leitor exibe a página em paisagem e o texto fica horizontal."""
    W, H = A4
    c = canvas.Canvas(os.path.join(OUT, 'cnis_paisagem_rotate90.pdf'), pagesize=A4)
    L = linhas_cnis()
    por_pag = 45
    for p in range(0, len(L), por_pag):
        c.setPageRotation(90)
        c.saveState()
        # sistema de coordenadas "paisagem" (largura H, altura W): o ponto (x, y) vai a (W − y, x) na página em pé,
        # que, exibida girada 90° no sentido horário, mostra o texto na horizontal
        c.translate(W, 0)
        c.rotate(90)
        y = W - 30
        c.setFont('Helvetica', 7)
        for ln in L[p:p + por_pag]:
            c.drawString(30, y, ln); y -= 11
        c.restoreState()
        c.showPage()
    c.save()

def digitalizado():
    c = canvas.Canvas(os.path.join(OUT, 'cnis_digitalizado.pdf'), pagesize=A4)
    for i in range(40):
        c.rect(30, 800 - i * 18, 500, 10, fill=1, stroke=0)
    c.save()

def com_senha():
    enc = pdfencrypt.StandardEncryption('1234', canPrint=0)
    c = canvas.Canvas(os.path.join(OUT, 'cnis_senha.pdf'), pagesize=A4, encrypt=enc)
    escrever(c, linhas_cnis()[:30], *A4)
    c.save()

def sem_remuneracoes():
    c = canvas.Canvas(os.path.join(OUT, 'cnis_sem_remuneracoes.pdf'), pagesize=A4)
    L = [x for x in linhas_cnis() if not x[:2].isdigit() or ' 123.45678' in x]
    L = [x for x in L if not (len(x) > 7 and x[2] == '/' and x[:2].isdigit())]
    escrever(c, L, *A4)
    c.save()

if __name__ == '__main__':
    retrato(); paisagem_rotacionada(); digitalizado(); com_senha(); sem_remuneracoes()
    with open(os.path.join(OUT, 'nao_e_pdf.pdf'), 'w') as f:
        f.write('isto nao e um PDF\n')
    print('ok', sorted(os.listdir(OUT)))
