import { ApiError } from "../api/client";

export function messageFor(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Could not reach the server. Try again.";
}
