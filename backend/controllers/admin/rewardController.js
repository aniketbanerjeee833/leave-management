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
            !parsed.reward_date ||
            !/^\d{4}-\d{2}-\d{2}$/.test(parsed.reward_date) ||
            !Number.isInteger(Number(parsed.reward_id)) ||
            Number(parsed.reward_id) <= 0
        ) {
            return null;
        }

        return {
            reward_date: parsed.reward_date,
            reward_id: Number(parsed.reward_id),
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

const validateRewardData = ({
    personnel_id,
    reward_date,
    purpose,
}) => {
    if (
        !personnel_id ||
        !/^[1-9]\d*$/.test(String(personnel_id))
    ) {
        return "Valid personnel ID is required.";
    }

    if (!isValidDate(reward_date)) {
        return "Valid reward date is required in YYYY-MM-DD format.";
    }

    if (
        typeof purpose !== "string" ||
        !purpose.trim()
    ) {
        return "Reward purpose is required.";
    }

    if (purpose.trim().length > 5000) {
        return "Reward purpose cannot exceed 5000 characters.";
    }

    return null;
};

const validateBulkRewardData = ({
    reward_date,
    purpose,
}) => {
    if (!isValidDate(reward_date)) {
        return "Valid reward date is required in YYYY-MM-DD format.";
    }

    if (
        typeof purpose !== "string" ||
        !purpose.trim()
    ) {
        return "Reward purpose is required.";
    }

    if (purpose.trim().length > 5000) {
        return "Reward purpose cannot exceed 5000 characters.";
    }

    return null;
};

// ==================================================
// GET ALL REWARDS - CURSOR PAGINATION
// ==================================================

const getAllRewards = async (req, res, next) => {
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

        // Search personnel details and reward purpose
        if (search.trim()) {
            conditions.push(`
                (
                    p.name LIKE ?
                    OR p.wbp_id LIKE ?
                    OR p.pts_chest_no LIKE ?
                    OR pr.purpose LIKE ?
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

            conditions.push("pr.personnel_id = ?");
            values.push(Number(personnel_id));
        }

        // Reward date range
        if (from_date) {
            if (!isValidDate(from_date)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid from_date. Use YYYY-MM-DD format.",
                });
            }

            conditions.push("pr.reward_date >= ?");
            values.push(from_date);
        }

        if (to_date) {
            if (!isValidDate(to_date)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid to_date. Use YYYY-MM-DD format.",
                });
            }

            conditions.push("pr.reward_date <= ?");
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
                FROM personnel_rewards pr
                INNER JOIN personnel p
                    ON p.personnel_id = pr.personnel_id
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
                    pr.reward_date < ?
                    OR (
                        pr.reward_date = ?
                        AND pr.reward_id < ?
                    )
                )
            `);

            paginationValues.push(
                decodedCursor.reward_date,
                decodedCursor.reward_date,
                decodedCursor.reward_id
            );
        }

        const paginationWhereClause = paginationConditions.length
            ? `WHERE ${paginationConditions.join(" AND ")}`
            : "";

        const query = `
            SELECT
                pr.reward_id,
                pr.personnel_id,
                DATE_FORMAT(
                    pr.reward_date,
                    '%Y-%m-%d'
                ) AS reward_date,
                pr.purpose,
                pr.created_at,
                pr.updated_at,

                p.serial_no,
                p.pts_chest_no,
                p.wbp_id,
                p.name,
                p.home_district,
                p.recruited_unit

            FROM personnel_rewards pr

            INNER JOIN personnel p
                ON p.personnel_id = pr.personnel_id

            ${paginationWhereClause}

            ORDER BY
                pr.reward_date DESC,
                pr.reward_id DESC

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
                reward_date: lastRecord.reward_date,
                reward_id: lastRecord.reward_id,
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
// GET SINGLE REWARD
// ==================================================

const getRewardById = async (req, res, next) => {
    try {
        const { reward_id } = req.params;

        if (!/^[1-9]\d*$/.test(String(reward_id))) {
            return res.status(400).json({
                success: false,
                message: "Invalid reward ID.",
            });
        }

        const [rows] = await pool.execute(
            `
                SELECT
                    pr.reward_id,
                    pr.personnel_id,
                    DATE_FORMAT(
                        pr.reward_date,
                        '%Y-%m-%d'
                    ) AS reward_date,
                    pr.purpose,
                    pr.created_at,
                    pr.updated_at,

                    p.serial_no,
                     p.personnel_image,
                    p.pts_chest_no,
                    p.wbp_id,
                    p.name,
                    p.home_district,
                    p.recruited_unit

                FROM personnel_rewards pr

                INNER JOIN personnel p
                    ON p.personnel_id = pr.personnel_id

                WHERE pr.reward_id = ?

                LIMIT 1
            `,
            [reward_id]
        );

        if (!rows.length) {
            return res.status(404).json({
                success: false,
                message: "Reward record not found.",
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
// ADD REWARD
// ==================================================

const addReward = async (req, res, next) => {
    try {
        const {
            personnel_id,
            reward_date,
            purpose,
        } = req.body;

        const validationError = validateRewardData({
            personnel_id,
            reward_date,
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

        // Insert reward
        const [result] = await pool.execute(
            `
                INSERT INTO personnel_rewards (
                    personnel_id,
                    reward_date,
                    purpose
                )
                VALUES (?, ?, ?)
            `,
            [
                Number(personnel_id),
                reward_date,
                purpose.trim(),
            ]
        );

        return res.status(201).json({
            success: true,
            message: "Reward added successfully.",
            data: {
                reward_id: result.insertId,
                personnel_id: Number(personnel_id),
            },
        });

    } catch (error) {
        next(error);
    }
};
// ==================================================
// ADD BULK REWARDS
// ==================================================


const addBulkRewards = async (req, res, next) => {
    let connection;

    try {
        const {
            personnel_ids,
            all_personnel,
            reward_date,
            purpose,
        } = req.body;

        // Validate reward fields
        const validationError = validateBulkRewardData({
            reward_date,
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

        const cleanPurpose = purpose.trim();

        connection = await pool.getConnection();
        await connection.beginTransaction();

        let inserted = 0;

        // -----------------------------------------
        // OPTION 1: ALL PERSONNEL
        // -----------------------------------------
        if (all_personnel === true) {
            const [result] = await connection.query(
                `
                    INSERT INTO personnel_rewards (
                        personnel_id,
                        reward_date,
                        purpose
                    )
                    SELECT
                        personnel_id,
                        ?,
                        ?
                    FROM personnel
                `,
                [reward_date, cleanPurpose]
            );

            inserted = result.affectedRows;
        }

        // -----------------------------------------
        // OPTION 2: SELECTED PERSONNEL
        // -----------------------------------------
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

            const ids = [
                ...new Set(personnel_ids.map(String)),
            ];

            if (ids.some((id) => !/^[1-9]\d*$/.test(id))) {
                await connection.rollback();

                return res.status(400).json({
                    success: false,
                    message: "Invalid personnel ID in selection.",
                });
            }

            const numericIds = ids.map(Number);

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
                reward_date,
                cleanPurpose,
            ]);

            const [result] = await connection.query(
                `
                    INSERT INTO personnel_rewards (
                        personnel_id,
                        reward_date,
                        purpose
                    )
                    VALUES ?
                `,
                [rows]
            );

            inserted = result.affectedRows;
        }

        if (inserted === 0) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "No personnel records found.",
            });
        }

        await connection.commit();

        return res.status(201).json({
            success: true,
            message: `Reward added for ${inserted} personnel.`,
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
                console.error("Reward rollback failed:", rollbackError);
            }
        }

        next(error);

    } finally {
        if (connection) connection.release();
    }
};

// ==================================================
// UPDATE REWARD
// ==================================================

const updateReward = async (req, res, next) => {
    try {
        const { reward_id } = req.params;

        if (!/^[1-9]\d*$/.test(String(reward_id))) {
            return res.status(400).json({
                success: false,
                message: "Invalid reward ID.",
            });
        }

        const {
            personnel_id,
            reward_date,
            purpose,
        } = req.body;

        const validationError = validateRewardData({
            personnel_id,
            reward_date,
            purpose,
        });

        if (validationError) {
            return res.status(400).json({
                success: false,
                message: validationError,
            });
        }

        // Check reward exists
        const [existing] = await pool.execute(
            `
                SELECT reward_id
                FROM personnel_rewards
                WHERE reward_id = ?
                LIMIT 1
            `,
            [reward_id]
        );

        if (!existing.length) {
            return res.status(404).json({
                success: false,
                message: "Reward record not found.",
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

        // Update reward
        const [result] = await pool.execute(
            `
                UPDATE personnel_rewards
                SET
                    personnel_id = ?,
                    reward_date = ?,
                    purpose = ?
                WHERE reward_id = ?
            `,
            [
                Number(personnel_id),
                reward_date,
                purpose.trim(),
                reward_id,
            ]
        );

        return res.status(200).json({
            success: true,
            message: "Reward updated successfully.",
            data: {
                reward_id: Number(reward_id),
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
// DELETE REWARD
// ==================================================

const deleteReward = async (req, res, next) => {
    try {
        const { reward_id } = req.params;

        if (!/^[1-9]\d*$/.test(String(reward_id))) {
            return res.status(400).json({
                success: false,
                message: "Invalid reward ID.",
            });
        }

        const [result] = await pool.execute(
            `
                DELETE FROM personnel_rewards
                WHERE reward_id = ?
            `,
            [Number(reward_id)]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Reward record not found.",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Reward deleted successfully.",
        });

    } catch (error) {
        next(error);
    }
};
// ==================================================
// EXPORT REWARDS TO EXCEL
// ==================================================

const exportRewardsExcel = async (req, res, next) => {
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

        if (from_date) {
            conditions.push("pr.reward_date >= ?");
            values.push(from_date);
        }

        if (to_date) {
            conditions.push("pr.reward_date <= ?");
            values.push(to_date);
        }

        const whereClause = conditions.length
            ? `WHERE ${conditions.join(" AND ")}`
            : "";

        // Fetch ALL matching reward records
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

    pr.reward_id,
    DATE_FORMAT(pr.reward_date, '%Y-%m-%d') AS reward_date,
    pr.purpose

FROM personnel p

LEFT JOIN personnel_rewards pr
    ON pr.personnel_id = p.personnel_id

${whereClause}

ORDER BY
    p.personnel_id ASC,
    pr.reward_date DESC,
    pr.reward_id DESC
            `,
            values
        );
//   p.mobile_no,
//     p.home_district,
//     p.home_police_station,
        // Format records for Excel
        const formattedRows = rows.map((record) => ({
            serial_no: record.serial_no ?? "",
            // personnel_id: record.personnel_id ?? "",
            name: record.name ?? "",
            //mobile_no: record.mobile_no ?? "",
            wbp_id: record.wbp_id ?? "",
            pts_chest_no: record.pts_chest_no ?? "",
            //home_district: record.home_district ?? "",
            //home_police_station: record.home_police_station ?? "",
            recruited_unit: record.recruited_unit ?? "",
         
            reward_date: record.reward_date ?? "",
            purpose: record.purpose ?? "",
        }));

        // Generate Excel using common helper
        await exportExcel({
            res,
            rows: formattedRows,
            worksheetName: "Reward Report",
            filename: "reward-report.xlsx",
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
               
                { header: "Reward Date", key: "reward_date", width: 18 },
                { header: "Purpose", key: "purpose", width: 55 },
            ],
        });

    } catch (error) {
        next(error);
    }
};
export {
    getAllRewards,
    getRewardById,
    addReward,
    addBulkRewards,
    updateReward,
    deleteReward,
    exportRewardsExcel,
};