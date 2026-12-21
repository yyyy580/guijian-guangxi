import { ensureSession } from "../services/session";

/**
 * 骨架启动：确保会话可用；失败只记录，不阻塞应用启动。
 */
export async function bootstrapSkeleton(): Promise<void> {
  try {
    await ensureSession();
    console.log("[skeleton] app booted, session active");
  } catch (error) {
    console.error("[skeleton] boot failed:", error);
  }
}
