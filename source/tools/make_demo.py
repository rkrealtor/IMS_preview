# Builds a fictional agreement register matching the sample inventory (demo only; all names invented).
import openpyxl, random, datetime, sys
from openpyxl.styles import Font, PatternFill
random.seed(7)
src, out = sys.argv[1], sys.argv[2]
corp_hdr = ['SR. NO.','CORPORATE CLIENT (TENANT / LICENSEE)','BUILDING NAME','BUILDING CODE','WING NAME','FLAT / UNIT NO.','FLOOR','PROPERTY TYPE','OWNER NAME (LICENSOR)','TENANT NAME (AS REGISTERED)','AUTHORIZED SIGNATORIES / POA','MONTHLY RENT (₹)','SECURITY DEPOSIT (₹)','RENT ESCALATION (₹ / MONTH, PERIOD-WISE)','TENURE (MONTHS)','RENTAL TENURE START DATE','RENTAL TENURE END DATE','AGREEMENT STATUS','AGREEMENT TYPE','DOCUMENT NO.','REGISTRATION DATE','DATE OF EXECUTION','SUB-REGISTRAR OFFICE','STAMP DUTY PAID (₹)','REGISTRATION FEES (₹)','PROPERTY DESCRIPTION','DATA NOTES','REGISTRATION YEAR','AREA']
ent_hdr = corp_hdr[:2] + ['ENTITY CATEGORY'] + corp_hdr[2:]
ent_hdr[1] = 'TENANT ENTITY / INSTITUTION'
ind_hdr = list(corp_hdr); ind_hdr[1] = 'TENANT NAME(S) – INDIVIDUAL'
wb0 = openpyxl.load_workbook(src, data_only=True); ws0 = wb0['Inventory']
inv = [r for r in ws0.iter_rows(min_row=2, values_only=True) if any(r)]
companies = ['Demo Analytics Private Limited','Sample Logistics LLP','Example Pharma Private Limited','Placeholder Systems Limited','Fictional Fintech Private Limited','Testbed Consulting Private Limited','Mockup Media Private Limited','Northstar Demo Engineering Limited']
entities = [('Demo Institute of Technology','Educational Institution'),('Sample Design Partners','Partnership Firm'),('Example Traders','Sole Proprietorship')]
people = ['Aarav Menon','Neha Kulkarni','Rohan Joshi','Kavya Pillai','Siddharth Rao','Ananya Bhatt','Farhan Shaikh','Meera Iyer','Vivek Chawla','Pooja Hegde','Arjun Malhotra','Ritika Sen']
def D(x): return datetime.datetime(x.year, x.month, x.day)
corp, ent, ind = [], [], []
doc = [30000]
def add(kind, who, r, start, months, rent, cat=None, note=None, dup=False, end=None):
    end = end or (start + datetime.timedelta(days=round(months*30.44))) - datetime.timedelta(days=1)
    esc = ' → '.join(f"{round(rent*(1.05**i)):,}" for i in range(max(1, months//12))) if months >= 24 else f"{rent:,}"
    doc[0] += random.randint(7, 900)
    bname, code, wing, flat = r[0], r[1], r[2], str(r[3])
    floor = f"{int(flat)//100}th Floor" if flat.isdigit() else '—'
    row = [None, who, bname, code, wing, flat, floor, 'Flat', r[6], who, 'Tenant: self | Owner: self', rent, rent*3, esc, months, D(start), D(end), None, 'Leave and License', doc[0], D(start), D(start), 'Kurla 4', round(rent*months*0.0025, -1), 1000, f"Flat No: {flat}, Floor No: {floor}, Building's Name: {wing}-Wing,{bname}", note or '—', start.year, 'Demo Town']
    if cat: row.insert(2, cat)
    target = {'c': corp, 'e': ent, 'i': ind}[kind]
    target.append(row)
    if dup: target.append(list(row))
today = datetime.date(2026, 12, 17)
for i, r in enumerate(inv):
    status = str(r[8] or '').strip().lower()
    if r[1] is None or r[3] is None: continue
    roll = random.random()
    if status == 'rental' and isinstance(r[11], datetime.datetime):
        start = r[11].date(); months = max(11, round(((r[12].date() - start).days + 1) / 30.44)) if isinstance(r[12], datetime.datetime) else 11
        e = r[12].date() if isinstance(r[12], datetime.datetime) and random.random() > 0.08 else None
        if roll < 0.3: add('c', random.choice(companies), r, start, months, r[13] or 50000, end=e)
        elif roll < 0.38: n, c = random.choice(entities); add('e', n, r, start, months, r[13] or 50000, cat=c, end=e)
        else: add('i', r[9] or random.choice(people), r, start, months, r[13] or 40000, dup=(i % 37 == 0), end=e)
        # earlier agreement on the same flat
        if random.random() < 0.6:
            ps = start - datetime.timedelta(days=random.choice([335, 365, 730]))
            add('i', random.choice(people), r, ps, 11, round((r[13] or 40000)*0.92, -2))
    elif status == 'vacant' and roll < 0.15:
        # registry says someone is still there -> mismatch the app should flag
        add('c', random.choice(companies), r, today - datetime.timedelta(days=200), 24, r[13] or 45000, note='Demo: flat marked Vacant in the sheet')
    elif status == 'self-occupied' and roll < 0.25:
        add('i', random.choice(people), r, today - datetime.timedelta(days=random.randint(900, 1600)), 11, round((r[13] or 45000)*0.85, -2))
# a superseded case: early re-let
r = next(x for x in inv if str(x[8]).strip() == 'Rental' and x[1] == 'PGA')
add('c', companies[0], r, today - datetime.timedelta(days=500), 36, 61000, note='Demo: replaced early by the next agreement')
add('c', companies[3], r, today - datetime.timedelta(days=60), 36, 66000)
wb = openpyxl.Workbook(); wb.remove(wb.active)
for name, hdr, rows, title in [('Corporate Rentals', corp_hdr, corp, 'CORPORATE RENTAL AGREEMENTS — DEMO DATA (fictional)'), ('Entities & Institutions', ent_hdr, ent, 'ENTITY & INSTITUTION AGREEMENTS — DEMO DATA'), ('Individual Tenants', ind_hdr, ind, 'INDIVIDUAL TENANT AGREEMENTS — DEMO DATA')]:
    ws = wb.create_sheet(name); ws.append([title]); ws.append(['All names, numbers and documents are invented for demonstration.']); ws.append([])
    ws.append(hdr)
    for c in ws[4]: c.font = Font(bold=True); c.fill = PatternFill('solid', fgColor='DDE6F4')
    for k, row in enumerate(rows, 1):
        row[0] = k; ws.append(row)
        rr = ws.max_row
        for col, h in enumerate(hdr, 1):
            if 'DATE' in h: ws.cell(rr, col).number_format = 'dd-mmm-yyyy'
        sc, ec = hdr.index('RENTAL TENURE START DATE')+1, hdr.index('RENTAL TENURE END DATE')+1
        from openpyxl.utils import get_column_letter as L
        ws.cell(rr, hdr.index('AGREEMENT STATUS')+1).value = f'=IF({L(ec)}{rr}="","Not stated",IF({L(ec)}{rr}>=TODAY(),"Active","Expired"))'
    ws.freeze_panes = 'A5'
bc = wb.create_sheet('Building Codes'); bc.append(['BUILDING CODES — DEMO']); bc.append([]); bc.append([]); bc.append(['#', 'BUILDING NAME', 'BUILDING CODE'])
for k, (n, c) in enumerate([('Sunrise Heights','SRH'),('Palm Grove Apartments','PGA'),('Lotus Residency','LTR'),('Green Meadows','GMD'),('Skyline Towers','SKY')], 1): bc.append([k, n, c])
wb.save(out)
print('corp', len(corp), 'ent', len(ent), 'ind', len(ind))
