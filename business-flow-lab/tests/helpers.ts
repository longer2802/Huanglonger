import { preset } from "../src/engine/presets";
import type { ProjectConfig } from "../src/engine/types";

/** 早餐店五站示範（15、30、90、25、15 秒，各 1 人 1 組設備）。 */
export function breakfast(overrides: Partial<ProjectConfig> = {}): ProjectConfig {
  return { ...preset("breakfast"), ...overrides };
}

/** 單一工作站：指定秒數、人數、設備數。 */
export function singleStation(stdSec: number, staff: number, equipment: number, overrides: Partial<ProjectConfig> = {}): ProjectConfig {
  const base = preset("breakfast");
  const station = { ...base.stations[2], id: "s1", stdSec, minSec: stdSec, maxSec: stdSec, equipment };
  return {
    ...base,
    stations: [station],
    staff: Array.from({ length: staff }, (_, i) => ({ id: `P${i + 1}`, name: `人員${i + 1}`, homeStationId: "s1", supportStationIds: [] })),
    totalStaff: staff,
    materialStationId: "s1",
    ...overrides,
  };
}
