import pool from "../../config/db.js";
import exportExcel from "../../utils/exportExcel.js";

// ==================================================
// COMMON HELPERS
// ==================================================

const encodeCursor = (data) => {
    return Buffer.from(JSON.stringify(data)).toString("base64");
};

const decodeCursor = (cursor) => {
    try {
        const parsed = JSON.parse(
            Buffer.from(cursor, "base64").toString("utf8")
        );

        if (
            !parsed.from_date ||
            !/^\d{4}-\d{2}-\d{2}$/.test(parsed.from_date) ||
            !/^[1-9]\d*$/.test(String(parsed.medical_leave_id))
        ) {
            return null;
        }

        return {
            from_date: parsed.from_date,
            medical_leave_id: String(parsed.medical_leave_id),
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

const validateMedicalLeaveData = ({
    personnel_id,
    from_date,
    to_date,
    purpose,
}) => {
    if (
        !personnel_id ||
        !/^[1-9]\d*$/.test(String(personnel_id))
    ) {
        return "Valid personnel ID is required.";
    }

    if (!isValidDate(from_date)) {
        return "Valid from_date is required in YYYY-MM-DD format.";
    }

    if (!isValidDate(to_date)) {
        return "Valid to_date is required in YYYY-MM-DD format.";
    }

    if (from_date > to_date) {
        return "from_date cannot be later than to_date.";
    }

    if (
        typeof purpose !== "string" ||
        !purpose.trim()
    ) {
        return "Medical leave purpose is required.";
    }

    if (purpose.trim().length > 5000) {
        return "Medical leave purpose cannot exceed 5000 characters.";
    }

    return null;
};

// ==================================================
// GET ALL MEDICAL LEAVES - CURSOR PAGINATION
// ==================================================

const getAllMedicalLeaves = async (req, res, next) => {
    try {
        const {
            search = "",
            district = "",
            recruited_unit = "",
            personnel_id = "",
            from_date = "",
            to_date = "",
            cursor,
        } = req.query;

        const limit = Math.min(
            Math.max(parseInt(req.query.limit, 10) || 20, 1),
            100
        );

        const conditions = [];
        const values = [];

        // Search personnel details and medical leave purpose
        if (search.trim()) {
            conditions.push(`
                (
                    p.name LIKE ?
                    OR p.wbp_id LIKE ?
                    OR p.pts_chest_no LIKE ?
                    OR ml.purpose LIKE ?
                )
            `);

            const searchValue = `%${search.trim()}%`;

            values.push(
                searchValue,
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
        if (personnel_id !== "") {
            if (!/^[1-9]\d*$/.test(String(personnel_id))) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid personnel ID.",
                });
            }

            conditions.push("ml.personnel_id = ?");
            values.push(String(personnel_id));
        }

        // Medical leave date-range filter.
        // Records overlapping the requested range are included.
        if (from_date) {
            if (!isValidDate(from_date)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid from_date. Use YYYY-MM-DD format.",
                });
            }

            conditions.push("ml.to_date >= ?");
            values.push(from_date);
        }

        if (to_date) {
            if (!isValidDate(to_date)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid to_date. Use YYYY-MM-DD format.",
                });
            }

            conditions.push("ml.from_date <= ?");
            values.push(to_date);
        }

        if (from_date && to_date && from_date > to_date) {
            return res.status(400).json({
                success: false,
                message: "from_date cannot be later than to_date.",
            });
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        // Total matching records (before cursor pagination)
        const [countRows] = await pool.execute(
            `
                SELECT COUNT(*) AS total
                FROM personnel_medical_leaves ml

                INNER JOIN personnel p
                    ON p.personnel_id = ml.personnel_id

                ${whereClause}
            `,
            values
        );

        const total = Number(countRows[0].total);

        // Cursor pagination
        const paginationConditions = [...conditions];
        const paginationValues = [...values];

        if (cursor) {
            const decodedCursor = decodeCursor(cursor);

            if (!decodedCursor) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid pagination cursor.",
                });
            }

            paginationConditions.push(`
                (
                    ml.from_date < ?
                    OR (
                        ml.from_date = ?
                        AND ml.medical_leave_id < ?
                    )
                )
            `);

            paginationValues.push(
                decodedCursor.from_date,
                decodedCursor.from_date,
                decodedCursor.medical_leave_id
            );
        }

        const paginationWhereClause = paginationConditions.length
            ? `WHERE ${paginationConditions.join(" AND ")}`
            : "";

        const query = `
            SELECT
                ml.medical_leave_id,
                ml.personnel_id,

                DATE_FORMAT(
                    ml.from_date,
                    '%Y-%m-%d'
                ) AS from_date,

                DATE_FORMAT(
                    ml.to_date,
                    '%Y-%m-%d'
                ) AS to_date,

                ml.purpose,
                ml.created_at,
                ml.updated_at,

                p.serial_no,
                p.pts_chest_no,
                p.wbp_id,
                p.name,
                p.home_district,
                p.recruited_unit

            FROM personnel_medical_leaves ml

            INNER JOIN personnel p
                ON p.personnel_id = ml.personnel_id

            ${paginationWhereClause}

            ORDER BY
                ml.from_date DESC,
                ml.medical_leave_id DESC

            LIMIT ?
        `;

        paginationValues.push(limit + 1);

        const [rows] = await pool.execute(
            query,
            paginationValues
        );

        const hasMore = rows.length > limit;

        const data = hasMore
            ? rows.slice(0, limit)
            : rows;

        let nextCursor = null;

        if (hasMore && data.length > 0) {
            const lastRecord = data[data.length - 1];

            nextCursor = encodeCursor({
                from_date: lastRecord.from_date,
                medical_leave_id: String(
                    lastRecord.medical_leave_id
                ),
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
// GET SINGLE MEDICAL LEAVE
// ==================================================

const getMedicalLeaveById = async (req, res, next) => {
    try {
        const { medical_leave_id } = req.params;

        if (!/^[1-9]\d*$/.test(String(medical_leave_id))) {
            return res.status(400).json({
                success: false,
                message: "Invalid medical leave ID.",
            });
        }

        const [rows] = await pool.execute(
            `
                SELECT
                    ml.medical_leave_id,
                    ml.personnel_id,

                    DATE_FORMAT(
                        ml.from_date,
                        '%Y-%m-%d'
                    ) AS from_date,

                    DATE_FORMAT(
                        ml.to_date,
                        '%Y-%m-%d'
                    ) AS to_date,

                    ml.purpose,
                    ml.created_at,
                    ml.updated_at,

                    p.serial_no,
                     p.personnel_image,
                    p.pts_chest_no,
                    p.wbp_id,
                    p.name,
                    p.home_district,
                    p.recruited_unit

                FROM personnel_medical_leaves ml

                INNER JOIN personnel p
                    ON p.personnel_id = ml.personnel_id

                WHERE ml.medical_leave_id = ?

                LIMIT 1
            `,
            [String(medical_leave_id)]
        );

        if (!rows.length) {
            return res.status(404).json({
                success: false,
                message: "Medical leave record not found.",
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

// ==================================================
// ADD MEDICAL LEAVE
// ==================================================

const addMedicalLeave = async (req, res, next) => {
    try {
        const {
            personnel_id,
            from_date,
            to_date,
            purpose,
        } = req.body;

        const validationError = validateMedicalLeaveData({
            personnel_id,
            from_date,
            to_date,
            purpose,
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
            [String(personnel_id)]
        );

        if (!personnel.length) {
            return res.status(404).json({
                success: false,
                message: "Personnel record not found.",
            });
        }

        // Insert medical leave
        const [result] = await pool.execute(
            `
                INSERT INTO personnel_medical_leaves (
                    personnel_id,
                    from_date,
                    to_date,
                    purpose
                )
                VALUES (?, ?, ?, ?)
            `,
            [
                String(personnel_id),
                from_date,
                to_date,
                purpose.trim(),
            ]
        );

        return res.status(201).json({
            success: true,
            message: "Medical leave added successfully.",
            data: {
                medical_leave_id: String(result.insertId),
                personnel_id: String(personnel_id),
            },
        });

    } catch (error) {
        next(error);
    }
};
// ==================================================
// ADD BULK MEDICAL LEAVES
// ==================================================

const addBulkMedicalLeaves = async (req, res, next) => {
    let connection;

    try {
        const {
            personnel_ids,
            all_personnel,
            from_date,
            to_date,
            purpose,
        } = req.body;

        // ---------------------------------------------
        // VALIDATE MEDICAL LEAVE FIELDS
        // ---------------------------------------------

        if (!isValidDate(from_date)) {
            return res.status(400).json({
                success: false,
                message: "Valid from_date is required in YYYY-MM-DD format.",
            });
        }

        if (!isValidDate(to_date)) {
            return res.status(400).json({
                success: false,
                message: "Valid to_date is required in YYYY-MM-DD format.",
            });
        }

        if (from_date > to_date) {
            return res.status(400).json({
                success: false,
                message: "from_date cannot be later than to_date.",
            });
        }

        if (typeof purpose !== "string" || !purpose.trim()) {
            return res.status(400).json({
                success: false,
                message: "Medical leave purpose is required.",
            });
        }

        if (purpose.trim().length > 5000) {
            return res.status(400).json({
                success: false,
                message: "Medical leave purpose cannot exceed 5000 characters.",
            });
        }

        connection = await pool.getConnection();

        await connection.beginTransaction();

        let inserted = 0;

        // ---------------------------------------------
        // OPTION 1: APPLY TO ALL PERSONNEL
        // ---------------------------------------------

        if (all_personnel === true) {
            const [result] = await connection.query(
                `
                    INSERT INTO personnel_medical_leaves (
                        personnel_id,
                        from_date,
                        to_date,
                        purpose
                    )
                    SELECT
                        personnel_id,
                        ?,
                        ?,
                        ?
                    FROM personnel
                `,
                [
                    from_date,
                    to_date,
                    purpose.trim(),
                ]
            );

            inserted = result.affectedRows;

            if (inserted === 0) {
                await connection.rollback();

                return res.status(404).json({
                    success: false,
                    message: "No personnel records found.",
                });
            }
        }

        // ---------------------------------------------
        // OPTION 2: APPLY TO SELECTED PERSONNEL
        // ---------------------------------------------

        else {
            if (
                !Array.isArray(personnel_ids) ||
                personnel_ids.length === 0
            ) {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: "Select at least one personnel.",
                });
            }

            // Remove duplicate IDs.
            const ids = [
                ...new Set(personnel_ids.map(String)),
            ];

            // Validate IDs.
            if (ids.some((id) => !/^[1-9]\d*$/.test(id))) {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: "Invalid personnel ID in selection.",
                });
            }

            const numericIds = ids.map(Number);

            // Confirm all selected personnel exist.
            const [existing] = await connection.query(
                `
                    SELECT personnel_id
                    FROM personnel
                    WHERE personnel_id IN (?)
                `,
                [numericIds]
            );

            if (existing.length !== numericIds.length) {
                await connection.rollback();

                return res.status(404).json({
                    success: false,
                    message: "Some selected personnel records were not found.",
                });
            }

            // Prepare bulk insert rows.
            const rows = numericIds.map((id) => [
                id,
                from_date,
                to_date,
                purpose.trim(),
            ]);

            const [result] = await connection.query(
                `
                    INSERT INTO personnel_medical_leaves (
                        personnel_id,
                        from_date,
                        to_date,
                        purpose
                    )
                    VALUES ?
                `,
                [rows]
            );

            inserted = result.affectedRows;
        }

        await connection.commit();

        return res.status(201).json({
            success: true,
            message: `Medical leave added for ${inserted} personnel.`,
            data: {
                inserted,
                all_personnel: all_personnel === true,
            },
        });

    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error("Rollback failed:", rollbackError);
            }
        }

        next(error);

    } finally {
        if (connection) {
            connection.release();
        }
    }
};
// ==================================================
// UPDATE MEDICAL LEAVE
// ==================================================

const updateMedicalLeave = async (req, res, next) => {
    try {
        const { medical_leave_id } = req.params;

        if (!/^[1-9]\d*$/.test(String(medical_leave_id))) {
            return res.status(400).json({
                success: false,
                message: "Invalid medical leave ID.",
            });
        }

        const {
            personnel_id,
            from_date,
            to_date,
            purpose,
        } = req.body;

        const validationError = validateMedicalLeaveData({
            personnel_id,
            from_date,
            to_date,
            purpose,
        });

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError,
            });
        }

        // Check medical leave exists
        const [existing] = await pool.execute(
            `
                SELECT medical_leave_id
                FROM personnel_medical_leaves
                WHERE medical_leave_id = ?
                LIMIT 1
            `,
            [String(medical_leave_id)]
        );

        if (!existing.length) {
            return res.status(404).json({
                success: false,
                message: "Medical leave record not found.",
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
            [String(personnel_id)]
        );

        if (!personnel.length) {
            return res.status(404).json({
                success: false,
                message: "Personnel record not found.",
            });
        }

        // Update medical leave
        const [result] = await pool.execute(
            `
                UPDATE personnel_medical_leaves
                SET
                    personnel_id = ?,
                    from_date = ?,
                    to_date = ?,
                    purpose = ?
                WHERE medical_leave_id = ?
            `,
            [
                String(personnel_id),
                from_date,
                to_date,
                purpose.trim(),
                String(medical_leave_id),
            ]
        );

        return res.status(200).json({
            success: true,
            message: "Medical leave updated successfully.",
            data: {
                medical_leave_id: String(medical_leave_id),
                affectedRows: result.affectedRows,
            },
        });

    } catch (error) {
        next(error);
    }
};

// ==================================================
// EXPORT CONTROLLERS
// ==================================================
// ==================================================
// DELETE MEDICAL LEAVE
// ==================================================

const deleteMedicalLeave = async (req, res, next) => {
    try {
        const { medical_leave_id } = req.params;

        if (!/^[1-9]\d*$/.test(String(medical_leave_id))) {
            return res.status(400).json({
                success: false,
                message: "Invalid medical leave ID.",
            });
        }

        const [result] = await pool.execute(
            `
                DELETE FROM personnel_medical_leaves
                WHERE medical_leave_id = ?
            `,
            [String(medical_leave_id)]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Medical leave record not found.",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Medical leave deleted successfully.",
        });

    } catch (error) {
        next(error);
    }
};
// ==================================================
// EXPORT MEDICAL LEAVES TO EXCEL
// ==================================================

const exportMedicalLeavesExcel = async (req, res, next) => {
    try {
        const {
            search = "",
            from_date = "",
            to_date = "",
        } = req.query;

        const conditions = [];
        const values = [];

        // Search by personnel name only (same as frontend)
        // if (typeof search === "string" && search.trim()) {
        //     conditions.push("p.name LIKE ?");
        //     values.push(`${search.trim()}%`);
        // }
        // Search by personnel name or PTS Chest No. (starts with)
        if (typeof search === "string" && search.trim()) {
            const searchValue = `${search.trim()}%`;

            conditions.push(`
        (
            p.name LIKE ?
            OR p.pts_chest_no LIKE ?
        )
    `);

            values.push(searchValue, searchValue);
        }
        // Validate date filters
        if (from_date && !isValidDate(from_date)) {
            return res.status(400).json({
                success: false,
                message: "Invalid from_date. Use YYYY-MM-DD format.",
            });
        }

        if (to_date && !isValidDate(to_date)) {
            return res.status(400).json({
                success: false,
                message: "Invalid to_date. Use YYYY-MM-DD format.",
            });
        }

        // Validate date range
        if (from_date && to_date && from_date > to_date) {
            return res.status(400).json({
                success: false,
                message: "from_date cannot be later than to_date.",
            });
        }

        // Records overlapping the requested range are included
        if (from_date) {
            conditions.push("ml.to_date >= ?");
            values.push(from_date);
        }

        if (to_date) {
            conditions.push("ml.from_date <= ?");
            values.push(to_date);
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        // Fetch ALL matching medical leave records
        // No LIMIT and no cursor pagination
        const [rows] = await pool.execute(
            `
                SELECT
    p.personnel_id,
    p.serial_no,
    p.pts_chest_no,
    p.wbp_id,
    p.name,
    
    
    p.recruited_unit,

    ml.medical_leave_id,
    DATE_FORMAT(ml.from_date, '%Y-%m-%d') AS from_date,
    DATE_FORMAT(ml.to_date, '%Y-%m-%d') AS to_date,
    ml.purpose

FROM personnel p

LEFT JOIN personnel_medical_leaves ml
    ON ml.personnel_id = p.personnel_id

${whereClause}

ORDER BY
    p.personnel_id ASC,
    ml.from_date DESC,
    ml.medical_leave_id DESC
            `,
            values
        );

        // Format records for Excel
        const formattedRows = rows.map((record) => ({
            serial_no: record.serial_no ?? "",
            // personnel_id: record.personnel_id ?? "",
            name: record.name ?? "",
            //contact_no: record.contact_no ?? "",
            wbp_id: record.wbp_id ?? "",
            pts_chest_no: record.pts_chest_no ?? "",
            // home_district: record.home_district ?? "",
            // home_police_station: record.home_police_station ?? "",
            recruited_unit: record.recruited_unit ?? "",

            from_date: record.from_date ?? "",
            to_date: record.to_date ?? "",
            purpose: record.purpose ?? "",
        }));

        // Generate Excel using common helper
        await exportExcel({
            res,
            rows: formattedRows,
            worksheetName: "Medical Leave Report",
            filename: "medical-leave-report.xlsx",
            columns: [
                { header: "Sl. No.", key: "serial_no", width: 12 },
                // { header: "Personnel ID", key: "personnel_id", width: 15 },
                { header: "Name", key: "name", width: 25 },
                // { header: "Mobile No.", key: "mobile_no", width: 18 },
                { header: "WBP ID", key: "wbp_id", width: 18 },
                { header: "PTS Chest No.", key: "pts_chest_no", width: 18 },
                // { header: "District", key: "home_district", width: 20 },
                // {
                //     header: "Home Police Station",
                //     key: "home_police_station",
                //     width: 25,
                // },
                {
                    header: "Recruited Unit",
                    key: "recruited_unit",
                    width: 25,
                },

                { header: "From Date", key: "from_date", width: 18 },
                { header: "To Date", key: "to_date", width: 18 },
                { header: "Purpose", key: "purpose", width: 55 },
            ],
        });

    } catch (error) {
        next(error);
    }
};
export {
    getAllMedicalLeaves,
    getMedicalLeaveById,
    addMedicalLeave,
    addBulkMedicalLeaves,
    updateMedicalLeave,
    deleteMedicalLeave,
    exportMedicalLeavesExcel,
};