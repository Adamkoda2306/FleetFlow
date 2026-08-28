import { RegisterInterface } from "../interface/auth.interface";
import { RegisterServiceResponseInterface } from "../interface/auth.routes.interface";
import crypto from "crypto";
import {
    createUserGrpc,
} from "../grpc/user.grpc";
import { FinalUserResponse } from "../interface/grpc.interface";
import { generateTokenUser } from "../utils/jwt.utils";
import { AuthModel } from "../models/auth.model";


const registerService = async (data: RegisterInterface, password_hash: string | null = null): Promise<RegisterServiceResponseInterface> => {
    try {
        const result: FinalUserResponse = await createUserGrpc(data);
        if (!result.success) {
            // console.log('Error at registerService in auth.service due to grpc');
            return result;
        }
        if (!result.id || !result.role) {
            throw new Error('Internal Server Error!');
        }

        const authResult: boolean = await AuthModel.create(result.id, data.name, data.email, password_hash, data.phonenumber);
        if (!authResult) throw new Error('Failed to Insert the data in the Auth Records');

        const otp: number = crypto.randomInt(100000, 999999);
        const otp_expires_at: Date = new Date(Date.now() + 5000);
        const otpRequest: boolean = await AuthModel.updateOTP(result.id, otp.toString(), otp_expires_at);
        if (!otpRequest) throw new Error('Failed to insert otp and otp_expires_at in Auth Records');

        const accessToken = await generateTokenUser(result.id, result.role, false, false);
        const refreshToken = await generateTokenUser(result.id, result.role, true, false);

        if (!accessToken.success) {
            return { statusCode: 500, success: false, message: accessToken.message };
        }
        if (!refreshToken.success) {
            return { statusCode: 500, success: false, message: refreshToken.message };
        }

        return {
            statusCode: result.statusCode,
            success: result.success,
            message: result.message,
            accessToken: accessToken.token,
            refreshToken: refreshToken.token
        };
    } catch (err: any) {
        console.log('Error at registerService in auth.service :', err.message);
        return {
            statusCode: 500,
            success: false,
            message: 'Internal Server Error!'
        };
    }
};

export {
    registerService
};