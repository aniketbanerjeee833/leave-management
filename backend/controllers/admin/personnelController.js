import pool from "../../config/db.js";
import sharp from "sharp";
import fs from "fs/promises"
import { randomUUID } from "crypto";
import path from "path";
import exportExcel from "../../utils/exportExcel.js";

// ==================================================
// COMMON HELPERS
// ==================================================

const encodeCursor = (data) => {
    return Buffer.from(JSON.stringify(data)).toString("base64");
};

const decodePersonnelCursor = (cursor) => {
    try {
        const parsed = JSON.parse(
            Buffer.from(cursor, "base64").toString("utf8")
        );

        if (
            !Number.isInteger(Number(parsed.personnel_id)) ||
            Number(parsed.personnel_id) <= 0
        ) {
            return null;
        }

        return {
            personnel_id: Number(parsed.personnel_id),
        };
    } catch {
        return null;
    }
};

const decodeLeaveCursor = (cursor) => {
    try {
        const parsed = JSON.parse(
            Buffer.from(cursor, "base64").toString("utf8")
        );

        if (
            !parsed.from_date ||
            !/^\d{4}-\d{2}-\d{2}$/.test(parsed.from_date) ||
            !Number.isInteger(Number(parsed.leave_id)) ||
            Number(parsed.leave_id) <= 0
        ) {
            return null;
        }

        return {
            from_date: parsed.from_date,
            leave_id: Number(parsed.leave_id),
        };
    } catch {
        return null;
    }
};

const isValidDate = (value) => {
    if (typeof value !== "string") return false;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const [year, month, day] = value.split("-").map(Number);

    const date = new Date(Date.UTC(year, month - 1, day));

    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );
};

const isValidTime = (time) => {
    if (!time) return true;

    return /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(String(time));
};

const formatDate = (date) => {
    if (!date) return null;

    if (typeof date === "string") {
        return date.slice(0, 10);
    }

    // Avoid timezone conversion
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
};
// Reads a query param as a trimmed string (ignores arrays/objects)
const queryString = (value) =>
    typeof value === "string" ? value.trim() : "";

// Builds an EXISTS filter for personnel who have a record inside a date range.
// Both dates are required (same rule as the leave filter); range is inclusive.
// table / dateColumn are hard-coded by the callers, never from the request.
const buildRecordDateFilter = ({
    table,
    dateColumn,
    fromDate,
    toDate,
    label,
}) => {
    if (!fromDate && !toDate) {
        return { condition: null, values: [] };
    }

    if (!fromDate || !toDate) {
        return {
            error: `Both ${label} from date and to date are required.`,
        };
    }

    if (!isValidDate(fromDate) || !isValidDate(toDate)) {
        return {
            error: `Invalid ${label} date range. Use YYYY-MM-DD format.`,
        };
    }

    if (fromDate > toDate) {
        return {
            error: `${label} from date cannot be later than to date.`,
        };
    }

    return {
        condition: `
            EXISTS (
                SELECT 1
                FROM ${table} r
                WHERE r.personnel_id = personnel.personnel_id
                  AND r.${dateColumn} BETWEEN ? AND ?
            )
        `,
        values: [fromDate, toDate],
    };
};
// const validateLeaveData = ({
//     personnel_id,
//     from_date,
//     to_date,
//     from_time,
//     to_time,
//     remarks,
// }) => {
//     if (!personnel_id || !Number.isInteger(Number(personnel_id))) {
//         return "Valid personnel ID is required.";
//     }

//     if (!isValidDate(from_date)) {
//         return "Valid from date is required in YYYY-MM-DD format.";
//     }

//     if (!isValidDate(to_date)) {
//         return "Valid to date is required in YYYY-MM-DD format.";
//     }

//     if (to_date < from_date) {
//         return "To date cannot be earlier than from date.";
//     }

//     if ((from_time && !to_time) || (!from_time && to_time)) {
//         return "Both from time and to time are required.";
//     }

//     if (from_time && to_time) {
//         if (
//             !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(from_time) ||
//             !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(to_time)
//         ) {
//             return "Invalid time format.";
//         }

//         if (from_date === to_date && to_time <= from_time) {
//             return "To time must be later than from time.";
//         }
//     }

//     if (!remarks || !remarks.trim()) {
//         return "Leave remarks are required.";
//     }

//     if (remarks.trim().length > 255) {
//         return "Remarks cannot exceed 255 characters.";
//     }

//     return null;
// };
// ==================================================
// PERSONNEL CONTROLLERS
// ==================================================

// --------------------------------------------------
// GET ALL PERSONNEL - CURSOR PAGINATION
// --------------------------------------------------
const validateLeaveData = ({
    personnel_id,
    from_date,
    to_date,
    from_time_period,
    to_time_period,
    remarks,
}) => {
    if (!personnel_id || !Number.isInteger(Number(personnel_id))) {
        return "Valid personnel ID is required.";
    }

    if (!isValidDate(from_date)) {
        return "Valid from date is required in YYYY-MM-DD format.";
    }

    if (!isValidDate(to_date)) {
        return "Valid to date is required in YYYY-MM-DD format.";
    }

    if (to_date < from_date) {
        return "To date cannot be earlier than from date.";
    }

    if (!["AM", "PM"].includes(from_time_period)) {
        return "From period must be AM or PM.";
    }

    if (!["AM", "PM"].includes(to_time_period)) {
        return "To period must be AM or PM.";
    }

    if (!remarks || !remarks.trim()) {
        return "Leave remarks are required.";
    }

    if (remarks.trim().length > 255) {
        return "Remarks cannot exceed 255 characters.";
    }

    return null;
};


const getPersonnelBatches = async (req, res, next) => {
    try {
        const [rows] = await pool.execute(`
            SELECT
                batch_no,
                COUNT(*) AS total_personnel
            FROM personnel
            WHERE batch_no IS NOT NULL
              AND TRIM(batch_no) <> ''
            GROUP BY batch_no
            ORDER BY batch_no DESC
        `);

        return res.status(200).json({
            success: true,
            data: rows,
        });
    } catch (error) {
        next(error);
    }
};


const getAllPersonnel = async (req, res, next) => {
    try {
        const {
            search = "",
            from_date,
            to_date,
            cursor,
        } = req.query;

        const batchNo = queryString(req.query.batch_no);

        const limit = Math.min(
            Math.max(parseInt(req.query.limit, 10) || 20, 1),
            100
        );

        const conditions = [];
        const values = [];

        // 1. Search by personnel name
        if (typeof search === "string" && search.trim()) {
            conditions.push("personnel.name LIKE ?");
            values.push(`${search.trim()}%`);
        }

        // 2. Batch number filter
        if (batchNo) {
            conditions.push("personnel.batch_no = ?");
            values.push(batchNo);
        }

        // 3. General leave date range filter
        if (from_date || to_date) {
            if (!from_date || !to_date) {
                return res.status(400).json({
                    success: false,
                    message: "Both from_date and to_date are required.",
                });
            }

            if (
                !isValidDate(from_date) ||
                !isValidDate(to_date) ||
                from_date > to_date
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid leave date range.",
                });
            }

            conditions.push(`
                EXISTS (
                    SELECT 1
                    FROM personnel_leaves pl
                    WHERE pl.personnel_id = personnel.personnel_id
                      AND pl.from_date <= ?
                      AND pl.to_date >= ?
                )
            `);

            values.push(to_date, from_date);
        }

        // 4. Punishment date range filter
        const punishmentFilter = buildRecordDateFilter({
            table: "personnel_punishments",
            dateColumn: "punishment_date",
            fromDate: queryString(req.query.punishment_from_date),
            toDate: queryString(req.query.punishment_to_date),
            label: "Punishment",
        });

        if (punishmentFilter.error) {
            return res.status(400).json({
                success: false,
                message: punishmentFilter.error,
            });
        }

        if (punishmentFilter.condition) {
            conditions.push(punishmentFilter.condition);
            values.push(...punishmentFilter.values);
        }

        // 5. Reward date range filter
        const rewardFilter = buildRecordDateFilter({
            table: "personnel_rewards",
            dateColumn: "reward_date",
            fromDate: queryString(req.query.reward_from_date),
            toDate: queryString(req.query.reward_to_date),
            label: "Reward",
        });

        if (rewardFilter.error) {
            return res.status(400).json({
                success: false,
                message: rewardFilter.error,
            });
        }

        if (rewardFilter.condition) {
            conditions.push(rewardFilter.condition);
            values.push(...rewardFilter.values);
        }

        // 6. Medical leave date range filter
        const medicalFromDate = queryString(
            req.query.medical_from_date
        );

        const medicalToDate = queryString(
            req.query.medical_to_date
        );

        if (medicalFromDate || medicalToDate) {
            if (!medicalFromDate || !medicalToDate) {
                return res.status(400).json({
                    success: false,
                    message:
                        "Both medical leave from date and to date are required.",
                });
            }

            if (
                !isValidDate(medicalFromDate) ||
                !isValidDate(medicalToDate) ||
                medicalFromDate > medicalToDate
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid medical leave date range.",
                });
            }

            conditions.push(`
                EXISTS (
                    SELECT 1
                    FROM personnel_medical_leaves ml
                    WHERE ml.personnel_id = personnel.personnel_id
                      AND ml.from_date <= ?
                      AND ml.to_date >= ?
                )
            `);

            values.push(medicalToDate, medicalFromDate);
        }

        // 7. WHERE clause
        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        // 8. Total matching records
        const [countRows] = await pool.execute(
            `
                SELECT COUNT(*) AS total
                FROM personnel
                ${whereClause}
            `,
            values
        );

        const total = Number(countRows[0].total);

        // 9. Cursor pagination
        const paginationConditions = [...conditions];
        const paginationValues = [...values];

        if (cursor) {
            const decodedCursor = decodePersonnelCursor(cursor);

            if (!decodedCursor) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid pagination cursor.",
                });
            }

            paginationConditions.push(
                "personnel.personnel_id > ?"
            );

            paginationValues.push(decodedCursor.personnel_id);
        }

        const paginationWhereClause = paginationConditions.length
            ? `WHERE ${paginationConditions.join(" AND ")}`
            : "";

        // 10. Fetch personnel
        const query = `
            SELECT
                personnel.personnel_id,
                personnel.serial_no,
                personnel.batch_no,
                personnel.pts_chest_no,
                personnel.svspa_rc_lrc_no,
                personnel.wbp_id,
                personnel.name,
                personnel.father_name,
                personnel.date_of_birth,
                personnel.marital_status,
                personnel.village_city,
                personnel.post_office,
                personnel.police_station,
                personnel.pin_code,
                personnel.home_district,
                personnel.home_police_station,
                personnel.recruited_unit,
                personnel.salary_drawing_unit,
                personnel.education,
                personnel.religion,
                personnel.caste,
                personnel.exempted_category,
                personnel.driving_licence,
                personnel.driving_licence_details,
                personnel.computer_knowledge,
                personnel.extracurricular_activities,
                personnel.mobile_no,
                personnel.remarks,
                personnel.legacy_leave_details,
                personnel.created_at,
                personnel.updated_at,

                (
                    SELECT COUNT(*)
                    FROM personnel_punishments pp
                    WHERE pp.personnel_id = personnel.personnel_id
                ) AS punishment_count

            FROM personnel

            ${paginationWhereClause}

            ORDER BY personnel.personnel_id ASC

            LIMIT ?
        `;

        paginationValues.push(limit + 1);

        const [rows] = await pool.execute(
            query,
            paginationValues
        );

        // 11. Pagination response
        const hasMore = rows.length > limit;

        const data = hasMore
            ? rows.slice(0, limit)
            : rows;

        let nextCursor = null;

        if (hasMore && data.length > 0) {
            const lastRecord = data[data.length - 1];

            nextCursor = encodeCursor({
                personnel_id: lastRecord.personnel_id,
            });
        }

        return res.status(200).json({
            success: true,
            data,
            pagination: {
                limit,
                total,
                hasMore,
                nextCursor,
            },
        });

    } catch (error) {
        next(error);
    }
};

// ==================================================
// EXPORT FULL PERSONNEL REPORT TO EXCEL
// ==================================================

// const exportPersonnelLeaveReportExcel = async (req, res, next) => {
//     try {
//         const {
//             search = "",
//             from_date = "",
//             to_date = "",
//         } = req.query;

//         const conditions = [];
//         const values = [];

//         // Search by personnel name only
//         if (typeof search === "string" && search.trim()) {
//             conditions.push("p.name LIKE ?");
//             values.push(`${search.trim()}%`);
//         }

//         // Validate date filters
//         if (from_date && !isValidDate(from_date)) {
//             return res.status(400).json({
//                 success: false,
//                 message: "Invalid from_date. Use YYYY-MM-DD format.",
//             });
//         }

//         if (to_date && !isValidDate(to_date)) {
//             return res.status(400).json({
//                 success: false,
//                 message: "Invalid to_date. Use YYYY-MM-DD format.",
//             });
//         }

//         if (from_date && to_date && from_date > to_date) {
//             return res.status(400).json({
//                 success: false,
//                 message: "from_date cannot be later than to_date.",
//             });
//         }

//         // Filter leaves overlapping the selected date range
//         if (from_date) {
//             conditions.push("pl.to_date >= ?");
//             values.push(from_date);
//         }

//         if (to_date) {
//             conditions.push("pl.from_date <= ?");
//             values.push(to_date);
//         }

//         const whereClause = conditions.length
//             ? `WHERE ${conditions.join(" AND ")}`
//             : "";

//         // Fetch all matching personnel and their leave records
//         // No LIMIT and no cursor pagination
//         const [rows] = await pool.execute(
//             `
//                 SELECT
//                     p.personnel_id,
//                     p.serial_no,
//                     p.pts_chest_no,
//                     p.wbp_id,
//                     p.name,
//                     p.mobile_no,
//                     p.home_district,
//                     p.home_police_station,
//                     p.recruited_unit,

//                     pl.leave_id,

//                     DATE_FORMAT(
//                         pl.from_date,
//                         '%Y-%m-%d'
//                     ) AS leave_from_date,

//                     DATE_FORMAT(
//                         pl.to_date,
//                         '%Y-%m-%d'
//                     ) AS leave_to_date,

//                     pl.from_time_period,
//                     pl.to_time_period,
//                     pl.remarks AS leave_remarks

//                 FROM personnel p

//                 LEFT JOIN personnel_leaves pl
//                     ON pl.personnel_id = p.personnel_id

//                 ${whereClause}

//                 ORDER BY
//                     p.personnel_id ASC,
//                     pl.from_date DESC,
//                     pl.leave_id DESC
//             `,
//             values
//         );

//         if (rows.length === 0) {
//             return res.status(404).json({
//                 success: false,
//                 message: "No records found for the selected filters.",
//             });
//         }

//         // Format records for Excel
//         // NULL values become blank cells
//         const formattedRows = rows.map((record) => ({
//             serial_no: record.serial_no ?? "",
//             // personnel_id: record.personnel_id ?? "",
//             name: record.name ?? "",
//             mobile_no: record.mobile_no ?? "",
//             wbp_id: record.wbp_id ?? "",
//             pts_chest_no: record.pts_chest_no ?? "",
//             home_district: record.home_district ?? "",
//             home_police_station: record.home_police_station ?? "",
//             recruited_unit: record.recruited_unit ?? "",
//             leave_from_date: record.leave_from_date ?? "",
//             leave_to_date: record.leave_to_date ?? "",
//             from_time_period: record.from_time_period ?? "",
//             to_time_period: record.to_time_period ?? "",
//             leave_remarks: record.leave_remarks ?? "",
//         }));

//         // Generate Excel using common helper
//         await exportExcel({
//             res,
//             rows: formattedRows,
//             worksheetName: "Personnel Report",
//             filename: "personnel-report.xlsx",
//             columns: [
//                 { header: "Sl. No.", key: "serial_no", width: 12 },
//                 // { header: "Personnel ID", key: "personnel_id", width: 15 },
//                 { header: "Name", key: "name", width: 25 },
//                 { header: "Mobile No.", key: "mobile_no", width: 18 },
//                 { header: "WBP ID", key: "wbp_id", width: 18 },
//                 { header: "PTS Chest No.", key: "pts_chest_no", width: 18 },
//                 { header: "District", key: "home_district", width: 20 },
//                 {
//                     header: "Home Police Station",
//                     key: "home_police_station",
//                     width: 25,
//                 },
//                 {
//                     header: "Recruited Unit",
//                     key: "recruited_unit",
//                     width: 25,
//                 },
//                 {
//                     header: "Leave From Date",
//                     key: "leave_from_date",
//                     width: 18,
//                 },
//                 {
//                     header: "Leave To Date",
//                     key: "leave_to_date",
//                     width: 18,
//                 },
//                 {
//                     header: "From Time Period",
//                     key: "from_time_period",
//                     width: 18,
//                 },
//                 {
//                     header: "To Time Period",
//                     key: "to_time_period",
//                     width: 18,
//                 },
//                 {
//                     header: "Leave Remarks",
//                     key: "leave_remarks",
//                     width: 40,
//                 },
//             ],
//         });

//     } catch (error) {
//         next(error);
//     }
// };

const exportAllPersonnelReportExcel = async (req, res, next) => {
    try {
        const {
            search = "",
            from_date,
            to_date,
        } = req.query;

        const batchNo = queryString(req.query.batch_no);

        const conditions = [];
        const values = [];

        // 1. Search by personnel name
        if (typeof search === "string" && search.trim()) {
            conditions.push("personnel.name LIKE ?");
            values.push(`${search.trim()}%`);
        }

        // 2. Batch filter
        if (batchNo) {
            conditions.push("personnel.batch_no = ?");
            values.push(batchNo);
        }

        // 3. General leave date range filter
        if (from_date || to_date) {
            if (!from_date || !to_date) {
                return res.status(400).json({
                    success: false,
                    message: "Both from_date and to_date are required.",
                });
            }

            if (
                !isValidDate(from_date) ||
                !isValidDate(to_date) ||
                from_date > to_date
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid leave date range.",
                });
            }

            conditions.push(`
                EXISTS (
                    SELECT 1
                    FROM personnel_leaves pl
                    WHERE pl.personnel_id = personnel.personnel_id
                      AND pl.from_date <= ?
                      AND pl.to_date >= ?
                )
            `);

            values.push(to_date, from_date);
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        // 4. Fetch all matching personnel
        const [rows] = await pool.execute(
            `
                SELECT
                    personnel.personnel_id,
                    personnel.serial_no,
                    personnel.batch_no,
                    personnel.pts_chest_no,
                    personnel.svspa_rc_lrc_no,
                    personnel.wbp_id,
                    personnel.name,
                    personnel.father_name,

                    DATE_FORMAT(
                        personnel.date_of_birth,
                        '%Y-%m-%d'
                    ) AS date_of_birth,

                    personnel.marital_status,
                    personnel.village_city,
                    personnel.post_office,
                    personnel.police_station,
                    personnel.pin_code,
                    personnel.home_district,
                    personnel.home_police_station,
                    personnel.recruited_unit,
                    personnel.salary_drawing_unit,
                    personnel.education,
                    personnel.religion,
                    personnel.caste,
                    personnel.exempted_category,
                    personnel.driving_licence,
                    personnel.driving_licence_details,
                    personnel.computer_knowledge,
                    personnel.extracurricular_activities,
                    personnel.mobile_no,
                    personnel.remarks,
                    personnel.legacy_leave_details,
                    personnel.created_at,
                    personnel.updated_at

                FROM personnel

                ${whereClause}

                ORDER BY personnel.personnel_id ASC
            `,
            values
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "No personnel records found for the selected filters.",
            });
        }

        // 5. Format Excel rows
        const formattedRows = rows.map((record) => ({
            serial_no: record.serial_no ?? "",
            batch_no: record.batch_no ?? "",
            pts_chest_no: record.pts_chest_no ?? "",
            svspa_rc_lrc_no: record.svspa_rc_lrc_no ?? "",
            wbp_id: record.wbp_id ?? "",
            name: record.name ?? "",
            father_name: record.father_name ?? "",
            date_of_birth: record.date_of_birth ?? "",
            marital_status: record.marital_status ?? "",
            village_city: record.village_city ?? "",
            post_office: record.post_office ?? "",
            police_station: record.police_station ?? "",
            pin_code: record.pin_code ?? "",
            home_district: record.home_district ?? "",
            home_police_station: record.home_police_station ?? "",
            recruited_unit: record.recruited_unit ?? "",
            salary_drawing_unit: record.salary_drawing_unit ?? "",
            education: record.education ?? "",
            religion: record.religion ?? "",
            caste: record.caste ?? "",
            exempted_category: record.exempted_category ?? "",
            driving_licence: record.driving_licence ?? "",
            driving_licence_details: record.driving_licence_details ?? "",
            computer_knowledge: record.computer_knowledge ?? "",
            extracurricular_activities:
                record.extracurricular_activities ?? "",
            mobile_no: record.mobile_no ?? "",
            remarks: record.remarks ?? "",
            created_at: record.created_at ?? "",
            updated_at: record.updated_at ?? "",
        }));

        // 6. Generate Excel
        await exportExcel({
            res,
            rows: formattedRows,
            worksheetName: "Personnel Biodata",
            filename: "all-personnel-report.xlsx",
            columns: [
                { header: "Sl. No.", key: "serial_no", width: 12 },
                { header: "Batch No.", key: "batch_no", width: 15 },
                { header: "PTS Chest No.", key: "pts_chest_no", width: 18 },
                { header: "SVSPA RC/LRC No.", key: "svspa_rc_lrc_no", width: 20 },
                { header: "WBP ID", key: "wbp_id", width: 18 },
                { header: "Name", key: "name", width: 25 },
                { header: "Father's Name", key: "father_name", width: 25 },
                { header: "Date of Birth", key: "date_of_birth", width: 15 },
                { header: "Marital Status", key: "marital_status", width: 18 },
                { header: "Village / City", key: "village_city", width: 22 },
                { header: "Post Office", key: "post_office", width: 22 },
                { header: "Police Station", key: "police_station", width: 22 },
                { header: "PIN Code", key: "pin_code", width: 12 },
                { header: "Home District", key: "home_district", width: 22 },
                { header: "Home Police Station", key: "home_police_station", width: 25 },
                { header: "Recruited Unit", key: "recruited_unit", width: 25 },
                { header: "Salary Drawing Unit", key: "salary_drawing_unit", width: 25 },
                { header: "Education", key: "education", width: 25 },
                { header: "Religion", key: "religion", width: 18 },
                { header: "Caste", key: "caste", width: 18 },
                { header: "Exempted Category", key: "exempted_category", width: 22 },
                { header: "Driving Licence", key: "driving_licence", width: 18 },
                { header: "Driving Licence Details", key: "driving_licence_details", width: 30 },
                { header: "Computer Knowledge", key: "computer_knowledge", width: 35 },
                { header: "Extracurricular Activities", key: "extracurricular_activities", width: 35 },
                { header: "Mobile No.", key: "mobile_no", width: 18 },
                { header: "Remarks", key: "remarks", width: 35 },
                { header: "Created At", key: "created_at", width: 22 },
                { header: "Updated At", key: "updated_at", width: 22 },
            ],
        });

    } catch (error) {
        next(error);
    }
};


// --------------------------------------------------
// GET SINGLE PERSONNEL
// --------------------------------------------------

const getPersonnelById = async (req, res, next) => {
    try {
        const { personnel_id } = req.params;

        if (
            !Number.isInteger(Number(personnel_id)) ||
            Number(personnel_id) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid personnel ID.",
            });
        }

        const [rows] = await pool.execute(
            `
                SELECT *
                FROM personnel
                WHERE personnel_id = ?
                LIMIT 1
            `,
            [personnel_id]
        );

        if (!rows.length) {
            return res.status(404).json({
                success: false,
                message: "Personnel record not found.",
            });
        }

        return res.status(200).json({
            success: true,
            data: rows[0],
        });

    } catch (error) {
        next(error);
    }
};

// --------------------------------------------------
// UPDATE PERSONNEL
// --------------------------------------------------



// UPDATE PERSONNEL
const updatePersonnel = async (req, res, next) => {
    let newImageFullPath = null;

    try {
        const { personnel_id } = req.params;

        // -----------------------------------------
        // 1. Validate personnel ID
        // -----------------------------------------

        if (
            !Number.isInteger(Number(personnel_id)) ||
            Number(personnel_id) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid personnel ID.",
            });
        }

        // -----------------------------------------
        // 2. Get request body
        // -----------------------------------------

        const {
            serial_no,
             batch_no, 
            pts_chest_no,
            svspa_rc_lrc_no,
            wbp_id,
            name,
            father_name,
            date_of_birth,
            marital_status,
            village_city,
            post_office,
            police_station,
            pin_code,
            home_district,
            home_police_station,
            recruited_unit,
            salary_drawing_unit,
            education,
            religion,
            caste,
            exempted_category,
            driving_licence,
            computer_knowledge,
            extracurricular_activities,
            mobile_no,
            remarks,
            legacy_leave_details,
            remove_personnel_image,
        } = req.body;

        // -----------------------------------------
        // 3. Validate name
        // -----------------------------------------

        if (!name || !String(name).trim()) {
            return res.status(400).json({
                success: false,
                message: "Personnel name is required.",
            });
        }

        // -----------------------------------------
        // 4. Validate DOB
        // -----------------------------------------

        let formattedDob = null;

        if (date_of_birth) {
            const dob = String(date_of_birth).slice(0, 10);

            if (!isValidDate(dob)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid date of birth.",
                });
            }

            formattedDob = dob;
        }

        // -----------------------------------------
        // 5. Validate serial number
        // -----------------------------------------

        const formattedSerialNo =
            serial_no === "" ||
            serial_no === null ||
            serial_no === undefined
                ? null
                : Number(serial_no);

        if (
            formattedSerialNo !== null &&
            !Number.isInteger(formattedSerialNo)
        ) {
            return res.status(400).json({
                success: false,
                message: "Serial number must be a valid integer.",
            });
        }

        // -----------------------------------------
        // 6. Determine image action
        // -----------------------------------------

        const shouldRemoveImage =
            remove_personnel_image === "true" ||
            remove_personnel_image === true;

        // -----------------------------------------
        // 7. Check personnel exists
        // -----------------------------------------

        const [existing] = await pool.execute(
            `
                SELECT personnel_id, personnel_image
                FROM personnel
                WHERE personnel_id = ?
                LIMIT 1
            `,
            [personnel_id]
        );

        if (!existing.length) {
            return res.status(404).json({
                success: false,
                message: "Personnel record not found.",
            });
        }

        const oldImagePath = existing[0].personnel_image;

        // -----------------------------------------
        // 8. Process uploaded image using Sharp
        // -----------------------------------------

        let newImagePath = null;

        const uploadDir = path.join(
            process.cwd(),
            "uploads",
            "admin",
            "trainee-images"
        );

        if (req.file) {
            await fs.mkdir(uploadDir, {
                recursive: true,
            });

            // Verify actual image content
            const metadata = await sharp(req.file.buffer).metadata();

            const allowedFormats = ["jpeg", "png", "webp"];

            if (!allowedFormats.includes(metadata.format)) {
                return res.status(400).json({
                    success: false,
                    message: "Only JPG, PNG and WEBP images are allowed.",
                });
            }

            const filename =
                `personnel-${personnel_id}-${randomUUID()}.webp`;

            newImageFullPath = path.join(
                uploadDir,
                filename
            );

            // Compress and convert to WebP
            await sharp(req.file.buffer)
                .rotate()
                .resize({
                    width: 1200,
                    height: 1200,
                    fit: "inside",
                    withoutEnlargement: true,
                })
                .webp({
                    quality: 80,
                })
                .toFile(newImageFullPath);

            newImagePath =
                `/uploads/admin/trainee-images/${filename}`;
        }

        // -----------------------------------------
        // 9. Update personnel in database
        // -----------------------------------------

        const updateQuery = `
            UPDATE personnel
            SET
                serial_no = ?,
                 batch_no = ?, 
                pts_chest_no = ?,
                svspa_rc_lrc_no = ?,
                wbp_id = ?,
                name = ?,
                father_name = ?,
                date_of_birth = ?,
                marital_status = ?,
                village_city = ?,
                post_office = ?,
                police_station = ?,
                pin_code = ?,
                home_district = ?,
                home_police_station = ?,
                recruited_unit = ?,
                salary_drawing_unit = ?,
                education = ?,
                religion = ?,
                caste = ?,
                exempted_category = ?,
                driving_licence = ?,
                computer_knowledge = ?,
                extracurricular_activities = ?,
                mobile_no = ?,
                remarks = ?,
                legacy_leave_details = ?,

                personnel_image = CASE
                    WHEN ? = 1 THEN NULL
                    WHEN ? IS NOT NULL THEN ?
                    ELSE personnel_image
                END

            WHERE personnel_id = ?
        `;

        const [result] = await pool.execute(updateQuery, [
            formattedSerialNo,
              batch_no || null,
            pts_chest_no || null,
            svspa_rc_lrc_no || null,
            wbp_id || null,
            String(name).trim(),
            father_name || null,
            formattedDob,
            marital_status || null,
            village_city || null,
            post_office || null,
            police_station || null,
            pin_code || null,
            home_district || null,
            home_police_station || null,
            recruited_unit || null,
            salary_drawing_unit || null,
            education || null,
            religion || null,
            caste || null,
            exempted_category || null,
            driving_licence || null,
            computer_knowledge || null,
            extracurricular_activities || null,
            mobile_no || null,
            remarks || null,
            legacy_leave_details || null,

            shouldRemoveImage ? 1 : 0,
            newImagePath,
            newImagePath,

            personnel_id,
        ]);

        // -----------------------------------------
        // 10. Delete previous image after DB success
        // -----------------------------------------

        if (
            (newImagePath || shouldRemoveImage) &&
            oldImagePath
        ) {
            const oldFilename = path.basename(oldImagePath);

            // Only delete files from the personnel image directory.
            const oldImageFullPath = path.join(
                uploadDir,
                oldFilename
            );

            try {
                await fs.unlink(oldImageFullPath);
            } catch (error) {
                if (error.code !== "ENOENT") {
                    console.error(
                        "Failed to delete old personnel image:",
                        error
                    );
                }
            }
        }

        // -----------------------------------------
        // 11. Success response
        // -----------------------------------------

        return res.status(200).json({
            success: true,
            message: "Personnel details updated successfully.",
            data: {
                personnel_id: Number(personnel_id),
                affectedRows: result.affectedRows,
                personnel_image: shouldRemoveImage
                    ? null
                    : newImagePath || oldImagePath || null,
            },
        });

    } catch (error) {

        // -----------------------------------------
        // 12. Cleanup newly created image on failure
        // -----------------------------------------

        if (newImageFullPath) {
            try {
                await fs.unlink(newImageFullPath);
            } catch (cleanupError) {
                if (cleanupError.code !== "ENOENT") {
                    console.error(
                        "Failed to clean up new personnel image:",
                        cleanupError
                    );
                }
            }
        }

        next(error);
    }
};

// ==================================================
// LEAVE CONTROLLERS
// ==================================================

// --------------------------------------------------
// GET ALL LEAVES - CURSOR PAGINATION
// --------------------------------------------------

const getAllLeaves = async (req, res, next) => {
    try {
        const {
            search = "",
            district = "",
            recruited_unit = "",
            personnel_id = "",
            from_date = "",
            to_date = "",
            remarks = "",
            cursor,
        } = req.query;

        const limit = Math.min(
            Math.max(parseInt(req.query.limit, 10) || 20, 1),
            100
        );

        const conditions = [];
        const values = [];

        // Search personnel
        if (search.trim()) {
            conditions.push(`
                (
                    p.name LIKE ?
                    OR p.wbp_id LIKE ?
                    OR p.pts_chest_no LIKE ?
                )
            `);

            const searchValue = `%${search.trim()}%`;

            values.push(
                searchValue,
                searchValue,
                searchValue
            );
        }

        // District filter
        if (district.trim()) {
            conditions.push("p.home_district = ?");
            values.push(district.trim());
        }

        // Recruited unit filter
        if (recruited_unit.trim()) {
            conditions.push("p.recruited_unit = ?");
            values.push(recruited_unit.trim());
        }

        // Personnel ID filter
        if (
            personnel_id !== undefined &&
            personnel_id !== null &&
            String(personnel_id).trim() !== ""
        ) {
            const parsedPersonnelId = String(personnel_id).trim();

            if (!/^[1-9]\d*$/.test(parsedPersonnelId)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid personnel ID.",
                });
            }

            conditions.push("pl.personnel_id = ?");
            values.push(Number(parsedPersonnelId));
        }

        // From date filter
        if (from_date) {
            if (!isValidDate(from_date)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid from_date. Use YYYY-MM-DD format.",
                });
            }

            conditions.push("pl.to_date >= ?");
            values.push(from_date);
        }

        // To date filter
        if (to_date) {
            if (!isValidDate(to_date)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid to_date. Use YYYY-MM-DD format.",
                });
            }

            conditions.push("pl.from_date <= ?");
            values.push(to_date);
        }

        // Remarks filter
        if (remarks.trim()) {
            conditions.push("pl.remarks LIKE ?");
            values.push(`%${remarks.trim()}%`);
        }

        // Cursor pagination
        if (cursor) {
            const decodedCursor = decodeLeaveCursor(cursor);

            if (!decodedCursor) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid pagination cursor.",
                });
            }

            conditions.push(`
                (
                    pl.from_date < ?
                    OR (
                        pl.from_date = ?
                        AND pl.leave_id < ?
                    )
                )
            `);

            values.push(
                decodedCursor.from_date,
                decodedCursor.from_date,
                decodedCursor.leave_id
            );
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        const query = `
            SELECT
                pl.leave_id,
                pl.personnel_id,
                DATE_FORMAT(pl.from_date, '%Y-%m-%d') AS from_date,
                DATE_FORMAT(pl.to_date, '%Y-%m-%d') AS to_date,
                pl.from_time_period,
                pl.to_time_period,
                pl.remarks,
                pl.created_at,
                pl.updated_at,

                p.serial_no,
                p.pts_chest_no,
                p.wbp_id,
                p.name,
                p.home_district,
                p.recruited_unit

            FROM personnel_leaves pl

            INNER JOIN personnel p
                ON p.personnel_id = pl.personnel_id

            ${whereClause}

            ORDER BY
                pl.from_date DESC,
                pl.leave_id DESC

            LIMIT ?
        `;

        values.push(limit + 1);

        const [rows] = await pool.execute(query, values);

        const hasMore = rows.length > limit;

        const data = hasMore
            ? rows.slice(0, limit)
            : rows;

        let nextCursor = null;

        if (hasMore && data.length > 0) {
            const lastRecord = data[data.length - 1];

            nextCursor = encodeCursor({
                from_date: formatDate(lastRecord.from_date),
                leave_id: lastRecord.leave_id,
            });
        }

        return res.status(200).json({
            success: true,
            data,
            pagination: {
                limit,
                hasMore,
                nextCursor,
            },
        });

    } catch (error) {
        next(error);
    }
};

// --------------------------------------------------
// GET SINGLE LEAVE
// --------------------------------------------------

const getLeaveById = async (req, res, next) => {
    try {
        const { leave_id } = req.params;

        if (
            !Number.isInteger(Number(leave_id)) ||
            Number(leave_id) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid leave ID.",
            });
        }

        const [rows] = await pool.execute(
            `
                SELECT
                    pl.leave_id,
                    pl.personnel_id,
                    DATE_FORMAT(pl.from_date, '%Y-%m-%d') AS from_date,
                    DATE_FORMAT(pl.to_date, '%Y-%m-%d') AS to_date,
                    pl.from_time_period,
                    pl.to_time_period,
                    pl.remarks,
                    pl.created_at,
                    pl.updated_at,

                    p.serial_no,
                    p.pts_chest_no,
                    p.wbp_id,
                    p.name,
                    p.home_district,
                    p.recruited_unit

                FROM personnel_leaves pl

                INNER JOIN personnel p
                    ON p.personnel_id = pl.personnel_id

                WHERE pl.leave_id = ?

                LIMIT 1
            `,
            [leave_id]
        );

        if (!rows.length) {
            return res.status(404).json({
                success: false,
                message: "Leave record not found.",
            });
        }

        return res.status(200).json({
            success: true,
            data: rows[0],
        });

    } catch (error) {
        next(error);
    }
};

// --------------------------------------------------
// ADD LEAVE
// --------------------------------------------------


const addLeave = async (req, res, next) => {
    try {
        const {
            personnel_id,
            from_date,
            to_date,
            from_time_period,
            to_time_period,
            remarks,
        } = req.body;

        const validationError = validateLeaveData({
            personnel_id,
            from_date,
            to_date,
            from_time_period,
            to_time_period,
            remarks,
        });

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError,
            });
        }

        // Check personnel exists
        const [personnel] = await pool.execute(
            `
                SELECT personnel_id
                FROM personnel
                WHERE personnel_id = ?
                LIMIT 1
            `,
            [personnel_id]
        );

        if (!personnel.length) {
            return res.status(404).json({
                success: false,
                message: "Personnel record not found.",
            });
        }

        // Insert leave
        const [result] = await pool.execute(
            `
                INSERT INTO personnel_leaves (
                    personnel_id,
                    from_date,
                    to_date,
                    from_time_period,
                    to_time_period,
                    remarks
                )
                VALUES (?, ?, ?, ?, ?, ?)
            `,
            [
                Number(personnel_id),
                from_date,
                to_date,
                from_time_period,
                to_time_period,
                String(remarks).trim(),
            ]
        );

        return res.status(201).json({
            success: true,
            message: "Leave added successfully.",
            data: {
                leave_id: result.insertId,
                personnel_id: Number(personnel_id),
            },
        });

    } catch (error) {
        next(error);
    }
};
// --------------------------------------------------
// UPDATE LEAVE
// --------------------------------------------------


const updateLeave = async (req, res, next) => {
    try {
        const { leave_id } = req.params;

        if (
            !Number.isInteger(Number(leave_id)) ||
            Number(leave_id) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid leave ID.",
            });
        }

        const {
            personnel_id,
            from_date,
            to_date,
            from_time_period,
            to_time_period,
            remarks,
        } = req.body;

        const validationError = validateLeaveData({
            personnel_id,
            from_date,
            to_date,
            from_time_period,
            to_time_period,
            remarks,
        });

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError,
            });
        }

        // Check leave exists
        const [existingLeave] = await pool.execute(
            `
                SELECT leave_id
                FROM personnel_leaves
                WHERE leave_id = ?
                LIMIT 1
            `,
            [leave_id]
        );

        if (!existingLeave.length) {
            return res.status(404).json({
                success: false,
                message: "Leave record not found.",
            });
        }

        // Check personnel exists
        const [personnel] = await pool.execute(
            `
                SELECT personnel_id
                FROM personnel
                WHERE personnel_id = ?
                LIMIT 1
            `,
            [personnel_id]
        );

        if (!personnel.length) {
            return res.status(404).json({
                success: false,
                message: "Personnel record not found.",
            });
        }

        // Update leave
        const [result] = await pool.execute(
            `
                UPDATE personnel_leaves
                SET
                    personnel_id = ?,
                    from_date = ?,
                    to_date = ?,
                    from_time_period = ?,
                    to_time_period = ?,
                    remarks = ?
                WHERE leave_id = ?
            `,
            [
                Number(personnel_id),
                from_date,
                to_date,
                from_time_period,
                to_time_period,
                String(remarks).trim(),
                leave_id,
            ]
        );

        return res.status(200).json({
            success: true,
            message: "Leave updated successfully.",
            data: {
                leave_id: Number(leave_id),
                affectedRows: result.affectedRows,
            },
        });

    } catch (error) {
        next(error);
    }
};
// --------------------------------------------------
// DELETE LEAVE
// --------------------------------------------------

const deleteLeave = async (req, res, next) => {
    try {
        const { leave_id } = req.params;

        if (
            !Number.isInteger(Number(leave_id)) ||
            Number(leave_id) <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid leave ID.",
            });
        }

        const [result] = await pool.execute(
            `
                DELETE FROM personnel_leaves
                WHERE leave_id = ?
            `,
            [leave_id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Leave record not found.",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Leave deleted successfully.",
            data: {
                leave_id: Number(leave_id),
            },
        });

    } catch (error) {
        next(error);
    }
};

// ==================================================
// EXPORT ALL CONTROLLERS
// ==================================================

export {
    // Personnel
    getAllPersonnel,
    getPersonnelBatches,
    //exportPersonnelLeaveReportExcel,
      exportAllPersonnelReportExcel,
    getPersonnelById,
    updatePersonnel,

    // Leaves
    getAllLeaves,
    getLeaveById,
    addLeave,
    updateLeave,
    deleteLeave,
};