import type { DashboardData } from "../../../types";

export interface StoragePort {
  readonly getDashboardData: () => Promise<DashboardData | null>;
  readonly setDashboardData: (data: DashboardData) => Promise<void>;
}
