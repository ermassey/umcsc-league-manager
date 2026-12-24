import {describe, expect, it} from "vitest";
import {getCompletedScores} from "./PoolTablesScreen";

describe("table score entry", () => {
    it("defaults one empty score to zero when the other score is valid", () => {
        expect(getCompletedScores("", 5)).toEqual([0, 5]);
        expect(getCompletedScores(5, "")).toEqual([5, 0]);
    });

    it("requires at least one valid score and rejects ties", () => {
        expect(getCompletedScores("", "")).toBeNull();
        expect(getCompletedScores("", 0)).toBeNull();
        expect(getCompletedScores(3, 3)).toBeNull();
        expect(getCompletedScores("", -1)).toBeNull();
    });
});
