export type LayoutPosition = {
    x: number;
    y: number;
}

export const LAYOUT_POSITION_LIMIT = 10;

export type PoolClothColor =
    | "teal"
    | "grey"
    | "green"
    | "blue"
    | "lime"
    | "forestGreen"
    | "oliveGreen"
    | "black";

export const POOL_CLOTH_COLORS: Record<PoolClothColor, {label: string; hex: string}> = {
    teal: {label: "Teal", hex: "#328080"},
    grey: {label: "Grey", hex: "#a3a1a1"},
    green: {label: "Green", hex: "#42a939"},
    blue: {label: "Blue", hex: "#4a99de"},
    lime: {label: "Lime", hex: "#ccdb88"},
    forestGreen: {label: "Dark green", hex: "#275e29"},
    oliveGreen: {label: "Olive", hex: "#88812d"},
    black: {label: "Black", hex: "#000000"}
};
export const POOL_CLOTH_COLOR_IDS: readonly PoolClothColor[] = [
    "teal", "grey", "green", "blue", "lime", "forestGreen", "oliveGreen", "black"
];

export type PoolTableSettings = {
    id: string;
    number: number;
    active: boolean;
    position: LayoutPosition;
    clothColor: PoolClothColor;
}

export type ColorTheme = "purple" | "red";
export type MenuLogo = "default" | "wpc";

export type AppSettings = {
    version: 1;
    poolTablesEnabled: boolean;
    poolTables: PoolTableSettings[];
    deskPosition: LayoutPosition;
    syncGameAnimations: boolean;
    columnScrollEnabled: boolean;
    colorTheme: ColorTheme;
    menuLogo: MenuLogo;
    dynamicMatchPairing: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parsePosition(value: unknown, label: string): LayoutPosition {
    if (!isRecord(value) ||
        typeof value.x !== "number" ||
        typeof value.y !== "number" ||
        !Number.isFinite(value.x) ||
        !Number.isFinite(value.y) ||
        value.x < -LAYOUT_POSITION_LIMIT || value.x > LAYOUT_POSITION_LIMIT ||
        value.y < -LAYOUT_POSITION_LIMIT || value.y > LAYOUT_POSITION_LIMIT) {
        throw new Error(`${label} must have x and y coordinates between -${LAYOUT_POSITION_LIMIT} and ${LAYOUT_POSITION_LIMIT}.`);
    }

    return {x: value.x, y: value.y};
}

function isPoolClothColor(value: unknown): value is PoolClothColor {
    return POOL_CLOTH_COLOR_IDS.some(color => color === value);
}

function migrateLegacyClothColor(value: unknown): PoolClothColor | null {
    if (isPoolClothColor(value)) {
        return value;
    }

    switch (value) {
        case "olive":
            return "forestGreen";
        case "burgundy":
            return "oliveGreen";
        case "red":
            return "green";
        case "purple":
            return "blue";
        default:
            return null;
    }
}

export function createDefaultAppSettings(): AppSettings {
    return {
        version: 1,
        poolTablesEnabled: false,
        poolTables: [],
        deskPosition: {x: 0.5, y: 0.9},
        syncGameAnimations: false,
        columnScrollEnabled: true,
        colorTheme: "purple",
        menuLogo: "default",
        dynamicMatchPairing: false
    };
}

export function parseAppSettings(json: string): AppSettings {
    const parsed: unknown = JSON.parse(json);
    if (!isRecord(parsed) || parsed.version !== 1) {
        throw new Error("The settings file has an unsupported format version.");
    }
    if (typeof parsed.poolTablesEnabled !== "boolean" || !Array.isArray(parsed.poolTables)) {
        throw new Error("The settings file is missing required pool table settings.");
    }

    const syncGameAnimations = parsed.syncGameAnimations === undefined
        ? false
        : parsed.syncGameAnimations;
    const columnScrollEnabled = parsed.columnScrollEnabled === undefined
        ? true
        : parsed.columnScrollEnabled;
    const colorTheme = parsed.colorTheme === undefined ? "purple" : parsed.colorTheme;
    const menuLogo = parsed.menuLogo === undefined ? "default" : parsed.menuLogo;
    const dynamicMatchPairing = parsed.dynamicMatchPairing === undefined
        ? false
        : parsed.dynamicMatchPairing;
    if (typeof syncGameAnimations !== "boolean") {
        throw new Error("The sync game animations setting must be a boolean.");
    }
    if (typeof columnScrollEnabled !== "boolean") {
        throw new Error("The column scroll setting must be a boolean.");
    }
    if (colorTheme !== "purple" && colorTheme !== "red") {
        throw new Error("The color theme setting is invalid.");
    }
    if (menuLogo !== "default" && menuLogo !== "wpc") {
        throw new Error("The menu logo setting is invalid.");
    }
    if (typeof dynamicMatchPairing !== "boolean") {
        throw new Error("The dynamic match pairing setting must be a boolean.");
    }

    const ids = new Set<string>();
    const numbers = new Set<number>();
    const poolTables = parsed.poolTables.map((value, index): PoolTableSettings => {
        if (!isRecord(value) ||
            typeof value.id !== "string" ||
            value.id.trim() === "" ||
            typeof value.number !== "number" ||
            !Number.isInteger(value.number) ||
            value.number < 1 ||
            typeof value.active !== "boolean") {
            throw new Error(`Pool table ${index + 1} has invalid settings.`);
        }
        if (ids.has(value.id) || numbers.has(value.number)) {
            throw new Error(`Pool table ${value.number} is duplicated in the settings file.`);
        }
        ids.add(value.id);
        numbers.add(value.number);

        const clothColor = value.clothColor === undefined
            ? "forestGreen"
            : migrateLegacyClothColor(value.clothColor);
        if (clothColor === null) {
            throw new Error(`Pool table ${value.number} has an invalid cloth colour.`);
        }

        return {
            id: value.id,
            number: value.number,
            active: value.active,
            position: parsePosition(value.position, `Pool table ${value.number}`),
            clothColor
        };
    });

    return {
        version: 1,
        poolTablesEnabled: parsed.poolTablesEnabled,
        poolTables,
        deskPosition: parsePosition(parsed.deskPosition, "Tournament desk"),
        syncGameAnimations,
        columnScrollEnabled,
        colorTheme,
        menuLogo,
        dynamicMatchPairing
    };
}
