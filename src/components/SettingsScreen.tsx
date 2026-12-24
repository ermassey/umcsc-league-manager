import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaRegQuestionCircle } from "react-icons/fa";
import {
    AppSettings,
    POOL_CLOTH_COLOR_IDS,
    POOL_CLOTH_COLORS,
    PoolClothColor,
    PoolTableSettings
} from "../logic/AppSettings";
import currentLogo from "../img/logo.png";
import wpcLogo from "../img/wpcLogo.png";
import "../styles/SettingsScreen.css";

type SettingsScreenProps = {
    settings: AppSettings;
    occupiedTableIds: Set<string>;
    saveError: string | null;
    onSettingsChange: (settings: AppSettings) => boolean;
}

type PoolTableRowProps = {
    table: PoolTableSettings;
    occupied: boolean;
    onRename: (table: PoolTableSettings, value: string) => boolean;
    onRemove: (table: PoolTableSettings) => void;
    onActiveChange: (tableId: string, active: boolean) => void;
    onClothColorChange: (tableId: string, color: PoolClothColor) => void;
}

function createTableId(): string {
    return `table-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function PoolTableRow(props: PoolTableRowProps) {
    const [numberDraft, setNumberDraft] = useState(String(props.table.number));
    useEffect(() => setNumberDraft(String(props.table.number)), [props.table.number]);

    return (
        <li>
            <label>
                Table number
                <input
                    type="number"
                    min="1"
                    step="1"
                    value={numberDraft}
                    disabled={props.occupied}
                    onChange={event => setNumberDraft(event.target.value)}
                />
            </label>
            <button
                type="button"
                disabled={props.occupied || numberDraft === String(props.table.number)}
                onClick={() => props.onRename(props.table, numberDraft)}
            >
                Save number
            </button>
            <label>
                <input
                    type="checkbox"
                    checked={props.table.active}
                    onChange={event => props.onActiveChange(props.table.id, event.target.checked)}
                />
                Active
            </label>
            <fieldset className="table-cloth-choice">
                <legend>Cloth colour</legend>
                <div
                    className="settings-choice-grid table-cloth-options"
                    role="group"
                    aria-label={`Table ${props.table.number} cloth colour`}
                >
                    {POOL_CLOTH_COLOR_IDS.map(clothColor => {
                        const option = POOL_CLOTH_COLORS[clothColor];
                        const selected = props.table.clothColor === clothColor;
                        return (
                            <button
                                key={clothColor}
                                type="button"
                                className={`table-cloth-option${selected ? " selected" : ""}`}
                                style={{backgroundColor: option.hex}}
                                aria-label={`${option.label} cloth`}
                                aria-pressed={selected}
                                title={option.label}
                                onClick={() => props.onClothColorChange(props.table.id, clothColor)}
                            />
                        );
                    })}
                </div>
            </fieldset>
            {props.occupied && <span className="table-occupied-label">Game in progress</span>}
            <button
                type="button"
                disabled={props.occupied}
                title={props.occupied ? "Finish or stop the assigned game before removing this table." : undefined}
                onClick={() => props.onRemove(props.table)}
            >
                Remove
            </button>
        </li>
    );
}

function SettingsScreen(props: SettingsScreenProps) {
    const [newTableNumber, setNewTableNumber] = useState("");
    const [validationMessage, setValidationMessage] = useState<string | null>(null);

    function updateTable(tableId: string, changes: Partial<PoolTableSettings>) {
        props.onSettingsChange({
            ...props.settings,
            poolTables: props.settings.poolTables.map(table =>
                table.id === tableId ? { ...table, ...changes } : table
            )
        });
    }

    function addTable(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const tableNumber = Number(newTableNumber);
        if (!Number.isInteger(tableNumber) || tableNumber < 1) {
            setValidationMessage("Enter a positive whole-number table number.");
            return;
        }
        if (props.settings.poolTables.some(table => table.number === tableNumber)) {
            setValidationMessage(`Table ${tableNumber} is already configured.`);
            return;
        }

        const index = props.settings.poolTables.length;
        const columns = Math.min(4, index + 1);
        const rows = Math.ceil((index + 1) / columns);
        const column = index % columns;
        const row = Math.floor(index / columns);
        const nextTable: PoolTableSettings = {
            id: createTableId(),
            number: tableNumber,
            active: true,
            position: {
                x: columns === 1 ? 0.25 : 0.15 + column * (0.7 / (columns - 1)),
                y: rows === 1 ? 0.5 : 0.18 + row * (0.54 / (rows - 1))
            },
            clothColor: "forestGreen"
        };
        if (props.onSettingsChange({
            ...props.settings,
            poolTables: [...props.settings.poolTables, nextTable].sort((a, b) => a.number - b.number)
        })) {
            setNewTableNumber("");
            setValidationMessage(null);
        }
    }

    function renameTable(table: PoolTableSettings, value: string): boolean {
        const tableNumber = Number(value);
        if (!Number.isInteger(tableNumber) || tableNumber < 1) {
            setValidationMessage("Enter a positive whole-number table number.");
            return false;
        }
        if (props.settings.poolTables.some(other =>
            other.id !== table.id && other.number === tableNumber
        )) {
            setValidationMessage(`Table ${tableNumber} is already configured.`);
            return false;
        }
        if (props.occupiedTableIds.has(table.id)) {
            setValidationMessage(`Table ${table.number} cannot be renumbered while a game is assigned to it.`);
            return false;
        }

        if (props.onSettingsChange({
            ...props.settings,
            poolTables: props.settings.poolTables
                .map(item => item.id === table.id ? { ...item, number: tableNumber } : item)
                .sort((a, b) => a.number - b.number)
        })) {
            setValidationMessage(null);
            return true;
        }
        return false;
    }

    function removeTable(table: PoolTableSettings) {
        if (props.occupiedTableIds.has(table.id)) {
            setValidationMessage(`Table ${table.number} cannot be removed while a game is assigned to it.`);
            return;
        }
        if (props.onSettingsChange({
            ...props.settings,
            poolTables: props.settings.poolTables.filter(item => item.id !== table.id)
        })) {
            setValidationMessage(null);
        }
    }

    return (
        <main className="settings-screen">
            <h1>Settings</h1>
            <section className="settings-section" aria-labelledby="general-settings-title">
                <h2 id="general-settings-title">General Settings</h2>
                <label className="settings-toggle">
                    <input
                        type="checkbox"
                        checked={props.settings.syncGameAnimations}
                        onChange={event => props.onSettingsChange({
                            ...props.settings,
                            syncGameAnimations: event.target.checked
                        })}
                    />
                    Synchronize active game animations (rotating outlines)
                </label>
                <label className="settings-toggle">
                    <input
                        type="checkbox"
                        checked={props.settings.columnScrollEnabled}
                        onChange={event => props.onSettingsChange({
                            ...props.settings,
                            columnScrollEnabled: event.target.checked
                        })}
                    />
                    Scroll columns independently
                </label>
                <p className="settings-help-text">
                    When enabled, scroll the round or player list under your pointer. When disabled, the whole page scrolls together.
                </p>
                <div className="dynamic-pairing-setting">
                    <label className="settings-toggle">
                        <input
                            type="checkbox"
                            checked={props.settings.dynamicMatchPairing}
                            onChange={event => props.onSettingsChange({
                                ...props.settings,
                                dynamicMatchPairing: event.target.checked
                            })}
                        />
                        Enable dynamic match pairing
                    </label>
                    <span className="dynamic-pairing-help">
                        <button
                            type="button"
                            className="dynamic-pairing-help-button"
                            aria-label="More about dynamic match pairing"
                            aria-describedby="dynamic-pairing-description"
                        >
                            <FaRegQuestionCircle aria-hidden="true"/>
                        </button>
                        <span
                            id="dynamic-pairing-description"
                            className="dynamic-pairing-tooltip"
                            role="tooltip"
                        >
                            When enabled, moving a player into Active before the week is finalized adds them to the
                            current round: they are paired with its bye player, or receive the bye if there is none.
                            Moving a player out removes their unstarted match and gives the opponent the bye, or
                            pairs them with the current bye. A completed match stays unchanged; removing someone
                            from an in-progress match requires confirmation. Either way, they are excluded from
                            the next generated round.
                        </span>
                    </span>
                </div>
                <p className="settings-experimental-warning" role="note">
                    Experimental feature: behavior may be unpredictable.
                </p>
                <fieldset className="settings-choice-fieldset">
                    <legend>Colour theme</legend>
                    <div className="settings-choice-grid" role="group" aria-label="Colour theme">
                        <button
                            type="button"
                            className={`settings-color-choice${props.settings.colorTheme === "purple" ? " selected" : ""}`}
                            style={{ backgroundColor: "#660099" }}
                            aria-label="Purple theme"
                            aria-pressed={props.settings.colorTheme === "purple"}
                            title="Purple theme"
                            onClick={() => props.onSettingsChange({ ...props.settings, colorTheme: "purple" })}
                        />
                        <button
                            type="button"
                            className={`settings-color-choice${props.settings.colorTheme === "red" ? " selected" : ""}`}
                            style={{ backgroundColor: "#9b1010" }}
                            aria-label="Red theme"
                            aria-pressed={props.settings.colorTheme === "red"}
                            title="Red theme"
                            onClick={() => props.onSettingsChange({ ...props.settings, colorTheme: "red" })}
                        />
                    </div>
                </fieldset>
                <fieldset className="settings-choice-fieldset">
                    <legend>Menu bar logo</legend>
                    <div className="settings-choice-grid" role="group" aria-label="Menu bar logo">
                        <button
                            type="button"
                            className={`settings-logo-choice${props.settings.menuLogo === "default" ? " selected" : ""}`}
                            aria-label="Current logo"
                            aria-pressed={props.settings.menuLogo === "default"}
                            title="Current logo"
                            onClick={() => props.onSettingsChange({ ...props.settings, menuLogo: "default" })}
                        >
                            <img src={currentLogo} alt="" />
                        </button>
                        <button
                            type="button"
                            className={`settings-logo-choice${props.settings.menuLogo === "wpc" ? " selected" : ""}`}
                            aria-label="WPC logo"
                            aria-pressed={props.settings.menuLogo === "wpc"}
                            title="WPC logo"
                            onClick={() => props.onSettingsChange({ ...props.settings, menuLogo: "wpc" })}
                        >
                            <img src={wpcLogo} alt="" />
                        </button>
                    </div>
                </fieldset>
            </section>
            <section className="settings-section" aria-labelledby="pool-table-settings-title">
                <h2 id="pool-table-settings-title">Pool Tables</h2>
                <label className="settings-toggle">
                    <input
                        type="checkbox"
                        checked={props.settings.poolTablesEnabled}
                        onChange={event => {
                            setValidationMessage(null);
                            props.onSettingsChange({
                                ...props.settings,
                                poolTablesEnabled: event.target.checked
                            });
                        }}
                    />
                    Enable pool table assignments and layout
                </label>
                <p>
                    The number of configured tables is {props.settings.poolTables.length}.
                    Settings are saved separately from weekly backups.
                </p>
                {props.settings.poolTablesEnabled && (
                    <p><Link to="/?view=layout">Open Layout View</Link></p>
                )}

                <form className="pool-table-add-form" onSubmit={addTable}>
                    <label htmlFor="new-pool-table-number">Table number</label>
                    <input
                        id="new-pool-table-number"
                        type="number"
                        min="1"
                        step="1"
                        value={newTableNumber}
                        onChange={event => setNewTableNumber(event.target.value)}
                    />
                    <button type="submit">Add Table</button>
                </form>

                {props.settings.poolTables.length === 0 ? (
                    <p>No pool tables configured yet.</p>
                ) : (
                    <ul className="pool-table-settings-list">
                        {props.settings.poolTables.map(table => (
                            <PoolTableRow
                                key={table.id}
                                table={table}
                                occupied={props.occupiedTableIds.has(table.id)}
                                onRename={renameTable}
                                onRemove={removeTable}
                                onActiveChange={(tableId, active) => updateTable(tableId, { active })}
                                onClothColorChange={(tableId, clothColor) => updateTable(tableId, { clothColor })}
                            />
                        ))}
                    </ul>
                )}
                {validationMessage && <p className="settings-error" role="alert">{validationMessage}</p>}
                {props.saveError && <p className="settings-error" role="alert">{props.saveError}</p>}
            </section>
        </main>
    );
}

export default SettingsScreen;
