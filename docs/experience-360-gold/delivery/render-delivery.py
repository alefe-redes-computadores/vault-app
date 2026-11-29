from pathlib import Path
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.enums import TA_LEFT
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image, PageBreak

root = Path(__file__).resolve().parent
styles = getSampleStyleSheet()
body = ParagraphStyle('body', parent=styles['BodyText'], leading=15, spaceAfter=8, textColor=HexColor('#203342'))
title = ParagraphStyle('title', parent=styles['Title'], fontSize=25, leading=30, alignment=TA_LEFT, textColor=HexColor('#102738'))
label = ParagraphStyle('label', parent=body, fontSize=9, textColor=HexColor('#006963'), spaceAfter=6)
head = ParagraphStyle('head', parent=styles['Heading2'], textColor=HexColor('#102738'), keepWithNext=True)
small = ParagraphStyle('small', parent=body, fontSize=8, leading=11)
P = lambda text, style=body: Paragraph(text, style)

report = SimpleDocTemplate(str(root / 'VAULT-EXPERIENCE-360-ENTREGA-LAB.pdf'), pagesize=A4, leftMargin=42, rightMargin=42, topMargin=42, bottomMargin=40)
story = [
    P('VAULT EXPERIENCE 360', label),
    P('Entrega de laboratório', title),
    P('Reconciliação H01 e Macro02 · publicação em HOLD', label),
    P('O pacote reúne o delta reproduzível da reconciliação, as evidências do Chromium e os resultados dos contratos de regressão. Os ensaios usaram dados sintéticos e ambiente local.'),
    P('O que foi comprovado', head),
]
data = [[P('Cobertura', label), P('Evidência', label)]]
for line in (root / 'RESULTADOS.txt').read_text().splitlines():
    if '\t' in line:
        k, v = line.split('\t', 1)
        data.append([P(k, small), P(v, small)])
table = Table(data, colWidths=[126, 385], hAlign='LEFT')
table.setStyle(TableStyle([('VALIGN',(0,0),(-1,-1),'TOP'),('BACKGROUND',(0,0),(-1,0),HexColor('#E2F1ED')),('ROWBACKGROUNDS',(0,1),(-1,-1),[HexColor('#F5F8FA'), HexColor('#FFFFFF')]),('LEFTPADDING',(0,0),(-1,-1),8),('TOPPADDING',(0,0),(-1,-1),7),('BOTTOMPADDING',(0,0),(-1,-1),5)]))
story += [table, Spacer(1,12), P('Limites da homologação', head), P('As capturas documentam os cenários da matriz em Chromium, com teclado simulado. A interação em aparelho Android físico e a validação produtiva de sincronização continuam fora do ensaio. A fidelidade visual integral às referências congeladas e combinações fora da matriz exigem validação específica.'), P('Recuperação', head), P('O arquivo REPRODUCAO.md identifica a base, a árvore reconstruída e o rollback. O manifesto SHA-256 acompanha o pacote.'), PageBreak(), P('Central Premium · estados excepcionais', title)]
width=153
data=[]
images=[]
for w in (320,390,430):
    path=root/'reconciled'/str(w)/'mixed-stock-dialog.png'
    if not path.exists(): path=root/str(w)/'mixed-stock-dialog.png'
    pic=Image(str(path))
    height=min(448, width*pic.imageHeight/pic.imageWidth)
    pic.drawHeight=height
    pic.drawWidth=height*pic.imageWidth/pic.imageHeight
    images.append(pic)
story.append(Table([[P(f'{w} px', label) for w in (320,390,430)], images], colWidths=[170,170,170], hAlign='LEFT', style=[('VALIGN',(0,0),(-1,-1),'TOP')]))
story.append(P('Na mesma faixa horária, as duas doses com estoque comprovado entram na revisão coletiva. A dose com saldo zerado permanece acessível pela conferência individual.'))
def footer(canvas, doc):
    canvas.setFillColor(HexColor('#516370'))
    canvas.setFont('Helvetica',8)
    canvas.drawString(42,22,'VAULT EXPERIENCE 360  •  LABORATÓRIO')
    canvas.drawRightString(553,22,str(doc.page))
report.build(story,onFirstPage=footer,onLaterPages=footer)
