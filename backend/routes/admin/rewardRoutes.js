import express from "express";

import {
    getAllRewards,
    getRewardById,
    addReward,
    updateReward,
    deleteReward,
    exportRewardsExcel,
    addBulkRewards,
} from "../../controllers/admin/rewardController.js";

import userAuth from "../../middleware/userAuth.js";
import adminAuth from "../../middleware/adminAuth.js";

const router = express.Router();

// ========================================
// REWARD ROUTES
// Base URL: /api/admin/rewards
// ========================================

router.get("/", userAuth, adminAuth, getAllRewards);
router.get("/export/excel", userAuth, adminAuth, exportRewardsExcel);
router.post("/bulk", userAuth, adminAuth, addBulkRewards);
router.get("/:reward_id", userAuth, adminAuth, getRewardById);

router.post("/", userAuth, adminAuth, addReward);

router.put("/:reward_id", userAuth, adminAuth, updateReward);
router.delete("/:reward_id",userAuth, adminAuth, deleteReward);

export default router;