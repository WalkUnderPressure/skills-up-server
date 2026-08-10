import express, { Router } from "express";

import { UserModel } from '../models/UserModel';

const router: Router = express.Router();

// /users/:userId
router.get('/:userId', async (req, res) => {
    const { userId } = req.params

    try {
        const user = await UserModel.findOne({ _id: userId });
        return res.json(user);
    } catch (error) {
        return res.json({
            error: "Can't find user with provided userId"
        });
    }
});

// /users/:userId
router.patch('/:userId', async (req, res) => {
  const { userId } = req.params;
  const updateUserData = req.body;

  const currentUser = await UserModel.findById(userId);
  if (!currentUser) {
    return res.status(404).json({ message: 'User not found' });
  }

  const mergedPreferences = {
    ...currentUser.preferences,
    ...updateUserData.preferences,
  };

  console.log('mergedPreferences', mergedPreferences)

  const user = await UserModel.findOneAndUpdate(
    { _id: userId },
    { $set: { ...updateUserData, preferences: mergedPreferences } },
    { upsert: false, returnDocument: 'after' }
  );

  return res.json(user);
});

export default router;
