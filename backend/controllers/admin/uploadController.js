
import XLSX from "xlsx";
import db from "../../config/db.js";
import fs from "fs/promises";

// Normalize headers: ignores capitalization, spaces, brackets,
// dots, slashes, hyphens and other punctuation.
const normalizeHeader = (value = "") =>
    String(value ?? "")
        .toLowerCase()
        .replace(/\r?\n/g, " ")
        .replace(/[^a-z0-9]/g, "")
        .trim();

// Convert empty Excel cells to SQL NULL.
const cleanValue = (value) => {
    if (value === null || value === undefined) return null;

    const text = String(value).trim();
    return text === "" ? null : text;
};

// Validate one or more Indian mobile numbers.
// Multiple numbers can be separated by / or comma.
// Original value is preserved in the database.
const validateContactNumbers = (value) => {
    if (value === null || value === undefined || !String(value).trim()) {
        return true;
    }

    const numbers = String(value)
        .split(/[\/,]/)
        .map((number) => number.trim());

    if (numbers.some((number) => !number)) {
        return false;
    }

    return numbers.every((number) => {
        const cleaned = number.replace(/[\s+-]/g, "");
        return /^(?:91)?[6-9]\d{9}$/.test(cleaned);
    });
};

// Find a column by any supplied header alias.
const findColumnIndex = (headers, aliases, occurrence = 0) => {
    const normalizedAliases = aliases.map(normalizeHeader);
    const matchingIndexes = [];

    headers.forEach((header, index) => {
        if (normalizedAliases.includes(normalizeHeader(header))) {
            matchingIndexes.push(index);
        }
    });

    return matchingIndexes[occurrence] ?? -1;
};

// Get a normal cell value.
// If the header does not exist, return NULL.
const getCellValue = (row, headers, aliases, occurrence = 0) => {
    const columnIndex = findColumnIndex(headers, aliases, occurrence);

    if (columnIndex === -1) return null;

    return cleanValue(row[columnIndex]);
};

// Validate and build a YYYY-MM-DD date.
const buildValidDate = (year, month, day) => {
    year = Number(year);
    month = Number(month);
    day = Number(day);

    if (
        !Number.isInteger(year) ||
        !Number.isInteger(month) ||
        !Number.isInteger(day) ||
        year < 1000 ||
        year > 9999 ||
        month < 1 ||
        month > 12 ||
        day < 1
    ) {
        return null;
    }

    const date = new Date(Date.UTC(year, month - 1, day));

    if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() + 1 !== month ||
        date.getUTCDate() !== day
    ) {
        return null;
    }

    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

// Parse Excel date values and different text date formats.
const formatExcelDate = (value) => {
    if (value === null || value === undefined || value === "") {
        return null;
    }

    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return null;

        return buildValidDate(
            value.getFullYear(),
            value.getMonth() + 1,
            value.getDate()
        );
    }

    if (typeof value === "number") {
        const parsed = XLSX.SSF.parse_date_code(value);

        if (!parsed) return null;

        return buildValidDate(parsed.y, parsed.m, parsed.d);
    }

    let text = String(value)
        .trim()
        .replace(/\s*(AM|PM)$/i, "")
        .replace(/\s+/g, "");
// Normalize malformed date separators.
text = text.replace(/[()]/g, "/").replace(/\/+/g, "/");
    // Correct specific typo: 12.10.1026 -> 12.10.2026.
    text = text.replace(
        /^(\d{1,2})[./-](\d{1,2})[./-]1026$/,
        "$1.$2.2026"
    );

    // Compact dates: 25051998, 25/051998, 12.102026.
    const compactMatch = text.match(
        /^(\d{1,2})[./-]?(\d{2})[./-]?(\d{4})$/
    );

    if (compactMatch) {
        const [, day, month, year] = compactMatch;
        return buildValidDate(year, month, day);
    }

    // DD.MM.YYYY / DD-MM-YYYY / DD/MM/YYYY.
    const dmyMatch = text.match(
        /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/
    );

    if (dmyMatch) {
        const [, first, second, year] = dmyMatch;

        // Default to DD/MM/YYYY.
        // If first > 12, it must be the day.
        // If second > 12, interpret as MM/DD/YYYY.
        let day = first;
        let month = second;

        if (Number(first) <= 12 && Number(second) > 12) {
            day = second;
            month = first;
        }

        return buildValidDate(year, month, day);
    }

    // YYYY-MM-DD / YYYY/MM/DD.
    const ymdMatch = text.match(
        /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/
    );

    if (ymdMatch) {
        const [, year, month, day] = ymdMatch;
        return buildValidDate(year, month, day);
    }

    return null;
};

// Get and validate a date from an Excel column.
const getDateCellValue = (row, headers, aliases, excelRowNumber) => {
    const columnIndex = findColumnIndex(headers, aliases);

    if (columnIndex === -1) return null;

    const value = row[columnIndex];

    if (cleanValue(value) === null) return null;

    const formattedDate = formatExcelDate(value);

    if (!formattedDate) {
        throw new Error(
            `Invalid date "${value}" in column "${headers[columnIndex]}" at Excel row ${excelRowNumber}.`
        );
    }

    return formattedDate;
};

const uploadPersonnelExcel = async (req, res, next) => {
    let connection = null;
    let transactionStarted = false;
    let importSucceeded = false;

    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please upload an Excel file.",
            });
        }

        const extension = req.file.originalname
            .split(".")
            .pop()
            .toLowerCase();

        if (!["xlsx", "xls"].includes(extension)) {
            return res.status(400).json({
                success: false,
                message: "Only .xlsx and .xls files are allowed.",
            });
        }

        const workbook = XLSX.readFile(req.file.path, {
            cellDates: true,
        });

        const sheetName = workbook.SheetNames[0];

        if (!sheetName) {
            return res.status(400).json({
                success: false,
                message: "The Excel file has no worksheet.",
            });
        }

        const worksheet = workbook.Sheets[sheetName];

        const rows = XLSX.utils.sheet_to_json(worksheet, {
            header: 1,
            defval: null,
            raw: true,
            blankrows: false,
        });

        if (rows.length < 2) {
            return res.status(400).json({
                success: false,
                message: "The Excel file contains no personnel records.",
            });
        }

        const headers = rows[0].map((header) =>
            String(header ?? "").trim()
        );

        // Required Name column.
        // Supports both original and alternate Excel formats.
        const nameColumn = findColumnIndex(headers, [
            "Name of the RCs/LRCs/ Transgender (CAPITAL)",
            "Name of the RC/LRC",
        ]);

        // Required Batch No. column.
        const batchColumn = findColumnIndex(headers, [
            "Batch No.",
        ]);

        if (nameColumn === -1) {
            return res.status(400).json({
                success: false,
                message: "Name of the RC/LRC column is missing.",
            });
        }

        if (batchColumn === -1) {
            return res.status(400).json({
                success: false,
                message: "Batch No. column is missing.",
            });
        }

        const personnelRows = rows.slice(1);

        let importedRows = 0;
        let skippedRows = 0;

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        // Lock serial counter to avoid duplicate serial numbers.
        const [counterRows] = await connection.execute(
            `SELECT last_value
             FROM personnel_counters
             WHERE counter_name = 'serial_no'
             FOR UPDATE`
        );

        if (!counterRows.length) {
            throw new Error(
                "Serial number counter is missing. Initialize personnel_counters first."
            );
        }

        let nextSerialNo = Number(counterRows[0].last_value) + 1;
        // Track PTS Chest No. within each batch in this Excel upload.
        const uploadedChestNumbers = new Set();

        // Keep the exact database column order.
        const insertColumns = [
            "personnel_image",
            "serial_no",
            "training_centre",
            "batch_no",
            "pts_chest_no",
            "svspa_rc_lrc_no",
            "brass_no",
            "wbp_id",
            "gender",
            "name",
            "father_name",
            "guardian_name",
            "father/guardian_contact_no",
            "date_of_birth",
            "blood_group",
            "marital_status",
            "village_city",
            "post_office",
            "pin_code",
            "full_address",
            "home_district",
            "home_police_station",
            "recruited_unit",
            "salary_drawing_unit",
            "education",
            "religion",
            "caste",
            "exempted_category",
            "joining_date",
            "reporting_date",
            "driving_licence",
            "driving_licence_details",
            "computer_knowledge",
            "extracurricular_activities",
            "disease",
            "documents_submitted",
            "languages_known",
            "hobby",
            "contact_no",
            "remarks",
        ];

        // Backticks are required for column names containing /.
        const insertQuery = `
            INSERT INTO personnel (
                ${insertColumns.map((column) => `\`${column}\``).join(", ")}
            )
            VALUES (
                ${insertColumns.map(() => "?").join(", ")}
            )
        `;

        for (let index = 0; index < personnelRows.length; index++) {
            const row = personnelRows[index];
            const excelRowNumber = index + 2;

            // Skip completely empty rows.
            if (
                !row ||
                row.every((cell) => cleanValue(cell) === null)
            ) {
                skippedRows++;
                continue;
            }

            const name = cleanValue(row[nameColumn]);
            const batchNo = cleanValue(row[batchColumn]);
            const ptsChestNo = getCellValue(row, headers, [
    "UNIT (PTS) CHEST No.",
    "PTS Chest No.",
]);

            // Name and Batch No. are mandatory.
            if (!name || !batchNo) {
                skippedRows++;
                continue;
            }
            // PTS Chest No. must be unique within the same batch.
if (ptsChestNo) {
    const uniqueKey = `${batchNo.trim().toLowerCase()}_${ptsChestNo.trim().toLowerCase()}`;

    // Check duplicate inside the currently uploaded Excel file.
    if (uploadedChestNumbers.has(uniqueKey)) {
        throw new Error(
            `Duplicate PTS Chest No. "${ptsChestNo}" in Batch "${batchNo}" at Excel row ${excelRowNumber}.`
        );
    }

    // Check whether this PTS Chest No. already exists in the database.
    const [existingChest] = await connection.execute(
        `SELECT serial_no
         FROM personnel
         WHERE LOWER(TRIM(batch_no)) = LOWER(TRIM(?))
           AND LOWER(TRIM(pts_chest_no)) = LOWER(TRIM(?))
         LIMIT 1`,
        [batchNo, ptsChestNo]
    );

    if (existingChest.length > 0) {
        throw new Error(
            `PTS Chest No. "${ptsChestNo}" already exists in Batch "${batchNo}" in the database. Excel row ${excelRowNumber}.`
        );
    }

    uploadedChestNumbers.add(uniqueKey);
}

            // DOB supports both formats.
            const dateOfBirth = getDateCellValue(
                row,
                headers,
                [
                    "Date of Birth (DD.MM.YYYY)",
                    "Date of Birth (DD/MM/YYYY)",
                ],
                excelRowNumber
            );

            // Joining date supports both formats.
            const joiningDate = getDateCellValue(
                row,
                headers,
                [
                    "Joining Date in Service (DD.MM.YYYY)",
                    "Joining date in service(DD.MM.YYYY)",
                ],
                excelRowNumber
            );

            // Reporting date supports both formats.
            const reportingDate = getDateCellValue(
                row,
                headers,
                [
                    "Reporting Date at the Training Centre (DD.MM.YYYY)",
                    "Reporting date at the training centre (DD.MM.YYYY)",
                ],
                excelRowNumber
            );

            // Values must follow exactly the same order as insertColumns.
            const values = [
                null, // personnel_image
                nextSerialNo, // serial_no

                // training_centre
                getCellValue(row, headers, [
                    "Name of the Training Centre (CAPITAL)",
                    "Name of Training Center",
                    "Name of Training Center (CAPITAL)",
                    "Name of the Training Centre",
                ]),

                batchNo,

                // pts_chest_no
                ptsChestNo,
                // getCellValue(row, headers, [
                //     "UNIT (PTS) CHEST No.",
                //     "PTS Chest No.",
                // ]),

                // svspa_rc_lrc_no
                getCellValue(row, headers, [
                    "SVSPA Alloted RCs/LRCs Transgender No.",
                    "SVSPA Allotted RC/LRC No",
                ]),

                // brass_no
                getCellValue(row, headers, [
                    "RCs/LRCs Brass No.",
                ]),

                // wbp_id
                getCellValue(row, headers, [
                    "WBP ID",
                ]),

                // gender
                getCellValue(row, headers, [
                    "Gender (Male/Female/Transgender) (CAPITAL)",
                    "Gender",
                ]),

                name,

                // father_name
                getCellValue(row, headers, [
                    "Father's Name (CAPITAL)",
                    "Father's Name",
                ]),

                // guardian_name
                getCellValue(row, headers, [
                    "GUARDIAN NAME",
                    "Guardian Name",
                ]),

                // father/guardian_contact_no
                getCellValue(row, headers, [
                    "FATHER / GUARDIAN CONTACT NO",
                    "Father/Guardian Contact No.",
                ]),

                dateOfBirth,

                // blood_group
                getCellValue(row, headers, [
                    "BLOOD GROUP",
                    "Blood Group",
                ]),

                // marital_status
                getCellValue(row, headers, [
                    "Marital Status- Married/Unmarried (CAPITAL)",
                    "Marital Status (Married /Unmarried/Widow)",
                    "Marital Status",
                ]),

                // village_city
                getCellValue(row, headers, [
                    "Village/ City",
                    "Village City",
                ]),

                // post_office
                getCellValue(row, headers, [
                    "Post Office",
                ]),

                // pin_code
                getCellValue(row, headers, [
                    "Pin Code",
                    "PIN No.",
                ]),

                // full_address
                getCellValue(row, headers, [
                    "Address including PIN No. (CAPITAL)",
                    "Address including Pin No.",
                    "Address including PIN No.",
                ]),

                // home_district
                getCellValue(row, headers, [
                    "Home District (CAPITAL)",
                    "Home District",
                ]),

                // home_police_station
                getCellValue(row, headers, [
                    "Home PS (CAPITAL)",
                    "Home Police Station",
                ]),

                // recruited_unit
                getCellValue(row, headers, [
                    "Name of the Dist./Unit from where Recruited/Appointed (CAPITAL)",
                    "Name of the Dist/Unit from where Recruited/Appointed",
                ]),

                // salary_drawing_unit
                getCellValue(row, headers, [
                    "Name of the Dist./Unit from where salary is being drawn (CAPITAL)",
                    "Name of the Dist/Unit from where Salary is being drawn",
                ]),

                // education
                getCellValue(row, headers, [
                    "Educational Qualification MP, H.S, B.A, M.A, BSC(H), MSC including the Hons Subject (CAPITAL)",
                    "Educational Qualification",
                ]),

                // religion
                getCellValue(row, headers, [
                    "Religion (CAPITAL)",
                    "Religion",
                ]),

                // caste
                getCellValue(row, headers, [
                    "Caste- General/SC/ST/OBS etc. (CAPITAL)",
                    "Caste",
                ]),

                // exempted_category
                getCellValue(row, headers, [
                    "Exempted Category (YES/NO)",
                    "Exampted Category (Yes/No)",
                    "Exempted Category",
                ]),

                joiningDate,

                reportingDate,

                // driving_licence
                getCellValue(row, headers, [
                    "Driving Licence (YES/NO)",
                    "Driving Licence (Yes/No)",
                ]),

                // driving_licence_details
                getCellValue(row, headers, [
                    "Driving Licence If Yes then mention the Type of D/L & D/L No Two wheeler/ Four weeler/Heavy vehicle & No",
                    "Driving Licence If Yes then mention the Type of D/L and D/L Number",
                ]),

                // computer_knowledge
                getCellValue(row, headers, [
                    "Computer knowledge, Basic/CITA/DITA/Diploma etc. If ani memtion",
                    "Computer Knowledge, if Any mention",
                ]),

                // extracurricular_activities
                getCellValue(row, headers, [
                    "Extra Curriculam Activities",
                    "Extra Curriculum Activites",
                ]),

                // disease
                getCellValue(row, headers, [
                    "DISEASE IF ANY",
                    "Disease",
                ]),

                // documents_submitted
                getCellValue(row, headers, [
                    "DOCUMENTS SUBMITTED Y/N",
                    "Documents Submitted",
                ]),

                // languages_known
                getCellValue(row, headers, [
                    "Languages known (Beng/Eng/Hindi/Etc.)",
                    "Languages known",
                ]),

                // hobby
                getCellValue(row, headers, [
                    "Hobby",
                ]),

                // contact_no
                getCellValue(row, headers, [
                    "CANDIDATE CONTACT NO / WHATS APP NO",
                    "Mobile No.",
                    "Contact No.",
                ]),

                // remarks
                getCellValue(row, headers, [
                    "Remarks (Resign. If any with D.O/B.O No.) Or any other Point",
                    "Remarks",
                ]),
            ];

            if (values.length !== insertColumns.length) {
                throw new Error(
                    `Column/value mismatch at Excel row ${excelRowNumber}: expected ${insertColumns.length}, received ${values.length}.`
                );
            }

            // Validate Father / Guardian Contact No. and Candidate Contact No.
            const fatherContactIndex = insertColumns.indexOf(
                "father/guardian_contact_no"
            );

            const candidateContactIndex = insertColumns.indexOf("contact_no");

            const fatherContact = values[fatherContactIndex];
            const candidateContact = values[candidateContactIndex];

            if (!validateContactNumbers(fatherContact)) {
                throw new Error(
                    `Invalid Father / Guardian Contact No. "${fatherContact}" at Excel row ${excelRowNumber}. Use valid 10-digit Indian mobile numbers separated by / or comma.`
                );
            }

            if (!validateContactNumbers(candidateContact)) {
                throw new Error(
                    `Invalid Candidate Contact No. "${candidateContact}" at Excel row ${excelRowNumber}. Use valid 10-digit Indian mobile numbers separated by / or comma.`
                );
            }

            await connection.execute(insertQuery, values);

            nextSerialNo++;
            importedRows++;
        }

        if (importedRows === 0) {
            await connection.rollback();
            transactionStarted = false;

            return res.status(400).json({
                success: false,
                message: "No valid personnel records were found.",
                skippedRows,
            });
        }

        // Update serial counter in the same transaction.
        await connection.execute(
            `UPDATE personnel_counters
             SET last_value = ?
             WHERE counter_name = 'serial_no'`,
            [nextSerialNo - 1]
        );

        await connection.commit();
        transactionStarted = false;
        importSucceeded = true;

        return res.status(200).json({
            success: true,
            message: "Personnel Excel file imported successfully.",
            data: {
                totalRows: personnelRows.length,
                importedRows,
                skippedRows,
                lastSerialNo: nextSerialNo - 1,
            },
        });

    } 
   catch (error) {
    if (connection && transactionStarted) {
        try {
            await connection.rollback();
        } catch (rollbackError) {
            console.error(
                "Excel import rollback failed:",
                rollbackError
            );
        }
    }

    console.error("Personnel Excel import error:", error);

    return res.status(400).json({
        success: false,
        message: error.message || "Personnel Excel import failed.",
    });

} 
    
    finally {
        if (connection) {
            connection.release();
        }

        // Delete uploaded Excel if import fails.
        if (!importSucceeded && req.file?.path) {
            try {
                await fs.unlink(req.file.path);
            } catch (deleteError) {
                if (deleteError.code !== "ENOENT") {
                    console.error(
                        "Could not delete failed Excel upload:",
                        deleteError
                    );
                }
            }
        }
    }
};

export { uploadPersonnelExcel };
