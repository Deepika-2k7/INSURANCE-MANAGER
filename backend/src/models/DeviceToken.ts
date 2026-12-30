import { Schema, model, Types } from 'mongoose';

export const devicePlatforms = ['android', 'ios', 'web'] as const;
export type DevicePlatform = typeof devicePlatforms[number];

const deviceTokenSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  token: { type: String, required: true, select: false, maxlength: 4096 },
  platform: { type: String, enum: devicePlatforms, required: true },
  lastRegisteredAt: { type: Date, required: true, default: Date.now },
}, { timestamps: true });

// One FCM token can belong to only one account; userId is intentionally not unique.
deviceTokenSchema.index({ token: 1 }, { unique: true, name: 'unique_fcm_device_token' });
deviceTokenSchema.index({ userId: 1, updatedAt: -1 });

export interface DeviceTokenRegistration {
  userId: Types.ObjectId | string;
  token: string;
  platform: DevicePlatform;
}

export const DeviceToken = model('DeviceToken', deviceTokenSchema);
