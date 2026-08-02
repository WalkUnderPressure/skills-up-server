import express, { Router } from "express";

import { ProfileModel } from '../models/ProfileModel';

const router: Router = express.Router();

// /profiles/:userId
router.get('/:userId', async (req, res) => {
    const { userId } = req.params

    try {
        const profile = await ProfileModel.findOne({ userId });
        return res.json(profile);
    } catch (error) {
        return res.json({
            error: "Can't find profile with provided userId"
        });
    }
});

// /profiles/:userId
router.patch('/:userId', async (req, res) => {
    const { userId } = req.params;
    const updateProfileData = req.body;

    const profile = await ProfileModel.findOneAndUpdate(
      { userId },
      { $set: updateProfileData },
      { upsert: false, returnDocument: 'after' }
    );

    return res.json(profile);
});

export default router;
