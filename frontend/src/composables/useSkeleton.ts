import { ref } from "vue";
import { httpRequest } from "../services/http";

export function useSkeleton() {
  const lastResult = ref("");

  async function ping(): Promise<void> {
    try {
      await httpRequest<unknown>("/api/health");
      lastResult.value = "ok";
    } catch (error) {
      lastResult.value = error instanceof Error ? error.message : String(error);
    }
  }

  return { ping, lastResult };
}