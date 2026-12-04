
import db from "../../config/db.js";

// Column that holds the batch. Change this one line if yours differs.
const BATCH_COLUMN = "p.batch_no";

// Builds an optional " AND p.batch_no = ?" fragment from ?batch=...
const getBatchFilter = (rawBatch) => {
    const batch =
        typeof rawBatch === "string" ? rawBatch.trim().slice(0, 50) : "";

    return batch
        ? { sql: ` AND ${BATCH_COLUMN} = ?`, values: [batch] }
        : { sql: "", values: [] };
};

// ==================================================
// GET PERSONNEL DASHBOARD (optionally filtered by batch)
// ==================================================

const getPersonnelDashboard = async (req, res) => {
    try {
        const batch = getBatchFilter(req.query.batch);

        const [
            [personnelCount],
            [todayLeaveCount],
            [monthlyLeaveCount],
            [monthlyRewardCount],
            [monthlyPunishmentCount],
            [monthlyMedicalCount],
            [todayLeaves],
        ] = await Promise.all([

            // Total personnel
            db.execute(
                `
                    SELECT COUNT(*) AS total_personnel
                    FROM personnel p
                    WHERE 1 = 1
                    ${batch.sql}
                `,
                batch.values
            ),

            // Personnel currently on leave today
            db.execute(
                `
                    SELECT COUNT(DISTINCT pl.personnel_id) AS on_leave_today
                    FROM personnel_leaves pl
                    INNER JOIN personnel p
                        ON p.personnel_id = pl.personnel_id
                    WHERE pl.from_date <= CURDATE()
                      AND pl.to_date >= CURDATE()
                    ${batch.sql}
                `,
                batch.values
            ),

            // Leave records starting this month
            db.execute(
                `
                    SELECT COUNT(*) AS monthly_leave_records
                    FROM personnel_leaves pl
                    INNER JOIN personnel p
                        ON p.personnel_id = pl.personnel_id
                    WHERE pl.from_date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
                      AND pl.from_date < DATE_ADD(
                          LAST_DAY(CURDATE()),
                          INTERVAL 1 DAY
                      )
                    ${batch.sql}
                `,
                batch.values
            ),

            // Rewards recorded this month
            db.execute(
                `
                    SELECT COUNT(*) AS monthly_rewards
                    FROM personnel_rewards pr
                    INNER JOIN personnel p
                        ON p.personnel_id = pr.personnel_id
                    WHERE pr.reward_date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
                      AND pr.reward_date < DATE_ADD(
                          LAST_DAY(CURDATE()),
                          INTERVAL 1 DAY
                      )
                    ${batch.sql}
                `,
                batch.values
            ),

            // Punishments recorded this month
            db.execute(
                `
                    SELECT COUNT(*) AS monthly_punishments
                    FROM personnel_punishments pp
                    INNER JOIN personnel p
                        ON p.personnel_id = pp.personnel_id
                    WHERE pp.punishment_date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
                      AND pp.punishment_date < DATE_ADD(
                          LAST_DAY(CURDATE()),
                          INTERVAL 1 DAY
                      )
                    ${batch.sql}
                `,
                batch.values
            ),

            // Medical leave records starting this month
            db.execute(
                `
                    SELECT COUNT(*) AS monthly_medical
                    FROM personnel_medical_leaves ml
                    INNER JOIN personnel p
                        ON p.personnel_id = ml.personnel_id
                    WHERE ml.from_date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
                      AND ml.from_date < DATE_ADD(
                          LAST_DAY(CURDATE()),
                          INTERVAL 1 DAY
                      )
                    ${batch.sql}
                `,
                batch.values
            ),

            // Personnel currently on leave today
            // Also fetch each person's total punishment count
            db.execute(
                `
                    SELECT
                        pl.leave_id,
                        pl.personnel_id,
                        p.name,
                        p.wbp_id,
                        p.pts_chest_no,
                        p.home_district,
                        p.recruited_unit,

                        (
                            SELECT COUNT(*)
                            FROM personnel_punishments pp
                            WHERE pp.personnel_id = p.personnel_id
                        ) AS punishment_count,

                        DATE_FORMAT(
                            pl.from_date,
                            '%Y-%m-%d'
                        ) AS from_date,

                        DATE_FORMAT(
                            pl.to_date,
                            '%Y-%m-%d'
                        ) AS to_date,

                        pl.from_time_period,
                        pl.to_time_period,
                        pl.remarks

                    FROM personnel_leaves pl

                    INNER JOIN personnel p
                        ON p.personnel_id = pl.personnel_id

                    WHERE pl.from_date <= CURDATE()
                      AND pl.to_date >= CURDATE()
                    ${batch.sql}

                    ORDER BY
                        pl.from_date ASC,
                        pl.leave_id ASC
                `,
                batch.values
            ),
        ]);

        return res.status(200).json({
            success: true,
            data: {
                statistics: {
                    totalPersonnel: Number(
                        personnelCount[0]?.total_personnel || 0
                    ),

                    onLeaveToday: Number(
                        todayLeaveCount[0]?.on_leave_today || 0
                    ),

                    monthlyLeaveRecords: Number(
                        monthlyLeaveCount[0]?.monthly_leave_records || 0
                    ),

                    monthlyRewards: Number(
                        monthlyRewardCount[0]?.monthly_rewards || 0
                    ),

                    monthlyPunishments: Number(
                        monthlyPunishmentCount[0]?.monthly_punishments || 0
                    ),

                    monthlyMedical: Number(
                        monthlyMedicalCount[0]?.monthly_medical || 0
                    ),
                },

                todayLeaves,
            },
        });

    } catch (error) {
        console.error("Get personnel dashboard error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to load dashboard data.",
        });
    }
};




export { getPersonnelDashboard };