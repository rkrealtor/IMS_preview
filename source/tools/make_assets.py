# Creates icons, sample documents and the blank template for the package. All content fictional.
import sys, os, openpyxl, datetime
from PIL import Image, ImageDraw
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation
out = sys.argv[1]; inv = sys.argv[2]
os.makedirs(f'{out}/icons', exist_ok=True); os.makedirs(f'{out}/Documents', exist_ok=True); os.makedirs(f'{out}/templates', exist_ok=True)
# ---- icons
def icon(size, maskable=False):
    s = size * 4; im = Image.new('RGBA', (s, s), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    pad = 0 if maskable else s * 0.03
    d.rounded_rectangle([pad, pad, s - pad, s - pad], radius=0 if maskable else s * 0.22, fill=(23, 87, 172, 255))
    k = s / 32 * (0.78 if maskable else 1); o = (s - 32 * k) / 2; w = int(2.3 * k)
    P = lambda x, y: (o + x * k, o + y * k)
    d.line([P(8, 25), P(8, 12), P(16, 7), P(24, 12), P(24, 25)], fill='white', width=w, joint='curve')
    d.line([P(12.5, 25), P(12.5, 19), P(19.5, 19), P(19.5, 25)], fill='white', width=w)
    d.line([P(12, 14.5), P(14, 14.5)], fill='white', width=w); d.line([P(18, 14.5), P(20, 14.5)], fill='white', width=w)
    return im.resize((size, size), Image.LANCZOS)
for n in (180, 192, 512): icon(n).save(f'{out}/icons/icon-{n}.png')
icon(512, True).save(f'{out}/icons/icon-maskable-512.png')
open(f'{out}/icons/icon.svg', 'w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="1" y="1" width="30" height="30" rx="7" fill="#1757ac"/><path d="M8 25V12l8-5 8 5v13" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M12.5 25v-6h7v6M12 14.5h2M18 14.5h2" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></svg>')
# ---- sample documents for every file name in the demo inventory
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas
wb = openpyxl.load_workbook(inv, data_only=True); ws = wb['Inventory']
hdr = [c.value for c in ws[1]]; fi = hdr.index('File Name')
names = set()
for r in ws.iter_rows(min_row=2, values_only=True):
    if r[fi]: names.update(x.strip() for x in str(r[fi]).split(';') if x.strip())
made = 0
for n in sorted(names):
    if '/' in n or '\\' in n: continue
    ext = n.rsplit('.', 1)[-1].lower(); p = f'{out}/Documents/{n}'
    if ext == 'pdf':
        c = canvas.Canvas(p, pagesize=A4); c.setTitle(n)
        c.setFont('Helvetica-Bold', 20); c.drawString(60, 770, 'SAMPLE DOCUMENT - FICTIONAL')
        c.setFont('Helvetica', 12); c.drawString(60, 740, n)
        c.drawString(60, 715, 'Leave and Licence Agreement (demonstration only).')
        c.drawString(60, 695, 'All names and numbers in this demo are invented.')
        c.rect(50, 80, 495, 590); c.save(); made += 1
    elif ext in ('png', 'jpg', 'jpeg'):
        im = Image.new('RGB', (900, 1200), (250, 250, 247)); d = ImageDraw.Draw(im)
        d.rectangle([30, 30, 870, 1170], outline=(60, 60, 60), width=4)
        d.text((70, 80), 'SAMPLE SCAN - FICTIONAL', fill=(20, 20, 20)); d.text((70, 120), n, fill=(60, 60, 60))
        im.save(p, quality=80) if ext != 'png' else im.save(p); made += 1
print('documents', made, 'of', len(names))
# ---- blank template: the sample workbook with its data rows removed, plus registry and building sheets
t = openpyxl.load_workbook(inv)
ws = t['Inventory']; ws.delete_rows(2, ws.max_row)
for col in ('D', 'H', 'K'):
    for row in range(2, 1001): ws[f'{col}{row}'].number_format = '@'
for col in ('L', 'M'):
    for row in range(2, 1001): ws[f'{col}{row}'].number_format = 'dd-mmm-yyyy'
ws.data_validations.dataValidation = []
dv = DataValidation(type='list', formula1='"Self-Occupied,Rental,Vacant"', allow_blank=True, showErrorMessage=True, errorTitle='Current Status', error='Choose Self-Occupied, Rental or Vacant.')
ws.add_data_validation(dv); dv.add('I2:I5000')
sop = t['SOP']
for row in sop.iter_rows():
    for c in row:
        if isinstance(c.value, str):
            if c.value.strip() == 'Do not password-protect the file.':
                c.value = 'To protect the file, use Excel: File > Info > Protect Workbook > Encrypt with Password. The app asks for the password. (Protect Sheet is NOT encryption.)'
            c.value = c.value.replace('Property_Inventory_App.html        <- double-click to open the program', 'index.html                          <- double-click to open the program')
blue = PatternFill('solid', fgColor='DDE6F4')
ag = t.create_sheet('Agreements')
ah = ['SR. NO.', 'CORPORATE CLIENT (TENANT / LICENSEE)', 'BUILDING NAME', 'BUILDING CODE', 'WING NAME', 'FLAT / UNIT NO.', 'FLOOR', 'PROPERTY TYPE', 'OWNER NAME (LICENSOR)', 'TENANT NAME (AS REGISTERED)', 'AUTHORIZED SIGNATORIES / POA', 'MONTHLY RENT (₹)', 'SECURITY DEPOSIT (₹)', 'RENT ESCALATION (₹ / MONTH, PERIOD-WISE)', 'TENURE (MONTHS)', 'RENTAL TENURE START DATE', 'RENTAL TENURE END DATE', 'AGREEMENT TYPE', 'DOCUMENT NO.', 'REGISTRATION DATE', 'DATE OF EXECUTION', 'SUB-REGISTRAR OFFICE', 'STAMP DUTY PAID (₹)', 'REGISTRATION FEES (₹)', 'PROPERTY DESCRIPTION', 'DATA NOTES', 'FILE NAME', 'REMARKS']
ag.append(ah)
for c in ag[1]: c.font = Font(bold=True); c.fill = blue; c.alignment = Alignment(wrap_text=True, vertical='top')
for i, h in enumerate(ah, 1):
    ag.column_dimensions[openpyxl.utils.get_column_letter(i)].width = 14 if len(h) < 14 else min(28, len(h))
    if 'DATE' in h:
        for row in range(2, 2001): ag.cell(row, i).number_format = 'dd-mmm-yyyy'
ag.freeze_panes = 'A2'
bc = t.create_sheet('Building Codes'); bc.append(['BUILDING NAME', 'BUILDING CODE'])
for c in bc[1]: c.font = Font(bold=True); c.fill = blue
bc.column_dimensions['A'].width = 34; bc.column_dimensions['B'].width = 16
ag2 = t.create_sheet('Agreements Guide')
for line in [['Agreements sheet — one row per registered agreement'], [],
             ['Rename the client column for the sheet type:', 'CORPORATE CLIENT (TENANT / LICENSEE)  ·  TENANT ENTITY / INSTITUTION (+ ENTITY CATEGORY column)  ·  TENANT NAME(S) – INDIVIDUAL'],
             ['You may keep several agreement sheets (corporate, entities, individuals) in one or more workbooks.'],
             ['Status is worked out by the app from the dates; an AGREEMENT STATUS formula column is optional.'],
             ['RENT ESCALATION lists the monthly rent for each 12-month period, e.g.  57,000 → 61,560 → 66,485'],
             ['Use — (dash) or leave blank when a value is unknown. BUILDING CODE + WING + FLAT link the agreement to the flat in the Inventory sheet.'],
             ['Building Codes sheet: one row per building; the app uses it to match different spellings of the same building.']]:
    ag2.append(line)
ag2.column_dimensions['A'].width = 60; ag2.column_dimensions['B'].width = 90; ag2['A1'].font = Font(bold=True, size=13)
t._sheets = [t[n] for n in ['Inventory', 'Agreements', 'Building Codes', 'Column Guide', 'Agreements Guide', 'SOP']]
t.active = 0
t.save(f'{out}/templates/Property_Inventory_Template.xlsx')
print('template sheets', t.sheetnames)
