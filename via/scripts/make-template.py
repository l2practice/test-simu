"""Rebuilds public/templates/via-trip-template.xlsx. Column names must match SPECS in src/lib/importer.ts (covered by a test)."""
from datetime import date, time
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

ACT = 'sight,food,flight,train,transfer,hotel,museum,shopping,walk,other'
DOC = 'passport,visa,flight,boarding,train,hotel,restaurant,attraction,insurance,other'
D = date
SHEETS = {
    'Trip': (['Title', 'Start date', 'End date', 'Time zone', 'Currency', 'Budget', 'Cities', 'Travellers'], {'Currency': 'JPY,TWD,KRW,THB,SGD,USD,EUR,VND'},
             [['Sample: Kansai in spring', D(2027, 3, 27), D(2027, 3, 30), 'Asia/Tokyo', 'JPY', 90000, 'Osaka, Kyoto', 'An, Bình']]),
    'Itinerary': (['ID', 'Date', 'Start time', 'End time', 'Title', 'Type', 'City', 'Place', 'Address', 'Latitude', 'Longitude', 'Duration (min)', 'Transport', 'Travel time (min)', 'Booking reference', 'Cost', 'Currency', 'Notes', 'Outdoor'], {'Type': ACT, 'Outdoor': 'yes,no'},
                  [['I1', D(2027, 3, 27), time(15, 0), None, 'Check in at the hotel', 'hotel', 'Osaka', 'Sample Hotel Namba', None, None, None, None, None, None, 'SAMPLE-01', 24000, 'JPY', None, 'no'],
                   ['I2', D(2027, 3, 28), time(9, 30), time(11, 30), 'Osaka Castle', 'sight', 'Osaka', 'Osaka Castle', '1-1 Osakajo, Chuo Ward, Osaka', 34.6873, 135.5262, 120, 'Subway', 20, None, 600, 'JPY', None, 'yes'],
                   ['I3', D(2027, 3, 29), time(10, 0), time(12, 0), 'Nijō Castle', 'sight', 'Kyoto', 'Nijō Castle', None, 35.0142, 135.7481, 120, 'Train', 55, None, 1300, 'JPY', None, 'yes']]),
    'Bookings': (['ID', 'Title', 'Type', 'Reference', 'Date', 'Time', 'Provider', 'Status', 'Notes'], {'Type': DOC, 'Status': 'confirmed,pending,cancelled'},
                 [['B1', 'Sample Hotel Namba', 'hotel', 'SAMPLE-01', D(2027, 3, 27), time(15, 0), 'Sample booking site', 'confirmed', None]]),
    'Preparation': (['ID', 'Task', 'Description', 'Category', 'Deadline', 'Priority', 'Minutes needed', 'Done'], {'Category': 'documents,flights,accommodation,transport,insurance,finance,internet,apps,reservations,personal', 'Priority': 'low,normal,high', 'Done': 'yes,no'},
                    [['P1', 'Check passport validity', 'At least six months after the return date', 'documents', D(2027, 2, 1), 'high', 10, 'no'], ['P2', 'Buy an eSIM', None, 'internet', D(2027, 3, 22), 'normal', 20, 'no']]),
    'Packing': (['ID', 'Item', 'Quantity', 'Category', 'Bag', 'Traveller', 'Notes', 'Packed'], {'Category': 'essentials,clothes,toiletries,electronics,documents,medication,accessories,other', 'Bag': 'carryon,checked,personal', 'Packed': 'yes,no'},
                [['K1', 'Passport', 1, 'documents', 'personal', 'An', None, 'no'], ['K2', 'Light jacket', 1, 'clothes', 'carryon', None, None, 'no']]),
    'Documents': (['ID', 'Name', 'Category', 'Drive link', 'Expires'], {'Category': DOC}, [['D1', 'Hotel confirmation', 'hotel', None, None]]),
    'Expenses': (['ID', 'Title', 'Amount', 'Currency', 'Category', 'Date', 'Location', 'Payment method', 'Estimated'], {'Category': 'flights,hotel,food,transport,shopping,attractions,misc', 'Payment method': 'cash,card,transit,other', 'Estimated': 'yes,no'},
                 [['E1', 'Hotel, three nights', 24000, 'JPY', 'hotel', D(2027, 3, 27), 'Osaka', 'card', 'yes']]),
    'Return': (['ID', 'Task', 'Due', 'Notes', 'Done'], {'Done': 'yes,no'}, [['R1', 'Online check-in', D(2027, 3, 29), None, 'no'], ['R2', 'Check the room for chargers', D(2027, 3, 30), None, 'no']]),
}
REQUIRED = {'Title', 'Start date', 'End date', 'Date', 'Task', 'Item', 'Name', 'Amount'}
OPTIONAL_DATE = {'Bookings', 'Expenses'}

wb = Workbook(); wb.remove(wb.active)
for name, (head, lists, rows) in SHEETS.items():
    ws = wb.create_sheet(name); ws.append(head); ws.freeze_panes = 'A2'
    for c, h in enumerate(head, 1):
        need = h in REQUIRED and not (h == 'Date' and name in OPTIONAL_DATE)
        cell = ws.cell(1, c); cell.font = Font(name='Arial', size=11, bold=True, color='FFFFFF'); cell.fill = PatternFill('solid', fgColor='762C3E' if need else '293D50'); cell.alignment = Alignment(vertical='center', wrap_text=True)
        col = get_column_letter(c)
        ws.column_dimensions[col].width = max(12, min(34, max([len(h)] + [len(str(r[c - 1] or '')) for r in rows]) + 3))
        fmt = 'yyyy-mm-dd' if 'ate' in h and h in ('Date', 'Start date', 'End date') or h in ('Deadline', 'Due', 'Expires') else 'hh:mm' if h in ('Time', 'Start time', 'End time') else None
        if fmt:
            for r in range(2, 202): ws.cell(r, c).number_format = fmt
        if h in lists:
            dv = DataValidation(type='list', formula1=f'"{lists[h]}"', allow_blank=True); ws.add_data_validation(dv); dv.add(f'{col}2:{col}500')
    for i, r in enumerate(rows, 2):
        for c, v in enumerate(r, 1):
            cell = ws.cell(i, c, v); cell.font = Font(name='Arial', size=10, color='6B6258')
    ws.row_dimensions[1].height = 24
g = wb.create_sheet('Read me'); g.column_dimensions['A'].width = 100
for i, line in enumerate(['How to use this file', 'Replace the grey sample rows with your own. Burgundy columns are required.', 'Keep the ID column unchanged: VIA uses it to recognise a row when you import again.', 'Edits you make in VIA are kept when you re-import. New and changed rows in the sheet are added.', '', 'Cách dùng', 'Thay các dòng mẫu màu xám bằng dữ liệu của bạn. Cột màu đỏ rượu là bắt buộc.', 'Giữ nguyên cột ID: VIA dùng cột này để nhận ra dòng cũ khi nhập lại.', 'Chỉnh sửa bạn làm trong VIA được giữ nguyên khi nhập lại. Dòng mới và dòng đã đổi trong trang tính sẽ được thêm vào.'], 1):
    g.cell(i, 1, line).font = Font(name='Arial', size=14 if i in (1, 6) else 11, bold=i in (1, 6))
wb.save('public/templates/via-trip-template.xlsx')
