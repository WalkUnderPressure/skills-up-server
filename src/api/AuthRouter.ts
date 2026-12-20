import express, { Router, Response } from "express";
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import type { SignOptions } from 'jsonwebtoken';

import deleteFieldFrom from '../lib/deleteFieldFrom';
import { getCookieMaxAgeMs, isCookieSecureEnabled, getSameSite } from '../lib/cookie';
import { UserModel } from "../models/UserModel";
import { JwtPayload } from '../types/auth';

const router: Router = express.Router();

// /auth/sign-in/
router.post('/sign-in/', async (req, res: Response) => {
    const { username, password } = req.body;

    const user = await UserModel.findOne({ username }).select('+password');

    if (!user) {
        return res.status(403).json({ status: 403, message: 'User with provided credentials not found!' });
    }

    const isDataValid = bcrypt.compareSync(password, user.password ?? '');
    if (!isDataValid) {
        return res.status(403).json({ status: 403, message: 'Invalid password!' });
    }

    const jwtSecretKey = process.env.JWT_SECRET_KEY ?? '';
    const jwtData: JwtPayload = {
        time:  Date.now(),
        userId: String(user._id),
        roles: user.roles ?? [],
    }

    const signOptions: SignOptions = {
        expiresIn: process.env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
    };

    const token = jwt.sign(jwtData, jwtSecretKey, signOptions);

    res.cookie('token', token, {
        httpOnly: true,
        secure: isCookieSecureEnabled(),
        sameSite: getSameSite(),
        maxAge: getCookieMaxAgeMs(),
        path: '/',
    });

    const userData = deleteFieldFrom(user.toObject(), 'password');

    return res.json({ user: userData });
});

// /auth/sign-out/
router.post('/sign-out/', (_req, res) => {
    res.clearCookie('token', {
        httpOnly: true,
        secure: isCookieSecureEnabled(),
        sameSite: getSameSite(),
        path: '/',
    });

    return res.json({ message: 'Signed out successfully' });
});

export default router;
