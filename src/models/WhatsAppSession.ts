import mongoose, { Schema, models, model, type InferSchemaType } from "mongoose";

const WhatsAppSessionSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["disconnected", "qr", "connecting", "connected", "error"],
      default: "disconnected",
    },
    desiredState: {
      type: String,
      enum: ["stopped", "running"],
      default: "stopped",
    },
    qrData: { type: String, default: null },
    qrUpdatedAt: { type: Date, default: null },
    phoneNumber: { type: String, default: null },
    defaultAccountId: {
      type: Schema.Types.ObjectId,
      ref: "Account",
      default: null,
    },
    /** E.164-ish digits only, e.g. 62812... Required before Vira may run. */
    allowedFrom: { type: String, default: null },
    lastError: { type: String, default: null },
    lastMessageAt: { type: Date, default: null },
    /** Worker heartbeat so the web UI can detect a dead Vira process. */
    lastHeartbeatAt: { type: Date, default: null },
    /** Worker clears Baileys auth folder when true, then resets flag. */
    clearAuthRequested: { type: Boolean, default: false },
    /** Auto-send weekly spending report every Sunday 20:00 Asia/Jakarta (ORION gateway). */
    weeklyReportEnabled: { type: Boolean, default: true },
    /** Last scheduled weekly report week key (YYYY-MM-DD of that week's Monday). */
    lastWeeklyReportWeekKey: { type: String, default: null },
    /** Auto-send fixed-cost H-0 due reminder every day 08:00 Asia/Jakarta. */
    fixedCostReminderEnabled: { type: Boolean, default: true },
    /** Last scheduled fixed-cost reminder day key (YYYY-MM-DD Asia/Jakarta). */
    lastFixedCostReminderDayKey: { type: String, default: null },
  },
  { timestamps: true }
);

export type WhatsAppSessionDocument = InferSchemaType<
  typeof WhatsAppSessionSchema
> & {
  _id: mongoose.Types.ObjectId;
};

export const WhatsAppSession =
  models.WhatsAppSession ||
  model("WhatsAppSession", WhatsAppSessionSchema);
