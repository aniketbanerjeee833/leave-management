
import db from "../../config/db.js";

const getPersonnelDashboard = async (req, res) => {
    try {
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
            db.execute(`
                SELECT COUNT(*) AS total_personnel
                FROM personnel
            `),

            // Personnel currently on leave today
            db.execute(`
                SELECT COUNT(DISTINCT personnel_id) AS on_leave_today
                FROM personnel_leaves
                WHERE from_date <= CURDATE()
                  AND to_date >= CURDATE()
            `),

            // Leave records starting this month
            db.execute(`
                SELECT COUNT(*) AS monthly_leave_records
                FROM personnel_leaves
                WHERE from_date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
                  AND from_date < DATE_ADD(
                      LAST_DAY(CURDATE()),
                      INTERVAL 1 DAY
                  )
            `),

            // Rewards recorded this month
            db.execute(`
                SELECT COUNT(*) AS monthly_rewards
                FROM personnel_rewards
                WHERE reward_date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
                  AND reward_date < DATE_ADD(
                      LAST_DAY(CURDATE()),
                      INTERVAL 1 DAY
                  )
            `),

            // Punishments recorded this month
            db.execute(`
                SELECT COUNT(*) AS monthly_punishments
                FROM personnel_punishments
                WHERE punishment_date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
                  AND punishment_date < DATE_ADD(
                      LAST_DAY(CURDATE()),
                      INTERVAL 1 DAY
                  )
            `),

            // Medical leave records starting this month
            db.execute(`
                SELECT COUNT(*) AS monthly_medical
                FROM personnel_medical_leaves
                WHERE from_date >= DATE_FORMAT(CURDATE(), '%Y-%m-01')
                  AND from_date < DATE_ADD(
                      LAST_DAY(CURDATE()),
                      INTERVAL 1 DAY
                  )
            `),

            // Personnel currently on leave today
            // Also fetch each person's total punishment count
            db.execute(`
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

                ORDER BY
                    pl.from_date ASC,
                    pl.leave_id ASC
            `)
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
