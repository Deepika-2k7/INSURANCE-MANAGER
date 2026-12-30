
import { Schema, model, InferSchemaType } from 'mongoose';

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['ADMIN', 'CLIENT'],
      default: 'CLIENT',
      required: true,
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// Prevent concurrent or alternate code paths from creating a second CLIENT account.
userSchema.index({ role: 1 }, {
  unique: true,
  partialFilterExpression: { role: 'CLIENT' },
  name: 'one_client_account',
});

export type UserAttrs = InferSchemaType<typeof userSchema>;
export const User = model('User', userSchema);
