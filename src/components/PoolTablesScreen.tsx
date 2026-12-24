import React, {useEffect, useRef, useState} from "react";
import {Link} from "react-router-dom";
import Game from "../logic/Game";
import {AppSettings, LAYOUT_POSITION_LIMIT, LayoutPosition, POOL_CLOTH_COLORS} from "../logic/AppSettings";
import {hasNextSuitableMatch} from "../logic/TableAssignments";
import {Week} from "../logic/Week";
import "../styles/PoolTablesScreen.css";

type PoolTablesScreenProps = {
    settings: AppSettings;
    week: Week;
    saveError: string | null;
    onSettingsChange: (settings: AppSettings) => boolean;
    onEnsureTableQueues: () => void;
    onShowMatches: () => void;
    onStartMatch: (game: Game) => void;
    onSkipMatch: (game: Game, tableId: string) => void;
    onCompleteMatch: (game: Game, scores: [number, number]) => void;
}

type LayoutBounds = {
    minX: number;
    minY: number;
    width: number;
    height: number;
}

const LAYOUT_WIDTH = 1000;
const LAYOUT_HEIGHT = 650;
const LAYOUT_PADDING = 48;
const LAYOUT_BORDER = 2;
const TABLE_WIDTH = 280;
const TABLE_HEIGHT = 160;
const DESK_WIDTH = 180;
const DESK_HEIGHT = 72;

export function getCompletedScores(
    firstScore: number | "",
    secondScore: number | ""
): [number, number] | null {
    const first = firstScore === "" ? 0 : firstScore;
    const second = secondScore === "" ? 0 : secondScore;
    const hasEnteredScore = firstScore !== "" || secondScore !== "";
    const scoresAreValid = Number.isInteger(first) &&
        Number.isInteger(second) &&
        first >= 0 &&
        second >= 0 &&
        first !== second;

    return hasEnteredScore && scoresAreValid ? [first, second] : null;
}

function clampPosition(position: LayoutPosition): LayoutPosition {
    const snap = (value: number) => Math.min(
        LAYOUT_POSITION_LIMIT,
        Math.max(-LAYOUT_POSITION_LIMIT, Math.round(value * 20) / 20)
    );
    return {x: snap(position.x), y: snap(position.y)};
}

function getLayoutBounds(settings: AppSettings): LayoutBounds {
    const objects = [
        ...settings.poolTables.map(table => ({
            position: table.position,
            width: TABLE_WIDTH,
            height: TABLE_HEIGHT
        })),
        {
            position: settings.deskPosition,
            width: DESK_WIDTH,
            height: DESK_HEIGHT
        }
    ];
    const minX = Math.min(...objects.map(item => item.position.x * LAYOUT_WIDTH - item.width / 2));
    const minY = Math.min(...objects.map(item => item.position.y * LAYOUT_HEIGHT - item.height / 2));
    const maxX = Math.max(...objects.map(item => item.position.x * LAYOUT_WIDTH + item.width / 2));
    const maxY = Math.max(...objects.map(item => item.position.y * LAYOUT_HEIGHT + item.height / 2));

    return {
        minX,
        minY,
        width: maxX - minX + LAYOUT_PADDING * 2,
        height: maxY - minY + LAYOUT_PADDING * 2
    };
}

function getAssignedGame(week: Week, tableId: string): Game | undefined {
    return week.rounds
        .flatMap(round => round.games)
        .find(game => !game.isFinished() && game.assignedTableId === tableId);
}

type TableMatchControlsProps = {
    game: Game;
    tableId: string;
    readOnly: boolean;
    hasNextMatch: boolean;
    onStartMatch: (game: Game) => void;
    onSkipMatch: (game: Game, tableId: string) => void;
    onCompleteMatch: (game: Game, scores: [number, number]) => void;
}

function TableMatchControls(props: TableMatchControlsProps) {
    const [firstScore, setFirstScore] = useState<number | "">(props.game.scores[0] ?? "");
    const [secondScore, setSecondScore] = useState<number | "">(props.game.scores[1] ?? "");
    const completedScores = getCompletedScores(firstScore, secondScore);

    if (!props.game.isPlaying) {
        return (
            <div className="pool-table-match-actions">
                <span className="pool-table-state">Waiting to start</span>
                <div className="pool-table-action-row">
                    <button
                        type="button"
                        disabled={props.readOnly}
                        onClick={() => props.onStartMatch(props.game)}
                    >
                        Start
                    </button>
                    <button
                        type="button"
                        disabled={props.readOnly || !props.hasNextMatch}
                        onClick={() => props.onSkipMatch(props.game, props.tableId)}
                    >
                        Skip
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="pool-table-match-actions">
            <div className="pool-table-score-entry-row">
                <label>
                    <span className="pool-table-score-label">{props.game.players[0].name}</span>
                    <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="0"
                        aria-label={`${props.game.players[0].name} score`}
                        value={firstScore}
                        disabled={props.readOnly}
                        onChange={event => setFirstScore(event.target.value === "" ? "" : Number(event.target.value))}
                    />
                </label>
                <label>
                    <span className="pool-table-score-label">{props.game.players[1].name}</span>
                    <input
                        type="number"
                        min="0"
                        step="1"
                        placeholder="0"
                        aria-label={`${props.game.players[1].name} score`}
                        value={secondScore}
                        disabled={props.readOnly}
                        onChange={event => setSecondScore(event.target.value === "" ? "" : Number(event.target.value))}
                    />
                </label>
            </div>
            <button
                type="button"
                className="pool-table-complete-button"
                disabled={props.readOnly || completedScores === null}
                onClick={() => {
                    if (completedScores) {
                        props.onCompleteMatch(props.game, completedScores);
                    }
                }}
            >
                Complete Match
            </button>
        </div>
    );
}

function PoolTablesScreen(props: PoolTablesScreenProps) {
    const [editing, setEditing] = useState(false);
    const [layout, setLayout] = useState<AppSettings>(props.settings);
    const [zoom, setZoom] = useState(1);
    const draggingId = useRef<string | null>(null);
    const draggingBounds = useRef<LayoutBounds | null>(null);

    useEffect(() => {
        setLayout(props.settings);
    }, [props.settings]);

    useEffect(() => {
        props.onEnsureTableQueues();
    }, [props.onEnsureTableQueues]);

    function getPosition(event: React.PointerEvent<HTMLDivElement>): LayoutPosition {
        const bounds = event.currentTarget.getBoundingClientRect();
        const layoutBounds = draggingBounds.current ?? getLayoutBounds(layout);
        return clampPosition({
            x: ((event.clientX - bounds.left) / zoom - LAYOUT_BORDER + layoutBounds.minX - LAYOUT_PADDING) / LAYOUT_WIDTH,
            y: ((event.clientY - bounds.top) / zoom - LAYOUT_BORDER + layoutBounds.minY - LAYOUT_PADDING) / LAYOUT_HEIGHT
        });
    }

    function updateDraftPosition(id: string, position: LayoutPosition): AppSettings {
        const nextPosition = clampPosition(position);
        const nextLayout = id === "desk"
            ? {...layout, deskPosition: nextPosition}
            : {
                ...layout,
                poolTables: layout.poolTables.map(table =>
                    `table:${table.id}` === id ? {...table, position: nextPosition} : table
                )
            };
        setLayout(nextLayout);
        return nextLayout;
    }

    function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
        if (!editing) {
            return;
        }
        if ((event.target as HTMLElement).closest("button, input, select, textarea, a, label")) {
            return;
        }
        const target = (event.target as HTMLElement).closest<HTMLElement>("[data-layout-id]");
        const id = target?.dataset.layoutId;
        if (!id) {
            return;
        }
        event.preventDefault();
        draggingId.current = id;
        draggingBounds.current = getLayoutBounds(layout);
        event.currentTarget.setPointerCapture(event.pointerId);
    }

    function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
        if (draggingId.current) {
            updateDraftPosition(draggingId.current, getPosition(event));
        }
    }

    function onPointerUp(event: React.PointerEvent<HTMLDivElement>) {
        const id = draggingId.current;
        if (!id) {
            return;
        }
        const updatedLayout = updateDraftPosition(id, getPosition(event));
        draggingId.current = null;
        draggingBounds.current = null;
        props.onSettingsChange(updatedLayout);
    }

    const layoutBounds = draggingBounds.current ?? getLayoutBounds(layout);

    return (
        <main className="pool-tables-screen">
            <header className="pool-tables-header">
                <div>
                    <h1>Layout View</h1>
                    <p>{props.settings.poolTables.length} configured table(s)</p>
                </div>
                <div className="pool-tables-actions">
                    <button
                        type="button"
                        className="pool-tables-action"
                        onClick={props.onShowMatches}
                    >
                        Show Matches
                    </button>
                    <button
                        type="button"
                        className="pool-tables-action"
                        onClick={() => setEditing(!editing)}
                    >
                        {editing ? "Finish arranging" : "Arrange tables"}
                    </button>
                    <div className="pool-layout-zoom-controls" role="group" aria-label="Layout zoom">
                        <button
                            type="button"
                            className="pool-layout-zoom-button"
                            aria-label="Zoom out"
                            title="Zoom out"
                            disabled={zoom <= 0.5}
                            onClick={() => setZoom(current => Math.max(0.5, Math.round((current - 0.1) * 10) / 10))}
                        >
                            −
                        </button>
                        <button
                            type="button"
                            className="pool-layout-zoom-button pool-layout-zoom-reset"
                            aria-label={`Reset zoom, currently ${Math.round(zoom * 100)} percent`}
                            title="Reset zoom"
                            onClick={() => setZoom(1)}
                        >
                            {Math.round(zoom * 100)}%
                        </button>
                        <button
                            type="button"
                            className="pool-layout-zoom-button"
                            aria-label="Zoom in"
                            title="Zoom in"
                            disabled={zoom >= 2}
                            onClick={() => setZoom(current => Math.min(2, Math.round((current + 0.1) * 10) / 10))}
                        >
                            +
                        </button>
                    </div>
                    <Link className="pool-tables-action" to="/settings">Table settings</Link>
                </div>
            </header>

            {props.saveError && <p className="pool-tables-warning" role="alert">{props.saveError}</p>}

            {props.settings.poolTables.length === 0 && (
                <p className="pool-tables-empty">
                    No tables are configured. Add table numbers in <Link to="/settings">Settings</Link>.
                </p>
            )}

            <div
                className={`pool-layout${editing ? " is-editing" : ""}`}
                style={{
                    width: `${layoutBounds.width + LAYOUT_BORDER * 2}px`,
                    height: `${layoutBounds.height + LAYOUT_BORDER * 2}px`,
                    zoom
                }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
            >
                {layout.poolTables.map(table => {
                    const game = getAssignedGame(props.week, table.id);
                    return (
                        <div
                            key={table.id}
                            className={`pool-layout-table${table.active ? " active" : " inactive"}${game?.isPlaying ? " occupied" : ""}${game && !game.isPlaying ? " queued" : ""}`}
                            data-layout-id={`table:${table.id}`}
                            style={{
                                backgroundColor: POOL_CLOTH_COLORS[table.clothColor].hex,
                                left: `${table.position.x * LAYOUT_WIDTH - layoutBounds.minX + LAYOUT_PADDING - TABLE_WIDTH / 2}px`,
                                top: `${table.position.y * LAYOUT_HEIGHT - layoutBounds.minY + LAYOUT_PADDING - TABLE_HEIGHT / 2}px`
                            }}
                            title={editing ? "Drag to arrange this table" : undefined}
                        >
                            <strong>Table {table.number}</strong>
                            {game ? (
                                <>
                                    <span className={`pool-table-game-info${!table.active && game.isPlaying ? " deactivating" : ""}`}>
                                        Round {game.round}, Game {game.gameno}
                                        {!table.active && game.isPlaying && " · Deactivating after game"}
                                    </span>
                                    <span className="pool-table-player-names">
                                        {game.players[0].name} vs {game.players[1].name}
                                    </span>
                                    <TableMatchControls
                                        key={`${game.round}-${game.gameno}`}
                                        game={game}
                                        tableId={table.id}
                                        readOnly={props.week.finalized || (!table.active && !game.isPlaying)}
                                        hasNextMatch={hasNextSuitableMatch(props.week, game, table.id)}
                                        onStartMatch={props.onStartMatch}
                                        onSkipMatch={props.onSkipMatch}
                                        onCompleteMatch={props.onCompleteMatch}
                                    />
                                </>
                            ) : (
                                <span className="pool-table-state">{table.active ? "Available" : "Inactive"}</span>
                            )}
                        </div>
                    );
                })}
                <div
                    className="pool-layout-desk"
                    data-layout-id="desk"
                    style={{
                        left: `${layout.deskPosition.x * LAYOUT_WIDTH - layoutBounds.minX + LAYOUT_PADDING - DESK_WIDTH / 2}px`,
                        top: `${layout.deskPosition.y * LAYOUT_HEIGHT - layoutBounds.minY + LAYOUT_PADDING - DESK_HEIGHT / 2}px`
                    }}
                    title={editing ? "Drag to arrange the tournament desk" : undefined}
                >
                    Tournament Desk
                </div>
            </div>
            <p className="pool-layout-help">
                {editing ? "Drag tables and the desk to match the room layout. Positions snap to a grid and save automatically." :
                    "Start queued matches, enter scores for active matches, and complete them to fill the table with the next match. Deactivated tables with an active game remain occupied until it ends."}
            </p>
        </main>
    );
}

export default PoolTablesScreen;
