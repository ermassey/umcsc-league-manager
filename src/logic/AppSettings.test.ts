import {describe, expect, it} from "vitest";
import {createDefaultAppSettings, LAYOUT_POSITION_LIMIT, parseAppSettings} from "./AppSettings";

describe("app settings", () => {
    it("creates the default disabled pool table configuration", () => {
        expect(createDefaultAppSettings()).toEqual({
            version: 1,
            poolTablesEnabled: false,
            poolTables: [],
            deskPosition: {x: 0.5, y: 0.9},
            syncGameAnimations: false,
            columnScrollEnabled: true,
            colorTheme: "purple",
            menuLogo: "default",
            dynamicMatchPairing: false
        });
    });

    it("uses general setting defaults for existing settings files", () => {
        const existingSettings = {
            version: 1,
            poolTablesEnabled: true,
            poolTables: [],
            deskPosition: {x: 0.5, y: 0.9}
        };

        expect(parseAppSettings(JSON.stringify(existingSettings))).toMatchObject({
            syncGameAnimations: false,
            columnScrollEnabled: true,
            colorTheme: "purple",
            menuLogo: "default",
            dynamicMatchPairing: false
        });
    });

    it("accepts expanded table positions while keeping them bounded", () => {
        const settings = createDefaultAppSettings();
        const expanded = {
            ...settings,
            poolTables: [{
                id: "table-1",
                number: 1,
                active: true,
                position: {x: -0.5, y: 1.5}
            }]
        };

        expect(parseAppSettings(JSON.stringify(expanded)).poolTables[0].position)
            .toEqual({x: -0.5, y: 1.5});
        expect(parseAppSettings(JSON.stringify(expanded)).poolTables[0].clothColor).toBe("forestGreen");
        expect(() => parseAppSettings(JSON.stringify({
            ...expanded,
            deskPosition: {x: LAYOUT_POSITION_LIMIT + 1, y: 0.5}
        }))).toThrow(/coordinates/);
    });

    it("loads a selected cloth colour and rejects unknown colours", () => {
        const settings = createDefaultAppSettings();
        const withTable = {
            ...settings,
            poolTables: [{
                id: "table-1",
                number: 1,
                active: true,
                position: {x: 0.5, y: 0.5},
                clothColor: "teal"
            }]
        };

        expect(parseAppSettings(JSON.stringify(withTable)).poolTables[0].clothColor).toBe("teal");
        expect(() => parseAppSettings(JSON.stringify({
            ...withTable,
            poolTables: [{...withTable.poolTables[0], clothColor: "magenta"}]
        }))).toThrow(/cloth colour/);
    });

    it("migrates previous cloth colours to the closest available choices", () => {
        const settings = createDefaultAppSettings();
        const legacyColors = ["olive", "burgundy", "red", "purple"];
        const withTable = {
            ...settings,
            poolTables: legacyColors.map((clothColor, index) => ({
                id: `table-${index + 1}`,
                number: index + 1,
                active: true,
                position: {x: 0.5, y: 0.5},
                clothColor
            }))
        };

        expect(parseAppSettings(JSON.stringify(withTable)).poolTables.map(table => table.clothColor))
            .toEqual(["forestGreen", "oliveGreen", "green", "blue"]);
    });

    it("rejects duplicated table numbers and unsupported versions", () => {
        const duplicateNumbers = {
            version: 1,
            poolTablesEnabled: true,
            poolTables: [
                {id: "a", number: 4, active: true, position: {x: 0.2, y: 0.2}},
                {id: "b", number: 4, active: true, position: {x: 0.8, y: 0.2}}
            ],
            deskPosition: {x: 0.5, y: 0.9}
        };
        expect(() => parseAppSettings(JSON.stringify(duplicateNumbers))).toThrow(/duplicated/);
        expect(() => parseAppSettings(JSON.stringify({version: 2}))).toThrow(/unsupported format version/);
    });

    it("rejects invalid general setting values", () => {
        const settings = createDefaultAppSettings();
        expect(() => parseAppSettings(JSON.stringify({...settings, syncGameAnimations: "yes"}))).toThrow(/boolean/);
        expect(() => parseAppSettings(JSON.stringify({...settings, columnScrollEnabled: "yes"}))).toThrow(/column scroll/);
        expect(() => parseAppSettings(JSON.stringify({...settings, colorTheme: "blue"}))).toThrow(/color theme/);
        expect(() => parseAppSettings(JSON.stringify({...settings, menuLogo: "unknown"}))).toThrow(/logo/);
        expect(() => parseAppSettings(JSON.stringify({...settings, dynamicMatchPairing: "yes"}))).toThrow(/dynamic match pairing/);
    });
});
