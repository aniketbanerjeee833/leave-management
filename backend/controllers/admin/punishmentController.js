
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
            !parsed.punishment_date ||
            !/^\d{4}-\d{2}-\d{2}$/.test(parsed.punishment_date) ||
            !Number.isInteger(Number(parsed.punishment_id)) ||
            Number(parsed.punishment_id) <= 0
        ) {
            return null;
        }

        return {
            punishment_date: parsed.punishment_date,
            punishment_id: Number(parsed.punishment_id),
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

const validatePunishmentData = ({
    personnel_id,
    punishment_date,
    purpose,
}) => {
    if (
        !personnel_id ||
        !/^[1-9]\d*$/.test(String(personnel_id))
    ) {
        return "Valid personnel ID is required.";
    }

    if (!isValidDate(punishment_date)) {
        return "Valid punishment date is required in YYYY-MM-DD format.";
    }

    if (
        typeof purpose !== "string" ||
        !purpose.trim()
    ) {
        return "Punishment purpose is required.";
    }

    if (purpose.trim().length > 5000) {
        return "Punishment purpose cannot exceed 5000 characters.";
    }

    return null;
};
const validateBulkPunishmentData = ({
    punishment_date,
    purpose,
}) => {
    if (!isValidDate(punishment_date)) {
        return "Valid punishment date is required in YYYY-MM-DD format.";
    }

    if (
        typeof purpose !== "string" ||
        !purpose.trim()
    ) {
        return "Punishment purpose is required.";
    }

    if (purpose.trim().length > 5000) {
        return "Punishment purpose cannot exceed 5000 characters.";
    }

    return null;
};
// Reads a query param as a trimmed string (ignores arrays/objects)

// ==================================================
// GET ALL PUNISHMENTS - CURSOR PAGINATION
// ==================================================

const getAllPunishments = async (req, res, next) => {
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

        // Search personnel details and punishment purpose
        if (search.trim()) {
            conditions.push(`
                (
                    p.name LIKE ?
                    OR p.wbp_id LIKE ?
                    OR p.pts_chest_no LIKE ?
                    OR pp.purpose LIKE ?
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

            conditions.push("pp.personnel_id = ?");
            values.push(Number(personnel_id));
        }

        // Punishment date range
        if (from_date) {
            if (!isValidDate(from_date)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid from_date. Use YYYY-MM-DD format.",
                });
            }

            conditions.push("pp.punishment_date >= ?");
            values.push(from_date);
        }

        if (to_date) {
            if (!isValidDate(to_date)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid to_date. Use YYYY-MM-DD format.",
                });
            }

            conditions.push("pp.punishment_date <= ?");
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
                FROM personnel_punishments pp
                INNER JOIN personnel p
                    ON p.personnel_id = pp.personnel_id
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
                    pp.punishment_date < ?
                    OR (
                        pp.punishment_date = ?
                        AND pp.punishment_id < ?
                    )
                )
            `);

            paginationValues.push(
                decodedCursor.punishment_date,
                decodedCursor.punishment_date,
                decodedCursor.punishment_id
            );
        }

        const paginationWhereClause = paginationConditions.length
            ? `WHERE ${paginationConditions.join(" AND ")}`
            : "";

        const query = `
            SELECT
                pp.punishment_id,
                pp.personnel_id,
                DATE_FORMAT(
                    pp.punishment_date,
                    '%Y-%m-%d'
                ) AS punishment_date,
                pp.purpose,
                pp.created_at,
                pp.updated_at,

                p.serial_no,
                p.pts_chest_no,
                p.wbp_id,
                p.name,
                p.home_district,
                p.recruited_unit

            FROM personnel_punishments pp

            INNER JOIN personnel p
                ON p.personnel_id = pp.personnel_id

            ${paginationWhereClause}

            ORDER BY
                pp.punishment_date DESC,
                pp.punishment_id DESC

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
                punishment_date: lastRecord.punishment_date,
                punishment_id: lastRecord.punishment_id,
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
// GET SINGLE PUNISHMENT
// ==================================================

const getPunishmentById = async (req, res, next) => {
    try {
        const { punishment_id } = req.params;

        if (!/^[1-9]\d*$/.test(String(punishment_id))) {
            return res.status(400).json({
                success: false,
                message: "Invalid punishment ID.",
            });
        }

        const [rows] = await pool.execute(
            `
                SELECT
                    pp.punishment_id,
                    pp.personnel_id,
                    DATE_FORMAT(
                        pp.punishment_date,
                        '%Y-%m-%d'
                    ) AS punishment_date,
                    pp.purpose,
                    pp.created_at,
                    pp.updated_at,

                    p.serial_no,
                    p.personnel_image,
                    p.pts_chest_no,
                    p.wbp_id,
                    p.name,
                    p.home_district,
                    p.recruited_unit

                FROM personnel_punishments pp

                INNER JOIN personnel p
                    ON p.personnel_id = pp.personnel_id

                WHERE pp.punishment_id = ?

                LIMIT 1
            `,
            [punishment_id]
        );

        if (!rows.length) {
            return res.status(404).json({
                success: false,
                message: "Punishment record not found.",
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
// ADD PUNISHMENT
// ==================================================

const addPunishment = async (req, res, next) => {
    try {
        const {
            personnel_id,
            punishment_date,
            purpose,
        } = req.body;

        const validationError = validatePunishmentData({
            personnel_id,
            punishment_date,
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
            [personnel_id]
        );

        if (!personnel.length) {
            return res.status(404).json({
                success: false,
                message: "Personnel record not found.",
            });
        }

        // Insert punishment
        const [result] = await pool.execute(
            `
                INSERT INTO personnel_punishments (
                    personnel_id,
                    punishment_date,
                    purpose
                )
                VALUES (?, ?, ?)
            `,
            [
                Number(personnel_id),
                punishment_date,
                purpose.trim(),
            ]
        );

        return res.status(201).json({
            success: true,
            message: "Punishment added successfully.",
            data: {
                punishment_id: result.insertId,
                personnel_id: Number(personnel_id),
            },
        });

    } catch (error) {
        next(error);
    }
};
// ==================================================
// ADD BULK PUNISHMENTS
// ==================================================


const addBulkPunishments = async (req, res, next) => {
    let connection;

    try {
        const {
            personnel_ids,
            all_personnel,
            punishment_date,
            purpose,
        } = req.body;

        // Validate punishment fields first.
        const validationError = validateBulkPunishmentData({
            punishment_date,
            purpose,
        });

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError,
            });
        }

        if (typeof purpose !== "string" || !purpose.trim()) {
            return res.status(400).json({
                success: false,
                message: "Purpose is required.",
            });
        }

        connection = await pool.getConnection();

        await connection.beginTransaction();

        let inserted = 0;

        // ---------------------------------------------
        // OPTION 1: Apply punishment to ALL personnel
        // ---------------------------------------------
        if (all_personnel === true) {
            const [result] = await connection.query(
                `
                    INSERT INTO personnel_punishments (
                        personnel_id,
                        punishment_date,
                        purpose
                    )
                    SELECT
                        personnel_id,
                        ?,
                        ?
                    FROM personnel
                `,
                [
                    punishment_date,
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
        // OPTION 2: Apply punishment to selected IDs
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

            // Confirm that every selected personnel exists.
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

            const rows = numericIds.map((id) => [
                id,
                punishment_date,
                purpose.trim(),
            ]);

            const [result] = await connection.query(
                `
                    INSERT INTO personnel_punishments (
                        personnel_id,
                        punishment_date,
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
            message: `Punishment added for ${inserted} personnel.`,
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
// UPDATE PUNISHMENT
// ==================================================

const updatePunishment = async (req, res, next) => {
    try {
        const { punishment_id } = req.params;

        if (!/^[1-9]\d*$/.test(String(punishment_id))) {
            return res.status(400).json({
                success: false,
                message: "Invalid punishment ID.",
            });
        }

        const {
            personnel_id,
            punishment_date,
            purpose,
        } = req.body;

        const validationError = validatePunishmentData({
            personnel_id,
            punishment_date,
            purpose,
        });

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError,
            });
        }

        // Check punishment exists
        const [existing] = await pool.execute(
            `
                SELECT punishment_id
                FROM personnel_punishments
                WHERE punishment_id = ?
                LIMIT 1
            `,
            [punishment_id]
        );

        if (!existing.length) {
            return res.status(404).json({
                success: false,
                message: "Punishment record not found.",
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

        // Update punishment
        const [result] = await pool.execute(
            `
                UPDATE personnel_punishments
                SET
                    personnel_id = ?,
                    punishment_date = ?,
                    purpose = ?
                WHERE punishment_id = ?
            `,
            [
                Number(personnel_id),
                punishment_date,
                purpose.trim(),
                punishment_id,
            ]
        );

        return res.status(200).json({
            success: true,
            message: "Punishment updated successfully.",
            data: {
                punishment_id: Number(punishment_id),
                affectedRows: result.affectedRows,
            },
        });

    } catch (error) {
        next(error);
    }
};
// ==================================================
// DELETE PUNISHMENT
// ==================================================

const deletePunishment = async (req, res, next) => {
    try {
        const { punishment_id } = req.params;

        if (!/^[1-9]\d*$/.test(String(punishment_id))) {
            return res.status(400).json({
                success: false,
                message: "Invalid punishment ID.",
            });
        }

        const [result] = await pool.execute(
            `
                DELETE FROM personnel_punishments
                WHERE punishment_id = ?
            `,
            [Number(punishment_id)]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Punishment record not found.",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Punishment deleted successfully.",
        });

    } catch (error) {
        next(error);
    }
};
// ==================================================
// EXPORT CONTROLLERS
// ==================================================


const exportPunishmentsExcel = async (req, res, next) => {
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

        // Date filters apply to punishments. When a date is selected,
        // personnel without a punishment in range drop out (same as the list).
        if (from_date) {
            conditions.push("pp.punishment_date >= ?");
            values.push(from_date);
        }

        if (to_date) {
            conditions.push("pp.punishment_date <= ?");
            values.push(to_date);
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        // Fetch ALL matching personnel with their punishments.
        // LEFT JOIN: personnel without punishments still get one row
        // (punishment columns come back NULL and are exported blank).
        // No LIMIT and no cursor pagination.
        const [rows] = await pool.execute(
            `
                SELECT
                    p.personnel_id,
                    p.serial_no,
                    p.pts_chest_no,
                    p.wbp_id,
                    p.name,
                   
                    p.recruited_unit,

                   

                    DATE_FORMAT(
                        pp.punishment_date,
                        '%Y-%m-%d'
                    ) AS punishment_date,

                    pp.purpose

                FROM personnel p

                LEFT JOIN personnel_punishments pp
                    ON pp.personnel_id = p.personnel_id

                ${whereClause}

                ORDER BY
                    p.personnel_id ASC,
                    pp.punishment_date DESC,
                    pp.punishment_id DESC
            `,
            values
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "No records found for the selected filters.",
            });
        }
 // p.mobile_no,
                    // p.home_district,
                    // p.home_police_station,
        // Format records for Excel (NULL punishment fields become blank)
        const formattedRows = rows.map((record) => ({
            serial_no: record.serial_no ?? "",
            // personnel_id: record.personnel_id ?? "",
            name: record.name ?? "",
            // mobile_no: record.mobile_no ?? "",
            wbp_id: record.wbp_id ?? "",
            pts_chest_no: record.pts_chest_no ?? "",
            // home_district: record.home_district ?? "",
            // home_police_station: record.home_police_station ?? "",
            recruited_unit: record.recruited_unit ?? "",
           
            punishment_date: record.punishment_date ?? "",
            purpose: record.purpose ?? "",
        }));

        // Generate Excel using common helper
        await exportExcel({
            res,
            rows: formattedRows,
            worksheetName: "Punishment Report",
            filename: "punishment-report.xlsx",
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
             
                {
                    header: "Punishment Date",
                    key: "punishment_date",
                    width: 18,
                },
                { header: "Purpose", key: "purpose", width: 55 },
            ],
        });

    } catch (error) {
        next(error);
    }
};

export {
    getAllPunishments,
    getPunishmentById,
    addPunishment,
    addBulkPunishments,
    updatePunishment,
    deletePunishment,
    exportPunishmentsExcel,
};
