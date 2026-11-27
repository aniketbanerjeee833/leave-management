
import ExcelJS from "exceljs";

const exportExcel = async ({
    res,
    rows,
    columns,
    worksheetName = "Report",
    filename = "report.xlsx",
    creator = "Personnel Management System",
    headerColor = "FFB91C1C",
}) => {
    const workbook = new ExcelJS.Workbook();

    workbook.creator = creator;
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet(worksheetName);

    worksheet.columns = columns;

    // Header styling
    const headerRow = worksheet.getRow(1);

    headerRow.font = {
        bold: true,
        color: { argb: "FFFFFFFF" },
    };

    headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: headerColor },
    };

    headerRow.alignment = {
        vertical: "middle",
        horizontal: "center",
        wrapText: true,
    };

    headerRow.height = 25;

    // Add all records
    rows.forEach((record) => {
        worksheet.addRow(record);
    });

    // Body styling
    worksheet.eachRow((row, rowNumber) => {
        if (rowNumber > 1) {
            row.alignment = {
                vertical: "top",
                wrapText: true,
            };
        }
    });

    // Freeze header row
    worksheet.views = [
        { state: "frozen", ySplit: 1 },
    ];

    // Enable Excel filters
    if (columns.length > 0) {
        worksheet.autoFilter = {
            from: "A1",
            to: `${worksheet.getColumn(columns.length).letter}1`,
        };
    }

    res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`
    );

    await workbook.xlsx.write(res);
    res.end();
};

export default exportExcel;
