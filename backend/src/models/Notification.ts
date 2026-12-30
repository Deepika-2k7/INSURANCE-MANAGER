import { Schema, model, Types } from 'mongoose';

const notificationSchema = new Schema({
  recipientUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  policyId: { type: Schema.Types.ObjectId, ref: 'Policy', default: null, index: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  message: { type: String, required: true, trim: true, maxlength: 2000 },
  type: { type: String, required: true, trim: true, maxlength: 80 },
  dedupeKey: { type: String, required: true, trim: true, maxlength: 160 },
  isRead: { type: Boolean, default: false, required: true },
  readAt: { type: Date, default: null },
  pushStatus: { type: String, enum: ['PENDING', 'SENT', 'FAILED'], default: 'PENDING', required: true },
  pushAttempts: { type: Number, min: 0, default: 0, required: true },
  lastPushAttemptAt: { type: Date, default: null },
  pushSentAt: { type: Date, default: null },
}, { timestamps: true });

notificationSchema.index(
  { recipientUserId: 1, dedupeKey: 1 },
  { unique: true, name: 'unique_notification_per_recipient' }
);
notificationSchema.index({ pushStatus: 1, pushAttempts: 1 });

export interface NewNotification {
  recipientUserId: Types.ObjectId | string;
  policyId?: Types.ObjectId | string | null;
  customerId?: Types.ObjectId | string | null;
  title: string;
  message: string;
  type: string;
  dedupeKey: string;
}

export type NotificationRecord = {
  _id: Types.ObjectId;
  recipientUserId: Types.ObjectId;
  title: string;
  message: string;
  type: string;
  pushStatus: 'PENDING' | 'SENT' | 'FAILED';
  pushAttempts: number;
};

export const Notification = model('Notification', notificationSchema);
